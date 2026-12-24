import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compareUsers, fetchUserProfile } from './comparison-service';
import { makeContributions, makeRepo, makeUser } from '@/test/factories';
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
      avatarUrl: 'https://github.com/octo.png',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      repositories: { totalCount: 1, nodes: [] },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: 42,
          weeks: [{ contributionDays: [{ contributionCount: 2, date: '2026-12-23', weekday: 3, color: '#000' }] }],
        },
      }),
    });

    const profile = await promise;
    expect(profile.contributions?.contributionCalendar.totalContributions).toBe(42);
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
      avatarUrl: 'https://github.com/u.png',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      repositories: { totalCount: 1, nodes: [] },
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
});
