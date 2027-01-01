import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compareUsers, fetchUserProfile } from './comparison-service';
import { makeContributions, makeProfile, makeRepo, makeUser } from '@/test/factories';
import * as githubApi from '@/lib/github-api';
import * as githubGraphql from '@/lib/github-graphql';
import * as profileCache from '@/lib/profile-cache';

describe('fetchUserProfile & compareUsers', () => {
  const originalToken = process.env.GITHUB_TOKEN;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = originalToken;
    }

  });

  it('caches GitHub Organization profiles without treating GraphQL NOT_FOUND as a transient failure', async () => {
  process.env.GITHUB_TOKEN = 'test-token';

  vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);

  const setCacheSpy = vi
    .spyOn(profileCache, 'setCachedProfile')
    .mockResolvedValue();

  vi.spyOn(githubApi, 'getUser').mockResolvedValue(
    makeUser({
      login: 'vercel',
      type: 'Organization',
    })
  );

  vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue([
    makeRepo(),
  ]);

  vi.spyOn(githubGraphql, 'getUserContributions').mockRejectedValue(
    new Error('Not found: GitHub user "vercel"')
  );

  const profile = await fetchUserProfile('vercel');

  expect(profile.user.type).toBe('Organization');
  expect(profile.contributions).toBeNull();
  expect(profile.contributionsAvailable).toBe(false);
  expect(profile.contributionUnavailableReason).toBe('organization');

  expect(setCacheSpy).toHaveBeenCalledTimes(1);

  const cachedProfile = setCacheSpy.mock.calls[0][1] as typeof profile;

  expect(cachedProfile.contributionUnavailableReason).toBe('organization');
});

  it('starts GraphQL contributions in parallel with REST calls when GITHUB_TOKEN is configured', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    const setCacheSpy = vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();

    let resolveUser!: (v: ReturnType<typeof makeUser>) => void;
    let resolveRepos!: (v: ReturnType<typeof makeRepo>[]) => void;
    let resolveGraphql!: (v: Awaited<ReturnType<typeof githubGraphql.getUserContributions>>) => void;

    vi.spyOn(githubApi, 'getUser').mockReturnValue(new Promise((r) => { resolveUser = r; }));
    vi.spyOn(githubApi, 'getUserRepos').mockReturnValue(new Promise((r) => { resolveRepos = r; }));
    const graphqlSpy = vi.spyOn(githubGraphql, 'getUserContributions').mockReturnValue(
      new Promise((r) => { resolveGraphql = r; })
    );

    const promise = fetchUserProfile('octo-parallel');
    // Allow microtask queue to reach Promise.all before resolving getUser/getUserRepos
    await Promise.resolve();
    expect(graphqlSpy).toHaveBeenCalledTimes(1);

    resolveUser(makeUser({ login: 'octo-parallel' }));
    resolveRepos([makeRepo({ stargazers_count: 10 })]);
    resolveGraphql({
      login: 'octo-parallel',
      name: 'Octo',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1?v=4',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      repositoriesContributedTo: { totalCount: 3 },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: 42,
          weeks: [{ contributionDays: [{ contributionCount: 2, date: '2026-12-23', weekday: 3, color: '#000' }] }],
        },
      }),
    });

    const profile = await promise;
    expect(profile.contributions?.contributionCalendar.totalContributions).toBe(42);
    expect(profile.stats.reposContributedTo).toBe(3);
    expect(setCacheSpy).toHaveBeenCalledTimes(1);
  });

  it('skips caching on transient GraphQL errors when GITHUB_TOKEN is configured, but caches when token is missing', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    const setCacheSpy = vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();
    vi.spyOn(githubApi, 'getUser').mockResolvedValue(makeUser({ login: 'transient-user' }));
    vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue([makeRepo()]);
    vi.spyOn(githubGraphql, 'getUserContributions').mockRejectedValue(new Error('502 Bad Gateway'));

    const degraded = await fetchUserProfile('transient-user');
    expect(degraded.contributions).toBeNull();
    expect(degraded.stats.contributionStreak).toBe(0);
    expect(setCacheSpy).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('502 Bad Gateway'));

    delete process.env.GITHUB_TOKEN;
    const graphqlSpy = vi.spyOn(githubGraphql, 'getUserContributions');
    graphqlSpy.mockClear();
    await fetchUserProfile('no-token-user');
    expect(graphqlSpy).not.toHaveBeenCalled();
    expect(setCacheSpy).toHaveBeenCalledTimes(1);
  });

  it('coalesces simultaneous uncached requests for the same normalized username and cleans up in finally', async () => {
    delete process.env.GITHUB_TOKEN;
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();

    let resolveUser!: (v: ReturnType<typeof makeUser>) => void;
    const getUserSpy = vi
      .spyOn(githubApi, 'getUser')
      .mockImplementation(() => new Promise((r) => { resolveUser = r; }));
    vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue([makeRepo()]);

    const p1 = fetchUserProfile('CoalesceUser');
    const p2 = fetchUserProfile('coalesceuser');
    await Promise.resolve();
    expect(getUserSpy).toHaveBeenCalledTimes(1);

    resolveUser(makeUser({ login: 'CoalesceUser' }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);

    // Subsequent call after completion initiates a fresh lookup (in-flight map cleaned up)
    getUserSpy.mockResolvedValue(makeUser({ login: 'CoalesceUser' }));
    await fetchUserProfile('coalesceuser');
    expect(getUserSpy).toHaveBeenCalledTimes(2);
  });

  it('uses canonical user.login casing and formatted numbers in compareUsers', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();
    vi.spyOn(githubApi, 'getUser').mockImplementation(async (u) =>
      u.toLowerCase() === 'alice'
        ? makeUser({ login: 'AliceCanonical', followers: 200, public_repos: 10 })
        : makeUser({ login: 'BobCanonical', followers: 50, public_repos: 5 })
    );
    vi.spyOn(githubApi, 'getUserRepos').mockImplementation(async (u) =>
      u.toLowerCase() === 'alice'
        ? [makeRepo({ stargazers_count: 1600, forks_count: 20 })]
        : [makeRepo({ stargazers_count: 100, forks_count: 5 })]
    );
    vi.spyOn(githubGraphql, 'getUserContributions').mockImplementation(async (u) => ({
      login: u,
      name: u,
      avatarUrl: 'https://avatars.githubusercontent.com/u/2?v=4',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      repositoriesContributedTo: { totalCount: 3 },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: u.toLowerCase() === 'alice' ? 2500 : 300,
          weeks: [],
        },
      }),
    }));

    const result = await compareUsers('alice', 'bob');
    const starWinner = result.winner.find((w) => w.category === 'Total Stars');
    expect(starWinner?.winner).toBe('AliceCanonical');

    const starInsight = result.insights.find((i) => i.title === 'Star Power');
    expect(starInsight?.description).toContain('AliceCanonical');
    expect(starInsight?.description).toContain('1.5K');

    const activeInsight = result.insights.find((i) => i.title === 'Most Active Developer');
    expect(activeInsight?.description).toContain('2.5K');
  });

  it('rebuilds longestStreak from a cached pre-change profile instead of comparing NaN', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    const staleCalendar = makeContributions({
      contributionCalendar: {
        totalContributions: 9,
        weeks: [{
          contributionDays: [
            { contributionCount: 1, date: '2026-12-01', weekday: 2, color: '#000' },
            { contributionCount: 1, date: '2026-12-02', weekday: 3, color: '#000' },
            { contributionCount: 1, date: '2026-12-03', weekday: 4, color: '#000' },
            { contributionCount: 1, date: '2026-12-04', weekday: 5, color: '#000' },
            { contributionCount: 1, date: '2026-12-05', weekday: 6, color: '#000' },
            { contributionCount: 0, date: '2026-12-06', weekday: 0, color: '#fff' },
            { contributionCount: 1, date: '2026-12-07', weekday: 1, color: '#000' },
          ],
        }],
      },
    });
    const staleProfile = makeProfile({
      user: { login: 'StaleCache' },
      stats: { contributionStreak: 1 },
    });
    delete (staleProfile.stats as { longestStreak?: number }).longestStreak;
    staleProfile.contributions = staleCalendar;

    const freshProfile = makeProfile({
      user: { login: 'FreshCache' },
      stats: { contributionStreak: 2, longestStreak: 6 },
    });

    // A valid cached streak comparison requires contribution data on both profiles.
    freshProfile.contributions = makeContributions();

    vi.spyOn(profileCache, 'getCachedProfile').mockImplementation(async (key: string) => {
      if (key.includes('stalecache')) return staleProfile;
      if (key.includes('freshcache')) return freshProfile;
      return null;
    });

    const result = await compareUsers('StaleCache', 'FreshCache');
    const maxStreak = result.winner.find((entry) => entry.category === 'Max Streak');
    expect(result.userA.stats.longestStreak).toBe(5);
    expect(result.userB.stats.longestStreak).toBe(6);
    expect(maxStreak?.winner).toBe('FreshCache');

    const consistency = result.insights.find((insight) => insight.title === 'Consistency King');
    expect(consistency?.description).toContain('6-day longest streak');
    expect(consistency?.description).not.toContain('NaN');

    // A legacy cache with no GraphQL data must not produce a streak winner.
    freshProfile.contributions = null;
    const degraded = await compareUsers('StaleCache', 'FreshCache');
    expect(degraded.userB.contributionsAvailable).toBe(false);
    expect(degraded.winner.find(entry => entry.category === 'Max Streak')).toBeUndefined();
    expect(degraded.insights.find(insight => insight.title === 'Consistency King')).toBeUndefined();
    expect(degraded.winner.find(entry => entry.category === 'Followers')).toBeDefined();
  });

  it('computes stats and languages from fetched repos, then strips raw repos from returned and cached profiles', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    const setCacheSpy = vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();

    const fetchedRepos = [
      makeRepo({
        name: 'alpha',
        stargazers_count: 120,
        forks_count: 30,
        watchers_count: 12,
        language: 'TypeScript',
        fork: false,
      }),
      makeRepo({
        name: 'beta',
        stargazers_count: 80,
        forks_count: 10,
        watchers_count: 8,
        language: 'Python',
        fork: false,
      }),
      makeRepo({
        name: 'gamma-fork',
        stargazers_count: 5,
        forks_count: 2,
        watchers_count: 1,
        language: 'Go',
        fork: true,
      }),
    ];

    vi.spyOn(githubApi, 'getUser').mockResolvedValue(
      makeUser({ login: 'StrippedUser', public_repos: 10 })
    );
    vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue(fetchedRepos);
    vi.spyOn(githubGraphql, 'getUserContributions').mockResolvedValue({
      login: 'StrippedUser',
      name: 'Stripped User',
      avatarUrl: 'https://avatars.githubusercontent.com/u/3?v=4',
      bio: null,
      followers: { totalCount: 42 },
      following: { totalCount: 7 },
      repositoriesContributedTo: { totalCount: 3 },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: 150,
          weeks: [
            {
              contributionDays: [
                { contributionCount: 3, date: '2026-12-30', weekday: 3, color: '#000' },
                { contributionCount: 1, date: '2026-12-31', weekday: 4, color: '#000' },
              ],
            },
          ],
        },
      }),
    });

    const profile = await fetchUserProfile('StrippedUser');

    // Stats and languages were computed from the full fetched repo list before stripping.
    expect(profile.stats.totalStars).toBe(205);
    expect(profile.stats.totalForks).toBe(42);
    expect(profile.stats.totalWatchers).toBe(21);
    expect(profile.stats.mostStarredRepo).toEqual({ name: 'alpha', stars: 120 });
    expect(profile.stats.mostForkedRepo).toEqual({ name: 'alpha', forks: 30 });
    expect(profile.stats.reposScanned).toBe(3);
    expect(profile.stats.reposTruncated).toBe(true);
    expect(profile.languages.map((l) => l.name)).toEqual(['TypeScript', 'Python']);

    // Returned profile has an empty repos array.
    expect(profile.repos).toEqual([]);

    // Cached profile written to Redis also has an empty repos array and preserves metadata.
    expect(setCacheSpy).toHaveBeenCalledTimes(1);
    const [, cachedPayload] = setCacheSpy.mock.calls[0];
    const cached = cachedPayload as typeof profile;
    expect(cached.repos).toEqual([]);
    expect(cached.stats.totalStars).toBe(205);
    expect(cached.stats.reposScanned).toBe(3);
    expect(cached.stats.reposTruncated).toBe(true);
    expect(cached.languages).toEqual(profile.languages);
    expect(JSON.stringify(cached)).not.toContain('gamma-fork');
  });

  it('derives legacy scan metadata and longestStreak before stripping raw repos on warm cache hits', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    const legacyCached = makeProfile({
      user: { login: 'LegacyCache', public_repos: 5 },
      repos: [
        makeRepo({ name: 'legacy-repo-1' }),
        makeRepo({ name: 'legacy-repo-2' }),
      ],
      stats: {
        totalStars: 55,
        contributionStreak: 1,
      },
    });
    legacyCached.contributions = makeContributions({
      contributionCalendar: {
        totalContributions: 3,
        weeks: [
          {
            contributionDays: [
              { contributionCount: 1, date: '2026-12-01', weekday: 2, color: '#000' },
              { contributionCount: 1, date: '2026-12-02', weekday: 3, color: '#000' },
              { contributionCount: 1, date: '2026-12-03', weekday: 4, color: '#000' },
            ],
          },
        ],
      },
    });
    delete (legacyCached.stats as { longestStreak?: number }).longestStreak;
    delete (legacyCached.stats as { reposScanned?: number }).reposScanned;
    delete (legacyCached.stats as { reposTruncated?: boolean }).reposTruncated;

    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(legacyCached);
    const getUserSpy = vi.spyOn(githubApi, 'getUser');

    const profile = await fetchUserProfile('LegacyCache');

    expect(getUserSpy).not.toHaveBeenCalled();
    expect(profile.stats.longestStreak).toBe(3);
    expect(profile.stats.reposScanned).toBe(2);
    expect(profile.stats.reposTruncated).toBe(true);
    expect(profile.stats.totalStars).toBe(55);
    expect(profile.repos).toEqual([]);
  });

  it('does not expose raw repositories in compareUsers API-facing payloads', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();
    vi.spyOn(githubApi, 'getUser').mockImplementation(async (u) =>
      makeUser({ login: u, public_repos: 1 })
    );
    vi.spyOn(githubApi, 'getUserRepos').mockImplementation(async (u) => [
      makeRepo({ name: `${u}-secret-raw-repo`, stargazers_count: 10 }),
    ]);
    vi.spyOn(githubGraphql, 'getUserContributions').mockResolvedValue({
      login: 'user',
      name: 'User',
      avatarUrl: 'https://avatars.githubusercontent.com/u/4?v=4',
      bio: null,
      followers: { totalCount: 1 },
      following: { totalCount: 1 },
      repositoriesContributedTo: { totalCount: 3 },
      contributionsCollection: makeContributions(),
    });

    const result = await compareUsers('Alice', 'Bob');
    expect(result.userA.repos).toEqual([]);
    expect(result.userB.repos).toEqual([]);
    expect(result.userA.stats.mostStarredRepo?.name).toBe('Alice-secret-raw-repo');
    expect(result.userB.stats.mostStarredRepo?.name).toBe('Bob-secret-raw-repo');
  });
});
