'use client';

import { Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLeaderboard } from '@/hooks/use-leaderboard';
import {
  Search,
  Trophy,
  Trash2,
  ArrowDown,
  ArrowUp,
  FileJson,
  FileSpreadsheet,
  AlertTriangle,
  GitCompare,
  RefreshCw,
  X,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { AvatarFallback } from '@/components/shared/avatar-fallback';
import { safeGitHubAvatarUrl } from '@/lib/avatar-url';
import { formatNumber } from '@/utils/format';
import { validateGitHubUsername } from '@/lib/comparison-usernames';
import type { LeaderboardEntry } from '@/types/analytics';
import {
  buildAnalyticsPath,
  buildComparePath,
  buildLeaderboardQuery,
  fetchRefreshedLeaderboardEntry,
  LEADERBOARD_PAGE_SIZES,
  LEADERBOARD_SORT_FIELDS,
  type LeaderboardPageSize,
  type LeaderboardSortOption,
  MAX_COMPARE_SELECTION,
  parseLeaderboardQuery,
} from '@/lib/leaderboard-actions';
import {
  downloadTextFile,
  leaderboardExportFilename,
  leaderboardToCsv,
  leaderboardToJson,
} from '@/utils/leaderboard-export';

type ConfirmAction =
  | { type: 'remove'; username: string }
  | { type: 'clear' };

function LeaderboardFallback() {
  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 flex items-center justify-center gap-3">
          <Trophy className="h-8 w-8 text-yellow-400" />
          <span>Local Leaderboard</span>
        </h1>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Loading saved rankings…
        </p>
      </div>
    </div>
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={<LeaderboardFallback />}>
      <LeaderboardContent />
    </Suspense>
  );
}

function LeaderboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const initialQuery = parseLeaderboardQuery(searchParamsString);
  const {
    entries,
    paginatedEntries,
    pagination,
    page,
    setPage,
    pageSize,
    setPageSize,
    savedEntries,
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
    total,
  } = useLeaderboard(initialQuery);

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const pageSizeSelectId = useId();
  const lastPushedQueryRef = useRef<string | null>(null);

  const syncQueryToUrl = useCallback(
    (next: {
      q?: string;
      sort?: LeaderboardSortOption;
      dir?: 'asc' | 'desc';
      page?: number;
      pageSize?: LeaderboardPageSize;
    }) => {
      const nextSort = next.sort ?? (
        (LEADERBOARD_SORT_FIELDS as readonly string[]).includes(sortBy)
          ? (sortBy as LeaderboardSortOption)
          : 'score'
      );
      const nextQuery = buildLeaderboardQuery(
        {
          q: next.q ?? searchQuery,
          sort: nextSort,
          dir: next.dir ?? sortDirection,
          page: next.page ?? page,
          pageSize: next.pageSize ?? pageSize,
        },
        searchParamsString,
      );

      if (nextQuery === searchParamsString) return;
      lastPushedQueryRef.current = nextQuery;
      const targetUrl = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      router.replace(targetUrl, { scroll: false });
    },
    [page, pageSize, pathname, router, searchParamsString, searchQuery, sortBy, sortDirection],
  );

  // Restore state on browser back/forward or external URL change.
  useEffect(() => {
    if (lastPushedQueryRef.current === searchParamsString) {
      lastPushedQueryRef.current = null;
      return;
    }

    const parsed = parseLeaderboardQuery(searchParamsString);
    setSearchQuery(parsed.q);
    setSortBy(parsed.sort);
    setSortDirection(parsed.dir);
    setPageSize(parsed.pageSize);
    setPage(parsed.page);
  }, [searchParamsString, setPage, setPageSize, setSearchQuery, setSortBy, setSortDirection]);

  // Keep URL page in sync when filtering or deleting clamps the current page.
  useEffect(() => {
    if (!isLoaded) return;
    const parsed = parseLeaderboardQuery(searchParamsString);
    if (parsed.page !== pagination.page && entries.length >= 0) {
      setPage(pagination.page);
      syncQueryToUrl({ page: pagination.page });
    }
  }, [entries.length, isLoaded, pagination.page, searchParamsString, setPage, syncQueryToUrl]);

  const hasSavedEntries = total > 0;
  const hasSearchMiss = hasSavedEntries && entries.length === 0 && searchQuery.length > 0;
  const comparePath = buildComparePath(selectedUsers);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setPage(1);
    syncQueryToUrl({ q: value, page: 1 });
  };

  const handleSortSelect = (field: LeaderboardSortOption) => {
    if (sortBy === field) {
      const nextDir = sortDirection === 'desc' ? 'asc' : 'desc';
      toggleSortDirection();
      setPage(1);
      syncQueryToUrl({ dir: nextDir, page: 1 });
      return;
    }
    setSortBy(field);
    setPage(1);
    syncQueryToUrl({ sort: field, page: 1 });
  };

  const handleToggleSortDirection = () => {
    const nextDir = sortDirection === 'desc' ? 'asc' : 'desc';
    toggleSortDirection();
    setPage(1);
    syncQueryToUrl({ dir: nextDir, page: 1 });
  };

  const handlePageSizeChange = (nextSize: LeaderboardPageSize) => {
    setPageSize(nextSize);
    setPage(1);
    syncQueryToUrl({ pageSize: nextSize, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(nextPage, pagination.totalPages));
    setPage(bounded);
    syncQueryToUrl({ page: bounded });
  };

  const handleExport = (format: 'csv' | 'json') => {
    if (!hasSavedEntries) return;

    if (format === 'csv') {
      downloadTextFile(
        leaderboardExportFilename('csv'),
        leaderboardToCsv(savedEntries, ranks),
        'text/csv;charset=utf-8'
      );
      return;
    }

    downloadTextFile(
      leaderboardExportFilename('json'),
      leaderboardToJson(savedEntries, ranks),
      'application/json;charset=utf-8'
    );
  };

  const handleConfirm = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'remove') {
      remove(confirmAction.username);
    } else {
      clear();
      setSearchQuery('');
      setPage(1);
      syncQueryToUrl({ q: '', page: 1 });
    }
    setConfirmAction(null);
  };

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 flex items-center justify-center gap-3">
          <Trophy className="h-8 w-8 text-yellow-400 animate-bounce motion-reduce:animate-none" />
          <span>Local Leaderboard</span>
        </h1>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Global rankings of analyzed developer profiles. Compare developer metrics side-by-side.
        </p>
      </div>

      {/* Direct developer quick-add */}
      <QuickAddDeveloper onAdd={add} />

      {/* Filter, sort, and export actions */}
      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-4 mb-8 space-y-4">
        <div className="flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
          <div className="relative flex items-center bg-card/50 border border-border dark:border-white/10 rounded-xl px-4 py-2 w-full lg:max-w-xs">
            <Search className="h-4 w-4 text-muted-foreground mr-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search profiles..."
              aria-label="Search saved profiles"
              className="bg-transparent border-none outline-none w-full text-foreground placeholder-muted-foreground text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="ml-2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-white/10 transition-colors"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (comparePath) router.push(comparePath);
              }}
              disabled={!comparePath}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <GitCompare className="h-3.5 w-3.5" />
              Compare selected ({selectedUsers.length}/{MAX_COMPARE_SELECTION})
            </button>
            {selectedUsers.length > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-border dark:border-white/10 text-muted-foreground hover:text-foreground transition-colors"
              >
                Clear selection
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={!hasSavedEntries || refreshAllActive}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-foreground hover:bg-muted dark:hover:bg-white/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshAllActive ? 'animate-spin' : ''}`} />
              {refreshAllActive ? 'Refreshing…' : 'Refresh all'}
            </button>
            {refreshAllActive && (
              <button
                type="button"
                onClick={cancelRefreshAll}
                aria-label="Cancel refreshing all profiles"
                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-border dark:border-white/10 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={!hasSavedEntries}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-foreground hover:bg-muted dark:hover:bg-white/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport('json')}
              disabled={!hasSavedEntries}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-foreground hover:bg-muted dark:hover:bg-white/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FileJson className="h-3.5 w-3.5 text-indigo-400" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction({ type: 'clear' })}
              disabled={!hasSavedEntries}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-red-400/20 bg-red-400/10 text-red-400 hover:bg-red-400/15 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground uppercase font-bold tracking-wider mr-1">Sort by:</span>
            {LEADERBOARD_SORT_FIELDS.map((field) => (
              <button
                key={field}
                type="button"
                onClick={() => handleSortSelect(field)}
                aria-pressed={sortBy === field}
                className={`inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
                  sortBy === field
                    ? 'border-indigo-500/30 bg-indigo-500/15 text-indigo-400'
                    : 'border-border/60 dark:border-white/5 bg-muted/60 dark:bg-white/5 text-muted-foreground hover:bg-muted dark:hover:bg-white/10'
                }`}
              >
                <span className="capitalize">{field}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleToggleSortDirection}
            aria-label={
              sortDirection === 'desc'
                ? 'Sorted descending. Switch to ascending'
                : 'Sorted ascending. Switch to descending'
            }
            className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto text-xs font-semibold px-3 py-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25 transition-all"
          >
            {sortDirection === 'desc' ? (
              <ArrowDown className="h-3.5 w-3.5" />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" />
            )}
            {sortDirection === 'desc' ? 'Descending' : 'Ascending'}
          </button>
        </div>

        {hasSavedEntries && (
          <p className="text-xs text-muted-foreground">
            {entries.length > 0
              ? `Showing ${pagination.startIndex}–${pagination.endIndex} of ${entries.length} matching ${entries.length === 1 ? 'profile' : 'profiles'} (${total} saved total)`
              : `Showing 0 of ${total} saved ${total === 1 ? 'profile' : 'profiles'}`}
            {searchQuery.trim() ? ` for “${searchQuery.trim()}”` : ''}.
            Select any {MAX_COMPARE_SELECTION} rows to launch a side-by-side comparison.
          </p>
        )}
        <p className="text-xs text-muted-foreground min-h-[1rem]" role="status" aria-live="polite">
          {statusMessage}
        </p>
      </div>

      {!hasSavedEntries ? (
        <div className="rounded-2xl border border-border/60 dark:border-white/5 bg-card/20 py-20 text-center text-muted-foreground">
          <Trophy className="h-12 w-12 mx-auto mb-4 opacity-25" />
          <p className="font-semibold mb-1">Leaderboard is empty</p>
          <p className="text-sm">Add a developer above or run a profile comparison or user analysis.</p>
        </div>
      ) : hasSearchMiss ? (
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/20 py-16 px-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500/10 border border-indigo-500/20">
            <Search className="h-6 w-6 text-indigo-400" />
          </div>
          <p className="font-semibold mb-1 text-foreground">No matching profiles</p>
          <p className="text-sm text-muted-foreground max-w-md mx-auto mb-5">
            No saved leaderboard entries match “{searchQuery.trim()}”. Try a different username or clear the search.
          </p>
          <button
            type="button"
            onClick={() => handleSearchChange('')}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-sm font-medium text-white transition-all hover:shadow-lg hover:shadow-indigo-500/25"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="py-4 px-3 w-12 text-center">
                      <span className="sr-only">Select for comparison</span>
                    </th>
                    <th scope="col" className="py-4 px-4 w-16 text-center">Rank</th>
                    <th scope="col" className="py-4 px-6">Developer</th>
                    <th scope="col" className="py-4 px-6 text-center">Dev Score</th>
                    <th scope="col" className="py-4 px-6 text-center">Stars</th>
                    <th scope="col" className="py-4 px-6 text-center">Followers</th>
                    <th scope="col" className="py-4 px-6 text-center">Repos</th>
                    <th scope="col" className="py-4 px-6 text-center">Activity</th>
                    <th scope="col" className="py-4 px-4 w-28 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 dark:divide-white/5">
                  {paginatedEntries.map((entry, idx) => {
                    const isSelected = selectedUsers.some(
                      (u) => u.toLowerCase() === entry.username.toLowerCase(),
                    );
                    const selectionDisabled =
                      !isSelected && selectedUsers.length >= MAX_COMPARE_SELECTION;
                    const isRefreshing = Boolean(refreshingUsers[entry.username]);
                    const rowError = refreshErrors[entry.username];
                    const avatarUrl = safeGitHubAvatarUrl(entry.avatarUrl);
                    return (
                      <tr key={entry.username} className="hover:bg-muted/60 dark:hover:bg-white/5 transition-colors">
                        <td className="py-4 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={selectionDisabled}
                            onChange={() => toggleSelection(entry.username)}
                            aria-label={`Select @${entry.username} for comparison`}
                            title={
                              selectionDisabled
                                ? `Maximum ${MAX_COMPARE_SELECTION} developers selected`
                                : `Select @${entry.username} for comparison`
                            }
                            className="h-4 w-4 accent-indigo-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </td>
                        <td className="py-4 px-4 text-center font-bold text-muted-foreground">
                          {ranks.get(entry.username.toLowerCase()) ?? pagination.startIndex + idx}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="relative h-9 w-9 rounded-full overflow-hidden border border-border dark:border-white/10 shrink-0">
                              {avatarUrl ? (
                                <Image
                                  src={avatarUrl}
                                  alt={entry.username}
                                  fill
                                  sizes="36px"
                                  className="object-cover"
                                />
                              ) : (
                                <AvatarFallback
                                  label={entry.username}
                                  username={entry.username}
                                  className="absolute inset-0 h-full w-full text-xs"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <Link
                                href={buildAnalyticsPath(entry.username)}
                                className="font-bold text-foreground hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                              >
                                @{entry.username}
                              </Link>
                              {rowError && (
                                <p className="text-xs text-red-600 dark:text-red-400 mt-0.5" role="alert">
                                  {rowError}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-6 text-center font-extrabold text-indigo-700 dark:text-indigo-300">{entry.score}</td>
                        <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.stars)}</td>
                        <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.followers)}</td>
                        <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.repos)}</td>
                        <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.contributions)}</td>
                        <td className="py-4 px-4 text-center">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isRefreshing || refreshAllActive}
                              onClick={() => void refreshEntry(entry.username)}
                              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted dark:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              title={`Refresh @${entry.username}`}
                              aria-label={`Refresh @${entry.username}`}
                            >
                              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction({ type: 'remove', username: entry.username })}
                              className="p-1.5 rounded-lg text-red-500/80 dark:text-red-400/70 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              title={`Remove @${entry.username} from leaderboard`}
                              aria-label={`Remove @${entry.username} from leaderboard`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination controls */}
          <nav
            aria-label="Leaderboard pagination"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md px-4 py-3"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <label htmlFor={pageSizeSelectId} className="font-medium">
                Rows per page
              </label>
              <select
                id={pageSizeSelectId}
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value) as LeaderboardPageSize)}
                className="rounded-lg border border-border dark:border-white/10 bg-card px-2 py-1 text-xs font-semibold text-foreground outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                {LEADERBOARD_PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-xs text-muted-foreground">
                Page <strong className="text-foreground">{pagination.page}</strong> of{' '}
                <strong className="text-foreground">{pagination.totalPages}</strong>
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={!pagination.hasPrevious}
                  aria-label="Previous page"
                  className="inline-flex items-center gap-1 rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted dark:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={!pagination.hasNext}
                  aria-label="Next page"
                  className="inline-flex items-center gap-1 rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted dark:hover:bg-white/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </nav>
        </div>
      )}

      {confirmAction && (
        <ConfirmDialog
          action={confirmAction}
          onCancel={() => setConfirmAction(null)}
          onConfirm={handleConfirm}
        />
      )}
    </div>
  );
}

function QuickAddDeveloper({ onAdd }: { onAdd: (entry: LeaderboardEntry) => void }) {
  const inputId = useId();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    setError(null);
    setSuccess(null);

    const validation = validateGitHubUsername(username);
    if ('error' in validation) {
      setError(validation.error);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    try {
      const entry = await fetchRefreshedLeaderboardEntry(validation.username, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      onAdd(entry);
      setUsername('');
      setSuccess(`Added @${entry.username} (score ${entry.score}) to the leaderboard.`);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Could not add developer right now. Please try again.';
      setError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-4 mb-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <label htmlFor={inputId} className="sr-only">
            Add GitHub developer by username
          </label>
          <div className="relative flex items-center bg-card/50 border border-border dark:border-white/10 rounded-xl px-4 py-2">
            <UserPlus className="h-4 w-4 text-muted-foreground mr-2 shrink-0" />
            <input
              id={inputId}
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError(null);
                if (success) setSuccess(null);
              }}
              placeholder="Add developer by GitHub username (e.g. octocat)"
              autoComplete="off"
              spellCheck={false}
              disabled={loading}
              aria-invalid={error ? 'true' : undefined}
              className="bg-transparent border-none outline-none w-full text-foreground placeholder-muted-foreground text-sm disabled:opacity-60"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Adding…
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Add Developer
            </>
          )}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400" role="status" aria-live="polite">
          {success}
        </p>
      )}
    </form>
  );
}

function ConfirmDialog({
  action,
  onCancel,
  onConfirm,
}: {
  action: ConfirmAction;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const isClear = action.type === 'clear';

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = originalOverflow;
      previouslyFocused?.focus();
    };
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-full max-w-md rounded-2xl border border-border dark:border-white/10 bg-card shadow-2xl shadow-black/40 p-6 animate-fade-in"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3 mb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-400/10 border border-red-400/20">
            <AlertTriangle className="h-5 w-5 text-red-400" />
          </div>
          <div>
            <h2 id={titleId} className="text-lg font-bold text-foreground">
              {isClear ? 'Clear the leaderboard?' : 'Remove this profile?'}
            </h2>
            <p id={descriptionId} className="text-sm text-muted-foreground mt-1">
              {isClear
                ? 'This will permanently delete every saved leaderboard entry from this browser.'
                : `Remove @${action.username} from your saved leaderboard standings.`}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-lg border border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 px-4 py-2 text-sm font-semibold hover:bg-muted dark:hover:bg-white/10 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-400 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
            {isClear ? 'Clear all' : 'Remove'}
          </button>
        </div>
      </div>
    </div>
  );
}
