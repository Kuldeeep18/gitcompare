export const REPO_HISTORY_KEY = 'gitcompare:repo-comparison-history:v1';
export const REPO_HISTORY_EVENT = 'gitcompare-repo-history-changed';
export const REPO_HISTORY_LIMIT = 5;

export type RepoHistoryEntry = {
  repoA: string;
  repoB: string;
  comparedAt: string;
};

function isRepoName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^[A-Za-z0-9-]{1,39}\/([A-Za-z0-9._-]{1,100})$/.exec(value);
  return match !== null && match[1] !== '.' && match[1] !== '..';
}

function isEntry(value: unknown): value is RepoHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<RepoHistoryEntry>;
  return isRepoName(entry.repoA) && isRepoName(entry.repoB)
    && entry.repoA.toLowerCase() !== entry.repoB.toLowerCase()
    && typeof entry.comparedAt === 'string' && Number.isFinite(Date.parse(entry.comparedAt));
}

/** Same two repositories in either order, ignoring case. */
export function repoPairKey(entry: Pick<RepoHistoryEntry, 'repoA' | 'repoB'>): string {
  return [entry.repoA.toLowerCase(), entry.repoB.toLowerCase()].sort().join('|');
}

export function addRepoHistory(
  entries: RepoHistoryEntry[], entry: RepoHistoryEntry,
): RepoHistoryEntry[] {
  if (!isEntry(entry)) return entries.slice(0, REPO_HISTORY_LIMIT);
  const key = repoPairKey(entry);
  return [entry, ...entries.filter((item) => repoPairKey(item) !== key)].slice(0, REPO_HISTORY_LIMIT);
}

export function readRepoHistory(): RepoHistoryEntry[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(REPO_HISTORY_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(isEntry).slice(0, REPO_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function writeRepoHistory(entries: RepoHistoryEntry[]): void {
  try {
    window.localStorage.setItem(REPO_HISTORY_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event(REPO_HISTORY_EVENT));
  } catch {
    // Comparisons remain available when browser storage is blocked or full.
  }
}

export function saveRepoHistory(repoA: string, repoB: string): void {
  writeRepoHistory(addRepoHistory(readRepoHistory(), {
    repoA, repoB, comparedAt: new Date().toISOString(),
  }));
}

export function removeRepoHistory(entry: RepoHistoryEntry): void {
  const key = repoPairKey(entry);
  writeRepoHistory(readRepoHistory().filter((item) => repoPairKey(item) !== key));
}

export function clearRepoHistory(): void {
  writeRepoHistory([]);
}
