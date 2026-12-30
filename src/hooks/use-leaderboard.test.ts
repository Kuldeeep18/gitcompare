// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getLeaderboard, LEADERBOARD_KEY } from '@/services/analytics-service';
import type { LeaderboardEntry } from '@/types/analytics';
import { useLeaderboard } from './use-leaderboard';

function entry(username: string, score: number, stars: number): LeaderboardEntry {
  return {
    username,
    score,
    stars,
    avatarUrl: '',
    followers: 0,
    repos: 1,
    contributions: 0,
    addedAt: '2026-01-01T00:00:00.000Z',
  };
}

const alpha = entry('alpha', 20, 3);
const bravo = entry('Bravo', 100, 2);
const zephyr = entry('zephyr', 5, 10);
const usernames = (entries: LeaderboardEntry[]) => entries.map(({ username }) => username);

function seed(entries: LeaderboardEntry[] = [alpha, zephyr, bravo]) {
  localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('useLeaderboard', () => {
  it('hydrates saved entries on mount, sorts by descending score and leaves storage intact', () => {
    seed();
    const { result } = renderHook(() => useLeaderboard());
    expect(result.current.isLoaded).toBe(true);
    expect(result.current.total).toBe(3);
    expect(result.current.sortBy).toBe('score');
    expect(result.current.sortDirection).toBe('desc');
    expect(usernames(result.current.entries)).toEqual(['Bravo', 'alpha', 'zephyr']);
    expect(getLeaderboard()).toEqual([alpha, zephyr, bravo]);
  });

  it('sorts numerically and alphabetically, including direction toggles', () => {
    seed();
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.toggleSortDirection());
    expect(result.current.sortDirection).toBe('asc');
    expect(usernames(result.current.entries)).toEqual(['zephyr', 'alpha', 'Bravo']);
    act(() => result.current.setSortBy('stars'));
    expect(usernames(result.current.entries)).toEqual(['Bravo', 'alpha', 'zephyr']);
    act(() => result.current.setSortBy('username'));
    expect(usernames(result.current.entries)).toEqual(['alpha', 'Bravo', 'zephyr']);
    act(() => result.current.toggleSortDirection());
    expect(result.current.sortDirection).toBe('desc');
    expect(usernames(result.current.entries)).toEqual(['zephyr', 'Bravo', 'alpha']);
    act(() => result.current.setSortDirection('asc'));
    expect(usernames(result.current.entries)).toEqual(['alpha', 'Bravo', 'zephyr']);
  });

  it('filters with trimmed case-insensitive queries without modifying the saved list', () => {
    seed();
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.setSearchQuery('  BRa  '));
    expect(usernames(result.current.entries)).toEqual(['Bravo']);
    expect(usernames(result.current.savedEntries)).toEqual(['Bravo', 'alpha', 'zephyr']);
    expect(result.current.total).toBe(3);
    act(() => result.current.setSearchQuery('missing'));
    expect(result.current.entries).toEqual([]);
    act(() => result.current.setSearchQuery(' '));
    expect(usernames(result.current.entries)).toEqual(['Bravo', 'alpha', 'zephyr']);
    expect(getLeaderboard()).toEqual([alpha, zephyr, bravo]);
  });

  it('adds and updates profiles case-insensitively and persists the new sorted list', () => {
    seed([alpha]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.add(bravo));
    expect(result.current.entries).toEqual([bravo, alpha]);
    const updated = entry('ALPHA', 150, 4);
    act(() => result.current.add(updated));
    expect(result.current.entries).toEqual([updated, bravo]);
    expect(result.current.total).toBe(2);
    expect(getLeaderboard()).toEqual([updated, bravo]);
  });

  it('removes saved profiles and prunes their selections, then clears storage and selection', () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.toggleSelection('alpha'));
    act(() => result.current.toggleSelection('Bravo'));
    expect(result.current.selectedUsers).toEqual(['alpha', 'Bravo']);
    act(() => result.current.remove('ALPHA'));
    expect(result.current.entries).toEqual([bravo]);
    expect(result.current.selectedUsers).toEqual(['Bravo']);
    expect(getLeaderboard()).toEqual([bravo]);
    act(() => result.current.clear());
    expect(result.current.entries).toEqual([]);
    expect(result.current.savedEntries).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.selectedUsers).toEqual([]);
    expect(localStorage.getItem(LEADERBOARD_KEY)).toBeNull();
    expect(result.current.statusMessage).toBe('Cleared all saved leaderboard profiles.');
  });

  it('updates after a storage event and ignores unrelated keys', () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.toggleSelection('alpha'));
    seed([zephyr]);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' })); });
    expect(result.current.entries).toEqual([bravo, alpha]);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: LEADERBOARD_KEY })); });
    expect(result.current.entries).toEqual([zephyr]);
    expect(result.current.selectedUsers).toEqual([]);
  });
});
