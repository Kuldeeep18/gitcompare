// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLeaderboard, LEADERBOARD_KEY } from '@/services/analytics-service';
import { makeProfile } from '@/test/factories';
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

  it('orders tied entries by username in both directions, whatever the saved order', () => {
    const ties = [entry('mike', 50, 1), entry('Charlie', 50, 2), entry('top', 90, 3), entry('alpha', 50, 4)];
    for (const saved of [ties, [...ties].reverse()]) {
      seed(saved);
      const { result, unmount } = renderHook(() => useLeaderboard());
      expect(usernames(result.current.savedEntries)).toEqual(['top', 'alpha', 'Charlie', 'mike']);
      act(() => result.current.toggleSortDirection());
      expect(usernames(result.current.savedEntries)).toEqual(['alpha', 'Charlie', 'mike', 'top']);
      unmount();
    }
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

describe('useLeaderboard refresh cancellation', () => {
  interface PendingRequest {
    username: string;
    signal: AbortSignal;
    respond: () => Promise<void>;
    fail: () => Promise<void>;
    rateLimit: () => Promise<void>;
  }

  const RATE_LIMIT_MESSAGE = 'Rate limited. Resets at 2026-12-19T00:05:00.000Z';
  let requests: PendingRequest[];

  // Responses are settled by hand and ignore the abort signal, so a late response always arrives.
  beforeEach(() => {
    requests = [];
    vi.stubGlobal('fetch', vi.fn((url: string, init: { signal: AbortSignal }) =>
      new Promise<Response>((resolve) => {
        const username = new URL(url, 'http://localhost').searchParams.get('username') ?? '';
        const settle = (response: Response) => act(async () => {
          resolve(response);
          await new Promise((done) => setTimeout(done, 0));
        });
        requests.push({
          username,
          signal: init.signal,
          respond: () => settle(Response.json(makeProfile({ user: { login: username } }))),
          fail: () => settle(Response.json({ error: 'Upstream failed' }, { status: 500 })),
          rateLimit: () => settle(Response.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 })),
        });
      }),
    ));
  });
  afterEach(() => vi.unstubAllGlobals());

  const requested = () => requests.map(({ username }) => username);

  it('does not bring back a profile removed while it is refreshing', async () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshEntry('Bravo'); });
    act(() => { void result.current.refreshEntry('alpha'); });
    expect(result.current.refreshingUsers).toEqual({ Bravo: true, alpha: true });

    act(() => result.current.remove('bRAVO'));
    expect(requests[0].signal.aborted).toBe(true);
    expect(requests[1].signal.aborted).toBe(false);
    expect(result.current.refreshingUsers).toEqual({ alpha: true });

    await requests[0].respond();
    expect(usernames(result.current.entries)).toEqual(['alpha']);
    expect(usernames(getLeaderboard())).toEqual(['alpha']);

    await requests[1].respond();
    expect(result.current.refreshingUsers).toEqual({});
    expect(result.current.statusMessage).toContain('Refreshed @alpha');
  });

  it('clears the refresh error of a removed profile whatever its case', async () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshEntry('Bravo'); });
    await requests[0].fail();
    expect(result.current.refreshErrors).toEqual({ Bravo: 'Upstream failed' });
    act(() => result.current.remove('bravo'));
    expect(result.current.refreshErrors).toEqual({});
  });

  it('keeps a new refresh marked as active when an aborted one for the same user settles', async () => {
    seed([bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshEntry('Bravo'); });
    act(() => result.current.remove('Bravo'));
    act(() => result.current.add(bravo));
    act(() => { void result.current.refreshEntry('Bravo'); });

    await requests[0].respond();
    expect(result.current.refreshingUsers).toEqual({ Bravo: true });
    await requests[1].respond();
    expect(result.current.refreshingUsers).toEqual({});
  });

  it('skips profiles removed during a refresh of the whole list', async () => {
    seed([alpha, bravo, zephyr]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    expect(requested()).toEqual(['alpha']);

    act(() => result.current.remove('BRAVO'));
    act(() => result.current.remove('Alpha'));
    await requests[0].respond();
    expect(requested()).toEqual(['alpha', 'zephyr']);

    await requests[1].respond();
    expect(usernames(getLeaderboard())).toEqual(['zephyr']);
    expect(result.current.refreshAllActive).toBe(false);
    expect(result.current.statusMessage).toBe('Refreshed all 1 saved profiles.');
  });

  it('stops every refresh when the list is cleared', async () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    act(() => { void result.current.refreshEntry('Bravo'); });
    act(() => result.current.clear());
    expect(requests.every(({ signal }) => signal.aborted)).toBe(true);
    expect(result.current.refreshAllActive).toBe(false);
    expect(result.current.refreshingUsers).toEqual({});

    await requests[0].respond();
    await requests[1].respond();
    expect(requested()).toEqual(['alpha', 'Bravo']);
    expect(result.current.entries).toEqual([]);
    expect(getLeaderboard()).toEqual([]);
    expect(result.current.statusMessage).toBe('Cleared all saved leaderboard profiles.');
  });

  it('does not let a cancelled run end a newer refresh of the whole list', async () => {
    seed([alpha]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    act(() => result.current.clear());
    act(() => result.current.add(zephyr));
    act(() => { void result.current.refreshAll(); });

    await requests[0].respond();
    expect(result.current.refreshAllActive).toBe(true);
    await requests[1].respond();
    expect(result.current.refreshAllActive).toBe(false);
    expect(usernames(getLeaderboard())).toEqual(['zephyr']);
  });

  it('stops a refresh of the whole list at the first rate-limit error', async () => {
    seed([alpha, bravo, zephyr, entry('delta', 1, 1)]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    await requests[0].respond();
    await requests[1].fail();
    await requests[2].rateLimit();

    expect(requested()).toEqual(['alpha', 'Bravo', 'zephyr']);
    expect(result.current.refreshAllActive).toBe(false);
    expect(result.current.refreshingUsers).toEqual({});
    expect(result.current.refreshErrors).toEqual({
      Bravo: 'Upstream failed',
      zephyr: RATE_LIMIT_MESSAGE,
    });
    expect(result.current.statusMessage).toBe(
      'Stopped by the GitHub rate limit after refreshing 1 of 4 profiles.',
    );

    // The list can be refreshed again once the limit is over.
    act(() => { void result.current.refreshAll(); });
    expect(result.current.refreshAllActive).toBe(true);
    expect(requests).toHaveLength(4);
  });

  it('cancels a refresh of the whole list at once and keeps what was refreshed', async () => {
    seed([alpha, bravo, zephyr]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    await requests[0].respond();
    expect(result.current.refreshingUsers).toEqual({ Bravo: true });

    act(() => result.current.cancelRefreshAll());
    const cancelled = 'Cancelled after refreshing 1 of 3 profiles.';
    expect(requests[1].signal.aborted).toBe(true);
    expect(result.current.refreshAllActive).toBe(false);
    expect(result.current.refreshingUsers).toEqual({});
    expect(result.current.statusMessage).toBe(cancelled);

    // A response that still arrives is ignored, and no further profile is requested.
    const saved = getLeaderboard();
    await requests[1].respond();
    expect(requested()).toEqual(['alpha', 'Bravo']);
    expect(getLeaderboard()).toEqual(saved);
    expect(result.current.refreshErrors).toEqual({});
    expect(result.current.statusMessage).toBe(cancelled);
  });

  it('cancels only the refresh of the whole list, not a separate one', async () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshEntry('Bravo'); });
    act(() => { void result.current.refreshAll(); });
    act(() => result.current.cancelRefreshAll());
    expect(requests.map(({ signal }) => signal.aborted)).toEqual([false, true]);
    expect(result.current.refreshingUsers).toEqual({ Bravo: true });

    await requests[0].respond();
    expect(result.current.refreshingUsers).toEqual({});
    expect(result.current.statusMessage).toContain('Refreshed @Bravo');
  });

  it('does not let a cancelled run disturb the next one', async () => {
    seed([alpha, bravo]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    act(() => result.current.cancelRefreshAll());
    act(() => { void result.current.refreshAll(); });

    await requests[0].rateLimit();
    expect(result.current.refreshAllActive).toBe(true);
    expect(result.current.refreshingUsers).toEqual({ alpha: true });
    await requests[1].respond();
    await requests[2].respond();
    expect(requested()).toEqual(['alpha', 'alpha', 'Bravo']);
    expect(result.current.statusMessage).toBe('Refreshed all 2 saved profiles.');
  });

  it('ignores a cancel when no refresh of the whole list is running', async () => {
    seed([alpha]);
    const { result } = renderHook(() => useLeaderboard());
    act(() => result.current.cancelRefreshAll());
    expect(result.current.statusMessage).toBe('');

    act(() => { void result.current.refreshAll(); });
    await requests[0].respond();
    act(() => result.current.cancelRefreshAll());
    expect(result.current.statusMessage).toBe('Refreshed all 1 saved profiles.');
  });

  it('stops when the page is left during a refresh of the whole list', async () => {
    seed([alpha, bravo]);
    const { result, unmount } = renderHook(() => useLeaderboard());
    act(() => { void result.current.refreshAll(); });
    unmount();
    expect(requests[0].signal.aborted).toBe(true);
    expect(() => result.current.cancelRefreshAll()).not.toThrow();

    await requests[0].respond();
    expect(requested()).toEqual(['alpha']);
    expect(getLeaderboard()).toEqual([alpha, bravo]);
  });
});
