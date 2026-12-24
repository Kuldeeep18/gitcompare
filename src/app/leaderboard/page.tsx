'use client';

import { useEffect, useId, useRef, useState } from 'react';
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
  X,
} from 'lucide-react';
import Image from 'next/image';
import { formatNumber } from '@/utils/format';
import {
  downloadTextFile,
  leaderboardExportFilename,
  leaderboardToCsv,
  leaderboardToJson,
} from '@/utils/leaderboard-export';

type ConfirmAction =
  | { type: 'remove'; username: string }
  | { type: 'clear' };

const SORT_FIELDS = ['score', 'stars', 'followers', 'contributions'] as const;

export default function LeaderboardPage() {
  const {
    entries,
    savedEntries,
    remove,
    clear,
    sortBy,
    setSortBy,
    sortDirection,
    toggleSortDirection,
    searchQuery,
    setSearchQuery,
    total,
  } = useLeaderboard();

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const hasSavedEntries = total > 0;
  const hasSearchMiss = hasSavedEntries && entries.length === 0 && searchQuery.length > 0;

  const handleSortSelect = (field: (typeof SORT_FIELDS)[number]) => {
    if (sortBy === field) {
      toggleSortDirection();
      return;
    }
    setSortBy(field);
  };

  const handleExport = (format: 'csv' | 'json') => {
    if (!hasSavedEntries) return;

    if (format === 'csv') {
      downloadTextFile(
        leaderboardExportFilename('csv'),
        leaderboardToCsv(savedEntries),
        'text/csv;charset=utf-8'
      );
      return;
    }

    downloadTextFile(
      leaderboardExportFilename('json'),
      leaderboardToJson(savedEntries),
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
    }
    setConfirmAction(null);
  };

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 flex items-center justify-center gap-3">
          <Trophy className="h-8 w-8 text-yellow-400 animate-bounce" />
          <span>Local Leaderboard</span>
        </h1>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Global rankings of analyzed developer profiles. Compare developer metrics side-by-side.
        </p>
      </div>

      {/* Filter, sort, and export actions */}
      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-4 mb-8 space-y-4">
        <div className="flex flex-col lg:flex-row gap-4 lg:items-center lg:justify-between">
          <div className="relative flex items-center bg-card/50 border border-border dark:border-white/10 rounded-xl px-4 py-2 w-full lg:max-w-xs">
            <Search className="h-4 w-4 text-muted-foreground mr-2 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search profiles..."
              aria-label="Search saved profiles"
              className="bg-transparent border-none outline-none w-full text-foreground placeholder-muted-foreground text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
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
            {SORT_FIELDS.map((field) => (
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
            onClick={toggleSortDirection}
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
            Showing {entries.length} of {total} saved {total === 1 ? 'profile' : 'profiles'}
            {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}.
          </p>
        )}
      </div>

      {!hasSavedEntries ? (
        <div className="rounded-2xl border border-border/60 dark:border-white/5 bg-card/20 py-20 text-center text-muted-foreground">
          <Trophy className="h-12 w-12 mx-auto mb-4 opacity-25" />
          <p className="font-semibold mb-1">Leaderboard is empty</p>
          <p className="text-sm">Run a profile comparison or user analysis to populate entries.</p>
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
            onClick={() => setSearchQuery('')}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-sm font-medium text-white transition-all hover:shadow-lg hover:shadow-indigo-500/25"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="py-4 px-6 w-16 text-center">Rank</th>
                  <th className="py-4 px-6">Developer</th>
                  <th className="py-4 px-6 text-center">Dev Score</th>
                  <th className="py-4 px-6 text-center">Stars</th>
                  <th className="py-4 px-6 text-center">Followers</th>
                  <th className="py-4 px-6 text-center">Activity</th>
                  <th className="py-4 px-6 w-16 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((entry, idx) => (
                  <tr key={entry.username} className="hover:bg-muted/60 dark:hover:bg-white/5 transition-colors">
                    <td className="py-4 px-6 text-center font-bold text-muted-foreground">{idx + 1}</td>
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="relative h-9 w-9 rounded-full overflow-hidden border border-border dark:border-white/10">
                          <Image src={entry.avatarUrl} alt={entry.username} fill className="object-cover" />
                        </div>
                        <span className="font-bold text-foreground hover:text-indigo-400 transition-colors">
                          @{entry.username}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-6 text-center font-extrabold text-indigo-400">{entry.score}</td>
                    <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.stars)}</td>
                    <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.followers)}</td>
                    <td className="py-4 px-6 text-center text-sm font-semibold">{formatNumber(entry.contributions)}</td>
                    <td className="py-4 px-6 text-center">
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'remove', username: entry.username })}
                        className="p-1.5 rounded-lg text-red-400/70 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                        title={`Remove @${entry.username} from leaderboard`}
                        aria-label={`Remove @${entry.username} from leaderboard`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
