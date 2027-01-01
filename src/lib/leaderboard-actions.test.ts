import { describe, expect, it, vi } from 'vitest';
import { makeProfile } from '@/test/factories';
import { validateGitHubUsername } from './comparison-usernames';
import {
  buildAnalyticsPath,
  buildComparePath,
  buildLeaderboardQuery,
  computeLeaderboardRanks,
  fetchRefreshedLeaderboardEntry,
  paginateLeaderboardEntries,
  parseLeaderboardQuery,
  pruneCompareSelection,
  toggleCompareSelection,
} from './leaderboard-actions';

describe('leaderboard compare selection helpers', () => {
  it('caps selection at 2 users and toggles case-insensitively', () => {
    let sel = toggleCompareSelection([], 'Alice');
    expect(sel).toEqual(['Alice']);

    sel = toggleCompareSelection(sel, 'Bob');
    expect(sel).toEqual(['Alice', 'Bob']);

    // Selecting a 3rd user is ignored.
    expect(toggleCompareSelection(sel, 'Charlie')).toEqual(['Alice', 'Bob']);

    // Deselecting works case-insensitively.
    sel = toggleCompareSelection(sel, 'alice');
    expect(sel).toEqual(['Bob']);
  });

  it('prunes deleted usernames and builds compare URL when 2 are selected', () => {
    expect(pruneCompareSelection(['Alice', 'Bob'], ['bob', 'charlie'])).toEqual(['Bob']);
    expect(buildComparePath(['Alice'])).toBeNull();
    expect(buildComparePath(['Alice', 'Bob'])).toBe('/compare?user1=Alice&user2=Bob');
  });

  it('builds an encoded /analytics URL', () => {
    expect(buildAnalyticsPath('octo-cat')).toBe('/analytics?username=octo-cat');
    expect(buildAnalyticsPath('a&b c')).toBe('/analytics?username=a%26b%20c');
  });
});

describe('fetchRefreshedLeaderboardEntry', () => {
  it('recomputes a leaderboard entry from fresh /api/github/user payload', async () => {
    const profile = makeProfile({
      user: { login: 'octocat', followers: 50 },
      stats: { totalStars: 420 },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(profile), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const entry = await fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/github/user?username=octocat',
      expect.objectContaining({ signal: undefined }),
    );
    expect(entry.username).toBe('octocat');
    expect(entry.stars).toBe(420);
    expect(entry.followers).toBe(50);
    expect(typeof entry.addedAt).toBe('string');
  });

  it('throws server error message on rate limit or failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'GitHub API rate limit exceeded' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const refresh = fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock });
    await expect(refresh).rejects.toThrow('GitHub API rate limit exceeded');
    await expect(refresh).rejects.toMatchObject({ status: 429 });
  });

  it('rejects malformed profile payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ bad: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock }),
    ).rejects.toThrow(/Invalid profile payload/);
  });

  it('throws server error message on 404 not found', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'GitHub user not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      fetchRefreshedLeaderboardEntry('no-such-user-123', { fetchImpl: fetchMock }),
    ).rejects.toThrow('GitHub user not found');
  });

  it('forwards AbortSignal and rejects when aborted', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    const promise = fetchRefreshedLeaderboardEntry('octocat', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      signal: controller.signal,
    });
    controller.abort();
    await expect(promise).rejects.toThrow(/aborted/i);
  });
});

describe('validateGitHubUsername', () => {
  it('accepts valid GitHub usernames and trims whitespace', () => {
    expect(validateGitHubUsername('  octo-cat  ')).toEqual({ username: 'octo-cat' });
    expect(validateGitHubUsername('a')).toEqual({ username: 'a' });
    expect(validateGitHubUsername('user123')).toEqual({ username: 'user123' });
  });

  it('rejects empty and malformed usernames', () => {
    expect('error' in validateGitHubUsername('')).toBe(true);
    expect('error' in validateGitHubUsername('   ')).toBe(true);
    expect('error' in validateGitHubUsername('-octocat')).toBe(true);
    expect('error' in validateGitHubUsername('octocat-')).toBe(true);
    expect('error' in validateGitHubUsername('octo--cat')).toBe(true);
    expect('error' in validateGitHubUsername('octo cat')).toBe(true);
    expect('error' in validateGitHubUsername('a'.repeat(40))).toBe(true);
  });
});

describe('leaderboard query helpers', () => {
  it('returns defaults when query params are missing or invalid', () => {
    expect(parseLeaderboardQuery('')).toEqual({
      q: '',
      sort: 'score',
      dir: 'desc',
      page: 1,
      pageSize: 10,
    });

    expect(
      parseLeaderboardQuery('q=%20%20&sort=invalid&dir=sideways&page=-2&pageSize=99'),
    ).toEqual({
      q: '',
      sort: 'score',
      dir: 'desc',
      page: 1,
      pageSize: 10,
    });
  });

  it('parses valid query params from string and URLSearchParams', () => {
    const params = new URLSearchParams('q=octo&sort=stars&dir=asc&page=3&pageSize=25');
    expect(parseLeaderboardQuery(params)).toEqual({
      q: 'octo',
      sort: 'stars',
      dir: 'asc',
      page: 3,
      pageSize: 25,
    });
  });

  it('serializes non-default params, omits defaults, and preserves unrelated params', () => {
    expect(buildLeaderboardQuery({})).toBe('');
    expect(
      buildLeaderboardQuery(
        { q: 'alice', sort: 'followers', dir: 'asc', page: 2, pageSize: 50 },
        'utm_source=dev&page=99',
      ),
    ).toBe('utm_source=dev&q=alice&sort=followers&dir=asc&page=2&pageSize=50');

    // Removing search query keeps unrelated params.
    expect(
      buildLeaderboardQuery(
        { q: '', sort: 'score', dir: 'desc', page: 1, pageSize: 10 },
        'utm_source=dev&q=alice&sort=stars',
      ),
    ).toBe('utm_source=dev');
  });

  it('round-trips through build and parse consistently', () => {
    const original = {
      q: 'torvalds',
      sort: 'contributions' as const,
      dir: 'asc' as const,
      page: 2,
      pageSize: 25 as const,
    };
    const qs = buildLeaderboardQuery(original);
    expect(parseLeaderboardQuery(qs)).toEqual(original);
  });
});

describe('paginateLeaderboardEntries', () => {
  const sample = Array.from({ length: 23 }, (_, i) => ({
    username: `user-${i + 1}`,
    score: 100 - i,
  }));

  it('handles empty datasets gracefully', () => {
    expect(paginateLeaderboardEntries([], 1, 10)).toEqual({
      items: [],
      page: 1,
      pageSize: 10,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
      hasPrevious: false,
      hasNext: false,
    });
  });

  it('handles fewer entries than page size', () => {
    const small = sample.slice(0, 4);
    const result = paginateLeaderboardEntries(small, 1, 10);
    expect(result.items).toHaveLength(4);
    expect(result.page).toBe(1);
    expect(result.totalPages).toBe(1);
    expect(result.startIndex).toBe(1);
    expect(result.endIndex).toBe(4);
    expect(result.hasPrevious).toBe(false);
    expect(result.hasNext).toBe(false);
  });

  it('paginates across multiple pages and handles the last page', () => {
    const page1 = paginateLeaderboardEntries(sample, 1, 10);
    expect(page1.items.map((e) => e.username)).toEqual(sample.slice(0, 10).map((e) => e.username));
    expect(page1.startIndex).toBe(1);
    expect(page1.endIndex).toBe(10);
    expect(page1.totalPages).toBe(3);
    expect(page1.hasPrevious).toBe(false);
    expect(page1.hasNext).toBe(true);

    const page3 = paginateLeaderboardEntries(sample, 3, 10);
    expect(page3.items.map((e) => e.username)).toEqual(sample.slice(20, 23).map((e) => e.username));
    expect(page3.startIndex).toBe(21);
    expect(page3.endIndex).toBe(23);
    expect(page3.hasPrevious).toBe(true);
    expect(page3.hasNext).toBe(false);
  });

  it('clamps invalid or out-of-range page numbers without mutating input', () => {
    const copy = [...sample];
    expect(paginateLeaderboardEntries(sample, 0, 10).page).toBe(1);
    expect(paginateLeaderboardEntries(sample, -5, 10).page).toBe(1);
    expect(paginateLeaderboardEntries(sample, Number.NaN, 10).page).toBe(1);
    expect(paginateLeaderboardEntries(sample, 99, 10).page).toBe(3);
    expect(sample).toEqual(copy);
  });

  it('works cleanly with search filtering and sorting combined', () => {
    const filteredAndSorted = sample
      .filter((e) => e.username.includes('1'))
      .sort((a, b) => a.score - b.score);
    const result = paginateLeaderboardEntries(filteredAndSorted, 1, 10);
    expect(result.totalItems).toBe(filteredAndSorted.length);
    expect(result.items[0].score).toBeLessThanOrEqual(result.items[result.items.length - 1].score);
  });
});

describe('computeLeaderboardRanks (#123)', () => {
  const sample = [
    { username: 'Alice', avatarUrl: '', score: 90, stars: 100, followers: 50, repos: 10, contributions: 300, addedAt: '2026-01-01T00:00:00Z' },
    { username: 'Bob', avatarUrl: '', score: 70, stars: 400, followers: 20, repos: 45, contributions: 100, addedAt: '2026-01-02T00:00:00Z' },
    { username: 'Charlie', avatarUrl: '', score: 70, stars: 250, followers: 80, repos: 25, contributions: 500, addedAt: '2026-01-03T00:00:00Z' },
    { username: 'Dana', avatarUrl: '', score: 40, stars: 10, followers: 5, repos: 5, contributions: 20, addedAt: '2026-01-04T00:00:00Z' },
  ];

  it('ranks entries descending for score with competition ranking for ties', () => {
    const ranks = computeLeaderboardRanks(sample, 'score');
    expect(ranks.get('alice')).toBe(1);
    expect(ranks.get('bob')).toBe(2);
    expect(ranks.get('charlie')).toBe(2);
    expect(ranks.get('dana')).toBe(4);
  });

  it('ranks entries accurately by repos and stars independently of list order', () => {
    const reversed = [...sample].reverse();
    const repoRanks = computeLeaderboardRanks(reversed, 'repos');
    expect(repoRanks.get('bob')).toBe(1);
    expect(repoRanks.get('charlie')).toBe(2);
    expect(repoRanks.get('alice')).toBe(3);
    expect(repoRanks.get('dana')).toBe(4);

    const starRanks = computeLeaderboardRanks(reversed, 'stars');
    expect(starRanks.get('bob')).toBe(1);
    expect(starRanks.get('charlie')).toBe(2);
    expect(starRanks.get('alice')).toBe(3);
    expect(starRanks.get('dana')).toBe(4);
  });

  it('returns an empty map when no entries exist', () => {
    expect(computeLeaderboardRanks([], 'score').size).toBe(0);
  });
});
