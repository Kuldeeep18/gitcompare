import { createLeaderboardEntry } from '@/services/analytics-service';
import type { LeaderboardEntry } from '@/types/analytics';
import type { UserProfile } from '@/types/comparison';

export const MAX_COMPARE_SELECTION = 2;

export const LEADERBOARD_SORT_FIELDS = [
  'score',
  'stars',
  'followers',
  'repos',
  'contributions',
] as const;

export const LEADERBOARD_PAGE_SIZES = [10, 25, 50] as const;

export type LeaderboardSortOption = (typeof LEADERBOARD_SORT_FIELDS)[number];
export type LeaderboardSortDir = 'asc' | 'desc';
export type LeaderboardPageSize = (typeof LEADERBOARD_PAGE_SIZES)[number];

export const DEFAULT_LEADERBOARD_SORT: LeaderboardSortOption = 'score';
export const DEFAULT_LEADERBOARD_DIR: LeaderboardSortDir = 'desc';
export const DEFAULT_LEADERBOARD_PAGE = 1;
export const DEFAULT_LEADERBOARD_PAGE_SIZE: LeaderboardPageSize = 10;

export interface LeaderboardQueryState {
  q: string;
  sort: LeaderboardSortOption;
  dir: LeaderboardSortDir;
  page: number;
  pageSize: LeaderboardPageSize;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: LeaderboardPageSize;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  hasPrevious: boolean;
  hasNext: boolean;
}

const LEADERBOARD_QUERY_KEYS = ['q', 'sort', 'dir', 'page', 'pageSize'] as const;

function toURLSearchParams(
  input?: URLSearchParams | Readonly<URLSearchParams> | string | Record<string, string | string[] | undefined>,
): URLSearchParams {
  if (!input) return new URLSearchParams();
  if (typeof input === 'string') return new URLSearchParams(input);
  if (input instanceof URLSearchParams) return new URLSearchParams(input.toString());
  if (typeof (input as Readonly<URLSearchParams>).toString === 'function' && !Array.isArray(input)) {
    const asRecord = input as Record<string, unknown>;
    if (typeof asRecord.get === 'function') {
      return new URLSearchParams(input.toString());
    }
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input as Record<string, string | string[] | undefined>)) {
    if (Array.isArray(value)) {
      if (value[0] !== undefined) params.set(key, value[0]);
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}

function isSortOption(value: string | null): value is LeaderboardSortOption {
  return value !== null && (LEADERBOARD_SORT_FIELDS as readonly string[]).includes(value);
}

function isSortDir(value: string | null): value is LeaderboardSortDir {
  return value === 'asc' || value === 'desc';
}

function isPageSize(value: number): value is LeaderboardPageSize {
  return (LEADERBOARD_PAGE_SIZES as readonly number[]).includes(value);
}

export function parseLeaderboardQuery(
  input?: URLSearchParams | Readonly<URLSearchParams> | string | Record<string, string | string[] | undefined>,
): LeaderboardQueryState {
  const params = toURLSearchParams(input);
  const rawQ = params.get('q');
  const rawSort = params.get('sort');
  const rawDir = params.get('dir');
  const rawPage = params.get('page');
  const rawPageSize = params.get('pageSize');

  const q = rawQ ? rawQ.trim() : '';
  const sort: LeaderboardSortOption = isSortOption(rawSort) ? rawSort : DEFAULT_LEADERBOARD_SORT;
  const dir: LeaderboardSortDir = isSortDir(rawDir) ? rawDir : DEFAULT_LEADERBOARD_DIR;

  const parsedPage = rawPage !== null ? Number(rawPage) : NaN;
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : DEFAULT_LEADERBOARD_PAGE;

  const parsedPageSize = rawPageSize !== null ? Number(rawPageSize) : NaN;
  const pageSize: LeaderboardPageSize = isPageSize(parsedPageSize)
    ? parsedPageSize
    : DEFAULT_LEADERBOARD_PAGE_SIZE;

  return { q, sort, dir, page, pageSize };
}

export function buildLeaderboardQuery(
  state: Partial<LeaderboardQueryState>,
  existing?: URLSearchParams | Readonly<URLSearchParams> | string,
): string {
  const params = toURLSearchParams(existing);

  for (const key of LEADERBOARD_QUERY_KEYS) {
    params.delete(key);
  }

  const q = (state.q ?? '').trim();
  const sort = state.sort ?? DEFAULT_LEADERBOARD_SORT;
  const dir = state.dir ?? DEFAULT_LEADERBOARD_DIR;
  const page = Number.isInteger(state.page) && (state.page as number) >= 1
    ? (state.page as number)
    : DEFAULT_LEADERBOARD_PAGE;
  const pageSize = state.pageSize !== undefined && isPageSize(state.pageSize)
    ? state.pageSize
    : DEFAULT_LEADERBOARD_PAGE_SIZE;

  if (q) params.set('q', q);
  if (sort !== DEFAULT_LEADERBOARD_SORT) params.set('sort', sort);
  if (dir !== DEFAULT_LEADERBOARD_DIR) params.set('dir', dir);
  if (page !== DEFAULT_LEADERBOARD_PAGE) params.set('page', String(page));
  if (pageSize !== DEFAULT_LEADERBOARD_PAGE_SIZE) params.set('pageSize', String(pageSize));

  return params.toString();
}

export function paginateLeaderboardEntries<T>(
  entries: readonly T[],
  page: number,
  pageSize: LeaderboardPageSize = DEFAULT_LEADERBOARD_PAGE_SIZE,
): PaginatedResult<T> {
  const safePageSize: LeaderboardPageSize = isPageSize(pageSize)
    ? pageSize
    : DEFAULT_LEADERBOARD_PAGE_SIZE;
  const totalItems = entries.length;

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      pageSize: safePageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPrevious: false,
      hasNext: false,
    };
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage = Number.isInteger(page) && page >= 1 ? page : 1;
  const clampedPage = Math.min(rawPage, totalPages);

  const sliceStart = (clampedPage - 1) * safePageSize;
  const items = entries.slice(sliceStart, sliceStart + safePageSize);
  const startIndex = sliceStart + 1;
  const endIndex = sliceStart + items.length;

  return {
    items,
    page: clampedPage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    hasPrevious: clampedPage > 1,
    hasNext: clampedPage < totalPages,
  };
}

/**
 * Compute each developer's true standing (1-based, competition ranking for ties)
 * across all saved entries in descending order for `sortBy`, independent of any
 * active search filter or display sort direction. Keys are lower-cased usernames.
 */
export function computeLeaderboardRanks(
  entries: LeaderboardEntry[],
  sortBy: keyof LeaderboardEntry,
): Map<string, number> {
  const ordered = [...entries].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    let diff = 0;
    if (typeof valA === 'number' && typeof valB === 'number') {
      diff = valB - valA;
    } else {
      diff = String(valB).localeCompare(String(valA));
    }
    return diff !== 0 ? diff : a.username.localeCompare(b.username);
  });

  const ranks = new Map<string, number>();
  let prevValue: unknown;
  let prevRank = 0;
  ordered.forEach((entry, index) => {
    const value = entry[sortBy];
    const rank = index > 0 && Object.is(value, prevValue) ? prevRank : index + 1;
    ranks.set(entry.username.toLowerCase(), rank);
    prevValue = value;
    prevRank = rank;
  });
  return ranks;
}

export function toggleCompareSelection(
  current: string[],
  username: string,
  max = MAX_COMPARE_SELECTION,
): string[] {
  const target = username.toLowerCase();
  const exists = current.some((u) => u.toLowerCase() === target);
  if (exists) {
    return current.filter((u) => u.toLowerCase() !== target);
  }
  if (current.length >= max) {
    return current;
  }
  return [...current, username];
}

export function pruneCompareSelection(
  selected: string[],
  validUsernames: string[],
): string[] {
  const validSet = new Set(validUsernames.map((u) => u.toLowerCase()));
  return selected.filter((u) => validSet.has(u.toLowerCase()));
}

export function buildComparePath(selected: string[]): string | null {
  if (selected.length !== MAX_COMPARE_SELECTION) {
    return null;
  }
  const params = new URLSearchParams({
    user1: selected[0],
    user2: selected[1],
  });
  return `/compare?${params.toString()}`;
}

export function buildAnalyticsPath(username: string): string {
  return `/analytics?username=${encodeURIComponent(username)}`;
}

export interface RefreshOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/** Raised for HTTP errors, so callers can tell a rate limit (429) from other failures. */
export class LeaderboardRefreshError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'LeaderboardRefreshError';
    this.status = status;
  }
}

export async function fetchRefreshedLeaderboardEntry(
  username: string,
  options: RefreshOptions = {},
): Promise<LeaderboardEntry> {
  const fetchFn = options.fetchImpl ?? fetch;
  const res = await fetchFn(`/api/github/user?username=${encodeURIComponent(username)}`, {
    signal: options.signal,
  });

  if (!res.ok) {
    let message = `Failed to refresh @${username} (HTTP ${res.status})`;
    try {
      const payload = (await res.json()) as { error?: unknown };
      if (typeof payload?.error === 'string' && payload.error.trim()) {
        message = payload.error.trim();
      }
    } catch {
      // keep default HTTP status message
    }
    throw new LeaderboardRefreshError(message, res.status);
  }

  const profile = (await res.json()) as UserProfile;
  if (!profile || !profile.user?.login || !profile.stats) {
    throw new Error(`Invalid profile payload returned for @${username}`);
  }
  return createLeaderboardEntry(profile);
}
