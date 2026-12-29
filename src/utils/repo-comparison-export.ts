import type { RepoDetails } from '@/components/comparison/repo-summary-card';
import { computeLanguageBreakdown } from '@/lib/repo-analytics';
import { buildRepoHealth, formatLicenseLabel, formatReleaseLabel } from '@/lib/repo-health';
import { safeFilenamePart } from '@/utils/pdf-pagination';

function toExportRepo(repo: RepoDetails) {
  const health = repo.health ?? buildRepoHealth(repo, null, 'unavailable');
  return {
    fullName: repo.full_name,
    url: repo.html_url ?? null,
    description: repo.description,
    metrics: {
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      watchers: repo.subscribers_count ?? repo.watchers_count,
      openIssues: repo.open_issues_count,
      sizeKb: repo.size,
      contributors: repo.contributorCount,
      primaryLanguage: repo.language,
    },
    health: {
      license: health.license,
      topics: health.topics,
      archived: health.archived,
      fork: health.fork,
      defaultBranch: health.defaultBranch,
      latestRelease: health.latestRelease,
      releaseStatus: health.releaseStatus,
    },
    // No limit: the report lists every language instead of grouping them as "Other".
    languages: computeLanguageBreakdown(repo.languageBreakdown, Number.MAX_SAFE_INTEGER)
      .map(({ name, bytes, percentage }) => ({ name, bytes, percentage })),
    topContributors: (repo.topContributors ?? [])
      .map(({ login, contributions }) => ({ login, contributions })),
  };
}

function toExportReport(repoA: RepoDetails, repoB: RepoDetails) {
  return { schemaVersion: 1, repoA: toExportRepo(repoA), repoB: toExportRepo(repoB) };
}

type Cell = string | number | null;

function escapeCell(value: Cell): string {
  if (value === null || value === '') return 'N/A';
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\|`*_[\]~]/g, '\\$&');
}

function tableRow(...cells: Cell[]): string {
  return `| ${cells.map(escapeCell).join(' | ')} |`;
}

type ExportRepo = ReturnType<typeof toExportRepo>;

const ROWS: [string, (repo: ExportRepo) => Cell][] = [
  ['Description', (r) => r.description],
  ['Stars', (r) => r.metrics.stars],
  ['Forks', (r) => r.metrics.forks],
  ['Watchers', (r) => r.metrics.watchers],
  ['Open issues', (r) => r.metrics.openIssues],
  ['Size (KB)', (r) => r.metrics.sizeKb],
  ['Contributors', (r) => r.metrics.contributors],
  ['Primary language', (r) => r.metrics.primaryLanguage],
];

const HEALTH_ROWS: [string, (repo: ExportRepo) => Cell][] = [
  ['License', (r) => formatLicenseLabel(r.health.license)],
  ['Status', (r) => (r.health.archived ? 'Archived' : 'Active')],
  ['Repository type', (r) => (r.health.fork ? 'Fork' : 'Source repository')],
  ['Default branch', (r) => r.health.defaultBranch],
  ['Latest release', (r) => formatReleaseLabel(r.health)],
  ['Topics', (r) => r.health.topics.join(', ')],
];

export function formatRepoComparisonJSON(repoA: RepoDetails, repoB: RepoDetails): string {
  return JSON.stringify(toExportReport(repoA, repoB), null, 2) + '\n';
}

export function formatRepoComparisonMarkdown(repoA: RepoDetails, repoB: RepoDetails): string {
  const { repoA: a, repoB: b } = toExportReport(repoA, repoB);
  const comparison = (label: string, rows: typeof ROWS) => [
    tableRow(label, a.fullName, b.fullName),
    '| --- | --- | --- |',
    ...rows.map(([name, value]) => tableRow(name, value(a), value(b))),
  ];

  const lines = [
    '# GitCompare repository report',
    '',
    ...comparison('Metric', ROWS),
    '',
    '## Health signals',
    '',
    ...comparison('Signal', HEALTH_ROWS),
    '',
    '## Languages',
    '',
    '| Repository | Language | Bytes | Percentage |',
    '| --- | --- | --- | --- |',
    ...[a, b].flatMap((r) => r.languages.map((l) => tableRow(r.fullName, l.name, l.bytes, l.percentage))),
    '',
    '## Top contributors',
    '',
    '| Repository | Contributor | Contributions |',
    '| --- | --- | --- |',
    ...[a, b].flatMap((r) => r.topContributors.map((c) => tableRow(r.fullName, c.login, c.contributions))),
  ];
  return lines.join('\n') + '\n';
}

export function repoComparisonExportFilename(
  repoA: string, repoB: string, extension: 'md' | 'json',
): string {
  return `gitcompare-${safeFilenamePart(repoA)}-vs-${safeFilenamePart(repoB)}.${extension}`;
}
