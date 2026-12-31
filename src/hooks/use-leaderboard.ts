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
  type LeaderboardPageSize,
  type LeaderboardQueryState,
  paginateLeaderboardEntries,
  pruneCompareSelection,
  toggleCompareSelection,
} from '@/lib/leaderboard-actions';

export type LeaderboardSortField = keyof LeaderboardEntry;
export type LeaderboardSortDirection = 'asc' | 'desc';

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
  // Changes whenever a "refresh all" run starts or is cancelled, so an older run knows to stop.
  const refreshAllRunRef = useRef(0);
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
      refreshAllRunRef.current += 1;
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
    refreshAllRunRef.current += 1;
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

  const refreshEntry = useCallback(async (username: string): Promise<boolean> => {
    const controller = new AbortController();
    controllersRef.current.set(controller, username);
    setRefreshingUsers((prev) => ({ ...prev, [username]: true }));
    setRefreshErrors((prev) => omitUser(prev, username));

    try {
      const refreshed = await fetchRefreshedLeaderboardEntry(username, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return false;
      const updated = addToLeaderboard(refreshed);
      setEntries(updated);
      setStatusMessage(`Refreshed @${refreshed.username} (score ${refreshed.score}).`);
      return true;
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return false;
      }
      const message = err instanceof Error ? err.message : `Failed to refresh @${username}.`;
      setRefreshErrors((prev) => ({ ...prev, [username]: message }));
      setStatusMessage(`Could not refresh @${username}: ${message}`);
      return false;
    } finally {
      controllersRef.current.delete(controller);
      if (!controller.signal.aborted) {
        setRefreshingUsers((prev) => omitUser(prev, username));
      }
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (refreshAllActive || entries.length === 0) return;
    const run = ++refreshAllRunRef.current;
    const removedUsers = removedUsersRef.current;
    removedUsers.clear();
    setRefreshAllActive(true);
    let succeeded = 0;
    let failed = 0;
    const usernames = entries.map((e) => e.username);
    try {
      for (const username of usernames) {
        // Profiles removed since the run started are skipped, not fetched and saved again.
        if (removedUsers.has(username.toLowerCase())) continue;
        const ok = await refreshEntry(username);
        if (refreshAllRunRef.current !== run) return;
        if (ok) succeeded += 1;
        else if (!removedUsers.has(username.toLowerCase())) failed += 1;
      }
      const attempted = succeeded + failed;
      if (attempted === 0) return;
      setStatusMessage(
        failed > 0
          ? `Refreshed ${succeeded} of ${attempted} profiles (${failed} failed).`
          : `Refreshed all ${succeeded} saved profiles.`,
      );
    } finally {
      if (refreshAllRunRef.current === run) setRefreshAllActive(false);
    }
  }, [entries, refreshAllActive, refreshEntry]);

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
    refreshingUsers,
    refreshErrors,
    refreshAllActive,
    statusMessage,
    total: entries.length,
  };
}
