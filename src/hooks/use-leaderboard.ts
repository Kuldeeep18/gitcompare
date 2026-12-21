'use client';

import { useState, useEffect, useCallback } from 'react';
import { LeaderboardEntry } from '@/types/analytics';
import {
  getLeaderboard,
  addToLeaderboard,
  removeFromLeaderboard,
  clearLeaderboard,
} from '@/services/analytics-service';

export type LeaderboardSortField = keyof LeaderboardEntry;
export type LeaderboardSortDirection = 'asc' | 'desc';

export function useLeaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [sortBy, setSortBy] = useState<LeaderboardSortField>('score');
  const [sortDirection, setSortDirection] = useState<LeaderboardSortDirection>('desc');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    // Load after mount so the first client render matches the server HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during SSR
    setEntries(getLeaderboard());
  }, []);

  const add = useCallback((entry: LeaderboardEntry) => {
    const updated = addToLeaderboard(entry);
    setEntries(updated);
  }, []);

  const remove = useCallback((username: string) => {
    const updated = removeFromLeaderboard(username);
    setEntries(updated);
  }, []);

  const clear = useCallback(() => {
    const updated = clearLeaderboard();
    setEntries(updated);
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

    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const filtered = searchQuery
    ? sorted.filter(e => e.username.toLowerCase().includes(searchQuery.toLowerCase()))
    : sorted;

  return {
    entries: filtered,
    savedEntries: sorted,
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
    total: entries.length,
  };
}
