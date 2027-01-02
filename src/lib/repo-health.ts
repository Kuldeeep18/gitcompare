/**
 * Pure helpers that turn GitHub REST payloads into the repository health
 * signals shown on the 2v2 repository comparison page: license, topics,
 * archived/fork status, default branch and the latest published release.
 *
 * These functions never touch the network, so they are easy to unit test and
 * safe to import from both the API route and client components.
 */

import { safeExternalUrl } from '@/lib/repo-analytics';
import type { RepoHealthScore } from '@/types/analytics';

export interface RepoLicenseInfo {
  /** GitHub license key, e.g. "mit". */
  key: string;
  /** Human-readable license name, e.g. "MIT License". */
  name: string;
  /** SPDX identifier, or null when GitHub reports none / NOASSERTION. */
  spdxId: string | null;
}

export interface RepoReleaseInfo {
  tag: string;
  name: string | null;
  publishedAt: string | null;
  prerelease: boolean;
  url: string | null;
}

/**
 * - `found`: a latest published release was returned.
 * - `none`: the repository has no published releases (GitHub answered 404).
 * - `unavailable`: the release lookup failed for another reason.
 */
export type ReleaseStatus = 'found' | 'none' | 'unavailable';

export interface RepoHealth {
  license: RepoLicenseInfo | null;
  topics: string[];
  archived: boolean;
  fork: boolean;
  defaultBranch: string;
  latestRelease: RepoReleaseInfo | null;
  releaseStatus: ReleaseStatus;
}

/** Minimal shape of the repository fields read from `GET /repos/{owner}/{repo}`. */
export interface RepoHealthSource {
  license?: {
    key?: string | null;
    name?: string | null;
    spdx_id?: string | null;
  } | null;
  topics?: unknown;
  archived?: unknown;
  fork?: unknown;
  default_branch?: unknown;
}

/** Minimal shape of `GET /repos/{owner}/{repo}/releases/latest`. */
export interface ReleaseSource {
  tag_name?: unknown;
  name?: unknown;
  published_at?: unknown;
  created_at?: unknown;
  prerelease?: unknown;
  draft?: unknown;
  html_url?: unknown;
}

function cleanString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanDate(value: unknown): string | null {
  const text = cleanString(value);
  if (!text) return null;
  return Number.isNaN(Date.parse(text)) ? null : text;
}

export function normalizeLicense(license: RepoHealthSource['license']): RepoLicenseInfo | null {
  if (!license || typeof license !== 'object') return null;
  const key = cleanString(license.key);
  const name = cleanString(license.name);
  if (!key && !name) return null;
  const spdx = cleanString(license.spdx_id);
  return {
    key: key ?? (name as string).toLowerCase(),
    name: name ?? (key as string),
    spdxId: spdx && spdx.toUpperCase() !== 'NOASSERTION' ? spdx : null,
  };
}

export function normalizeTopics(topics: unknown): string[] {
  if (!Array.isArray(topics)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const topic of topics) {
    const text = cleanString(topic);
    if (!text) continue;
    const lowered = text.toLowerCase();
    if (seen.has(lowered)) continue;
    seen.add(lowered);
    result.push(lowered);
  }
  return result;
}

export function normalizeRelease(release: ReleaseSource | null | undefined): RepoReleaseInfo | null {
  if (!release || typeof release !== 'object') return null;
  // Drafts are never "latest", but guard anyway in case a caller passes one.
  if (release.draft === true) return null;
  const tag = cleanString(release.tag_name);
  if (!tag) return null;
  const htmlUrl = cleanString(release.html_url);
  return {
    tag,
    name: cleanString(release.name),
    publishedAt: cleanDate(release.published_at) ?? cleanDate(release.created_at),
    prerelease: release.prerelease === true,
    url: safeExternalUrl(htmlUrl),
  };
}

export function buildRepoHealth(
  repo: RepoHealthSource,
  release: ReleaseSource | null | undefined,
  releaseStatus?: ReleaseStatus
): RepoHealth {
  const latestRelease = normalizeRelease(release);
  let status: ReleaseStatus;
  if (latestRelease) {
    status = 'found';
  } else if (releaseStatus === 'unavailable') {
    status = 'unavailable';
  } else {
    status = 'none';
  }

  return {
    license: normalizeLicense(repo.license),
    topics: normalizeTopics(repo.topics),
    archived: repo.archived === true,
    fork: repo.fork === true,
    defaultBranch: cleanString(repo.default_branch) ?? 'unknown',
    latestRelease,
    releaseStatus: status,
  };
}

/** Short license label for badges: SPDX id, else name, else "No license". */
export function formatLicenseLabel(license: RepoLicenseInfo | null): string {
  if (!license) return 'No license';
  return license.spdxId ?? license.name;
}

/** Short release label: tag, "No releases", or "Unavailable". */
export function formatReleaseLabel(health: Pick<RepoHealth, 'latestRelease' | 'releaseStatus'>): string {
  if (health.latestRelease) {
    return health.latestRelease.prerelease
      ? `${health.latestRelease.tag} (pre-release)`
      : health.latestRelease.tag;
  }
  return health.releaseStatus === 'unavailable' ? 'Unavailable' : 'No releases';
}

/** Repository fields used for scoring, on top of the grouped health signals. */
export interface RepoHealthScoreInput {
  health: RepoHealth;
  description?: string | null;
  homepage?: string | null;
  pushedAt?: string | null;
  stars?: number | null;
  forks?: number | null;
  contributors?: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/** 100 up to `freshDays`, falling linearly to 0 at `staleDays`. Missing or invalid dates score 0. */
function recencyScore(date: string | null | undefined, now: number, freshDays: number, staleDays: number): number {
  const parsed = cleanDate(date);
  if (!parsed) return 0;
  const ageDays = (now - Date.parse(parsed)) / DAY_MS;
  return clampScore(100 * (1 - (ageDays - freshDays) / (staleDays - freshDays)));
}

/** Log-scaled share of `count`, reaching 1 at `target`. */
function logShare(count: number | null | undefined, target: number): number {
  if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) return 0;
  return Math.min(1, Math.log10(1 + count) / Math.log10(1 + target));
}

/**
 * Score a repository from 0 to 100 in four areas. `now` is passed in so the
 * result is deterministic.
 *
 * - documentation: description 40, license 25, homepage 20, topics 15 (full at 3).
 * - activity: 100 for a push in the last 30 days, 0 after a year.
 * - maintenance: 0 when archived. Otherwise half push recency (full within 90 days,
 *   0 after two years) and half release recency (full within 180 days, 0 after two
 *   years). If the release lookup failed, push recency carries the whole score.
 * - community: log-scaled stars 40 (full at 10,000), forks 20 (1,000), contributors 40 (50).
 * - overall: maintenance 30%, activity 30%, documentation 20%, community 20%.
 */
export function calculateRepoHealthScore(input: RepoHealthScoreInput, now: number): RepoHealthScore {
  const { health } = input;

  const documentation = clampScore(
    (cleanString(input.description) ? 40 : 0) +
      (health.license ? 25 : 0) +
      (safeExternalUrl(input.homepage) ? 20 : 0) +
      (Math.min(health.topics.length, 3) / 3) * 15
  );

  const activity = recencyScore(input.pushedAt, now, 30, 365);

  const upkeep = recencyScore(input.pushedAt, now, 90, 730);
  const release = recencyScore(health.latestRelease?.publishedAt, now, 180, 730);
  let maintenance = (upkeep + release) / 2;
  if (health.archived) maintenance = 0;
  else if (health.releaseStatus === 'unavailable') maintenance = upkeep;
  maintenance = clampScore(maintenance);

  const community = clampScore(
    logShare(input.stars, 10000) * 40 + logShare(input.forks, 1000) * 20 + logShare(input.contributors, 50) * 40
  );

  const overall = clampScore(maintenance * 0.3 + activity * 0.3 + documentation * 0.2 + community * 0.2);

  return { overall, documentation, maintenance, community, activity };
}
