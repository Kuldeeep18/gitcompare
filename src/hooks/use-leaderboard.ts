'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { LeaderboardEntry } from '@/types/analytics';
import {
  getLeaderboard,
  addToLeaderboard,
  removeFromLeaderboard,
  clearLeaderboard,
  LEADERBOARD_KEY,
  LEADERBOARD_UPDATED_EVENT,
} from '@/services/analytics-service';
import {
  DEFAULT_LEADERBOARD_DIR,
  DEFAULT_LEADERBOARD_PAGE,
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  DEFAULT_LEADERBOARD_SORT,
  computeLeaderboardRanks,
  fetchRefreshedLeaderboardEntry,
  LeaderboardRefreshError,
  type LeaderboardPageSize,
  type LeaderboardQueryState,
  paginateLeaderboardEntries,
  pruneCompareSelection,
  toggleCompareSelection,
} from '@/lib/leaderboard-actions';

export type LeaderboardSortField = keyof LeaderboardEntry;
export type LeaderboardSortDirection = 'asc' | 'desc';

type RefreshOutcome = 'refreshed' | 'failed' | 'rate-limited' | 'aborted';

interface RefreshAllRun {
  total: number;
  succeeded: number;
  /** The request in progress, so that cancelling can abort it and reset its row. */
  current: { username: string; controller: AbortController } | null;
}

const isSameUser = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function omitUser<T>(record: Record<string, T>, username: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !isSameUser(key, username)));
}

export function useLeaderboard(initialQuery?: Partial<LeaderboardQueryState>) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [sortBy, setSortBy] = useState<LeaderboardSortField>(
    initialQuery?.sort ?? DEFAULT_LEADERBOARD_SORT,
  );
  const [sortDirection, setSortDirection] = useState<LeaderboardSortDirection>(
    initialQuery?.dir ?? DEFAULT_LEADERBOARD_DIR,
  );
  const [searchQuery, setSearchQuery] = useState(initialQuery?.q ?? '');
  const [page, setPage] = useState<number>(initialQuery?.page ?? DEFAULT_LEADERBOARD_PAGE);
  const [pageSize, setPageSize] = useState<LeaderboardPageSize>(
    initialQuery?.pageSize ?? DEFAULT_LEADERBOARD_PAGE_SIZE,
  );
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [refreshingUsers, setRefreshingUsers] = useState<Record<string, boolean>>({});
  const [refreshErrors, setRefreshErrors] = useState<Record<string, string>>({});
  const [refreshAllActive, setRefreshAllActive] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const [isLoaded, setIsLoaded] = useState(false);
  // Active refresh requests, each with the username it was started for.
  const controllersRef = useRef<Map<AbortController, string>>(new Map());
  // The active "refresh all" run. A run stops as soon as it is no longer the one stored here.
  const refreshAllRunRef = useRef<RefreshAllRun | null>(null);
  // Lowercased usernames removed since the current "refresh all" run started.
  const removedUsersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const syncFromStorage = () => {
      const latest = getLeaderboard();
      setEntries(latest);
      setSelectedUsers((prev) =>
        pruneCompareSelection(prev, latest.map((e) => e.username)),
      );
    };

    // Load after mount so the first client render matches the server HTML.
    syncFromStorage();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during SSR
    setIsLoaded(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LEADERBOARD_KEY) {
        syncFromStorage();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(LEADERBOARD_UPDATED_EVENT, syncFromStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(LEADERBOARD_UPDATED_EVENT, syncFromStorage);
    };
  }, []);

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      refreshAllRunRef.current = null;
      for (const controller of controllers.keys()) {
        controller.abort();
      }
      controllers.clear();
    };
  }, []);

  const add = useCallback((entry: LeaderboardEntry) => {
    removedUsersRef.current.delete(entry.username.toLowerCase());
    const updated = addToLeaderboard(entry);
    setEntries(updated);
  }, []);

  const remove = useCallback((username: string) => {
    removedUsersRef.current.add(username.toLowerCase());
    for (const [controller, refreshingUser] of controllersRef.current) {
      if (isSameUser(refreshingUser, username)) {
        controller.abort();
        controllersRef.current.delete(controller);
      }
    }
    const updated = removeFromLeaderboard(username);
    setEntries(updated);
    setSelectedUsers((prev) => pruneCompareSelection(prev, updated.map((e) => e.username)));
    setRefreshingUsers((prev) => omitUser(prev, username));
    setRefreshErrors((prev) => omitUser(prev, username));
  }, []);

  const clear = useCallback(() => {
    refreshAllRunRef.current = null;
    for (const controller of controllersRef.current.keys()) {
      controller.abort();
    }
    controllersRef.current.clear();
    const updated = clearLeaderboard();
    setEntries(updated);
    setSelectedUsers([]);
    setRefreshAllActive(false);
    setRefreshingUsers({});
    setRefreshErrors({});
    setStatusMessage('Cleared all saved leaderboard profiles.');
  }, []);

  const toggleSelection = useCallback((username: string) => {
    setSelectedUsers((prev) => {
      const next = toggleCompareSelection(prev, username);
      if (next === prev && !prev.some((u) => u.toLowerCase() === username.toLowerCase())) {
        setStatusMessage('You can select up to 2 developers to compare.');
      } else {
        setStatusMessage(`${next.length} of 2 developers selected for comparison.`);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedUsers([]);
    setStatusMessage('Selection cleared.');
  }, []);

  const refreshEntry = useCallback(async (
    username: string,
    controller = new AbortController(),
  ): Promise<RefreshOutcome> => {
    controllersRef.current.set(controller, username);
    setRefreshingUsers((prev) => ({ ...prev, [username]: true }));
    setRefreshErrors((prev) => omitUser(prev, username));

    try {
      const refreshed = await fetchRefreshedLeaderboardEntry(username, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return 'aborted';
      const updated = addToLeaderboard(refreshed);
      setEntries(updated);
      setStatusMessage(`Refreshed @${refreshed.username} (score ${refreshed.score}).`);
      return 'refreshed';
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return 'aborted';
      }
      const message = err instanceof Error ? err.message : `Failed to refresh @${username}.`;
      setRefreshErrors((prev) => ({ ...prev, [username]: message }));
      setStatusMessage(`Could not refresh @${username}: ${message}`);
      return err instanceof LeaderboardRefreshError && err.status === 429 ? 'rate-limited' : 'failed';
    } finally {
      controllersRef.current.delete(controller);
      if (!controller.signal.aborted) {
        setRefreshingUsers((prev) => omitUser(prev, username));
      }
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (refreshAllActive || entries.length === 0) return;
    const usernames = entries.map((e) => e.username);
    const run: RefreshAllRun = { total: usernames.length, succeeded: 0, current: null };
    refreshAllRunRef.current = run;
    const removedUsers = removedUsersRef.current;
    removedUsers.clear();
    setRefreshAllActive(true);
    let failed = 0;
    try {
      for (const username of usernames) {
        // Profiles removed since the run started are skipped, not fetched and saved again.
        if (removedUsers.has(username.toLowerCase())) continue;
        const controller = new AbortController();
        run.current = { username, controller };
        const outcome = await refreshEntry(username, controller);
        if (refreshAllRunRef.current !== run) return;
        if (outcome === 'rate-limited') {
          // Every further request would hit the same limit.
          setStatusMessage(
            `Stopped by the GitHub rate limit after refreshing ${run.succeeded} of ${run.total} profiles.`,
          );
          return;
        }
        if (outcome === 'refreshed') run.succeeded += 1;
        else if (!removedUsers.has(username.toLowerCase())) failed += 1;
      }
      const attempted = run.succeeded + failed;
      if (attempted === 0) return;
      setStatusMessage(
        failed > 0
          ? `Refreshed ${run.succeeded} of ${attempted} profiles (${failed} failed).`
          : `Refreshed all ${run.succeeded} saved profiles.`,
      );
    } finally {
      if (refreshAllRunRef.current === run) {
        refreshAllRunRef.current = null;
        setRefreshAllActive(false);
      }
    }
  }, [entries, refreshAllActive, refreshEntry]);

  const cancelRefreshAll = useCallback(() => {
    const run = refreshAllRunRef.current;
    if (!run) return;
    refreshAllRunRef.current = null;
    if (run.current) {
      const { username, controller } = run.current;
      controller.abort();
      // An aborted refresh leaves its row alone, so the loading state is reset here.
      setRefreshingUsers((prev) => omitUser(prev, username));
    }
    setRefreshAllActive(false);
    setStatusMessage(`Cancelled after refreshing ${run.succeeded} of ${run.total} profiles.`);
  }, []);

  const toggleSortDirection = useCallback(() => {
    setSortDirection((current) => (current === 'desc' ? 'asc' : 'desc'));
  }, []);

  const sorted = [...entries].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    let comparison = 0;

    if (typeof valA === 'number' && typeof valB === 'number') {
      comparison = valA - valB;
    } else {
      comparison = String(valA).localeCompare(String(valB));
    }

    // Ties stay in A-Z order in both directions, the same order the ranks use.
    if (comparison === 0) return a.username.localeCompare(b.username);
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const ranks = computeLeaderboardRanks(entries, sortBy);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = normalizedQuery
    ? sorted.filter((e) => e.username.toLowerCase().includes(normalizedQuery))
    : sorted;

  const pagination = paginateLeaderboardEntries(filtered, page, pageSize);

  return {
    entries: filtered,
    paginatedEntries: pagination.items,
    pagination,
    page: pagination.page,
    setPage,
    pageSize,
    setPageSize,
    savedEntries: sorted,
    isLoaded,
    ranks,
    add,
    remove,
    clear,
    sortBy,
    setSortBy,
    sortDirection,
    setSortDirection,
    toggleSortDirection,
    searchQuery,
    setSearchQuery,
    selectedUsers,
    toggleSelection,
    clearSelection,
    refreshEntry,
    refreshAll,
    cancelRefreshAll,
    refreshingUsers,
    refreshErrors,
    refreshAllActive,
    statusMessage,
    total: entries.length,
  };
}
