'use client';

import { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import {
  clearRepoHistory,
  readRepoHistory,
  removeRepoHistory,
  repoPairKey,
  REPO_HISTORY_EVENT,
  REPO_HISTORY_KEY,
  type RepoHistoryEntry,
} from '@/lib/repo-comparison-history';

export function RepoComparisonHistory({
  onSelect,
}: {
  onSelect: (repoA: string, repoB: string) => void;
}) {
  const [entries, setEntries] = useState<RepoHistoryEntry[]>([]);

  useEffect(() => {
    const refresh = () => setEntries(readRepoHistory());
    const onStorage = (event: StorageEvent) => {
      if (event.key === REPO_HISTORY_KEY || event.key === null) refresh();
    };
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener(REPO_HISTORY_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(REPO_HISTORY_EVENT, refresh);
    };
  }, []);

  if (entries.length === 0) return null;

  return (
    <section className="mt-6" aria-labelledby="recent-repo-heading">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 id="recent-repo-heading" className="flex items-center gap-1.5 text-sm font-semibold">
          <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Recent Repository Comparisons
        </h2>
        <button
          type="button"
          onClick={clearRepoHistory}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          Clear all
        </button>
      </div>
      <ul className="space-y-2">
        {entries.map((entry) => (
          <li
            key={repoPairKey(entry)}
            className="flex items-center gap-2 rounded-lg border border-border dark:border-white/10 bg-card/60 px-3 py-2"
          >
            <button
              type="button"
              onClick={() => onSelect(entry.repoA, entry.repoB)}
              className="min-w-0 flex-1 text-left text-xs font-medium break-all hover:underline"
            >
              {entry.repoA} vs {entry.repoB}
            </button>
            <button
              type="button"
              onClick={() => removeRepoHistory(entry)}
              aria-label={`Remove ${entry.repoA} vs ${entry.repoB} from history`}
              className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
