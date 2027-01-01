import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CACHE_VERSION,
  getCachedProfile,
  getProfileCacheKey,
  setCachedProfile,
} from './profile-cache';
import { makeProfile, makeRepo } from '@/test/factories';
import { getProfileRepoScan } from '@/utils/repository-highlights';
import type { UserProfile } from '@/types/comparison';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalGitHubToken = process.env.GITHUB_TOKEN;

afterEach(() => {
    vi.restoreAllMocks();
  globalThis.fetch = originalFetch;

  if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL = originalUrl;

  if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;

  if (originalGitHubToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = originalGitHubToken;
});

describe('profile cache', () => {
  it('creates normalized, versioned cache keys', () => {
    delete process.env.GITHUB_TOKEN;

    expect(CACHE_VERSION).toBe('v3');
    expect(getProfileCacheKey('  DivyaDev  ')).toBe(
      'gitcompare:profile:v3:anonymous:divyadev'
    );
  });

  it('uses a separate key scope when GitHub token is configured', () => {
    process.env.GITHUB_TOKEN = 'test-token';

    expect(getProfileCacheKey('DivyaDev')).toBe(
      'gitcompare:profile:v3:authenticated:divyadev'
    );
  });

  it('returns null when Redis is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('reads and parses a cached profile', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya', score: 100 };

    globalThis.fetch = async (url, options) => {
      expect(url).toBe('https://redis.example.com');
      expect(options?.method).toBe('POST');
      expect(options?.headers).toEqual({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      });
      expect(JSON.parse(String(options?.body))).toEqual(['GET', 'test-key']);

      return Response.json({ result: JSON.stringify(profile) });
    };

    expect(await getCachedProfile('test-key')).toEqual(profile);
  });

  it('returns null when cached JSON is invalid', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => Response.json({ result: 'invalid-json' });

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('stores profiles with a five-minute TTL', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya' };

    globalThis.fetch = async (_url, options) => {
      expect(JSON.parse(String(options?.body))).toEqual([
        'SET',
        'test-key',
        JSON.stringify(profile),
        'EX',
        '300',
      ]);

      return Response.json({ result: 'OK' });
    };

    await expect(setCachedProfile('test-key', profile)).resolves.toBeUndefined();
  });

  it('does not throw when Redis is unavailable', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => {
      throw new Error('Redis unavailable');
    };

    expect(await getCachedProfile('test-key')).toBeNull();
    await expect(
      setCachedProfile('test-key', { username: 'divya' })
    ).resolves.toBeUndefined();
  });

  it('returns null when Redis responds with a JSON null body', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    globalThis.fetch = async () => Response.json(null);

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('passes an abort signal and falls back to null on timeout', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    globalThis.fetch = async (_url, options) => {
      expect(options?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException('The operation timed out.', 'TimeoutError');
    };

    expect(await getCachedProfile('test-key')).toBeNull();
    await expect(
      setCachedProfile('test-key', { username: 'divya' })
    ).resolves.toBeUndefined();
  });

  it('serializes and deserializes stripped profiles while preserving scan metadata', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = makeProfile({
      user: { login: 'stripped', public_repos: 120 },
      repos: [],
      stats: {
        totalStars: 400,
        reposScanned: 100,
        reposTruncated: true,
        longestStreak: 14,
      },
      languages: [{ name: 'TypeScript', bytes: 5, count: 5, percentage: 100, color: '#3178c6' }],
    });

    let stored: string | undefined;
    globalThis.fetch = async (_url, options) => {
      const command = JSON.parse(String(options?.body)) as string[];
      if (command[0] === 'SET') {
        stored = command[2];
        return Response.json({ result: 'OK' });
      }
      return Response.json({ result: stored ?? null });
    };

    const key = getProfileCacheKey('stripped');
    await setCachedProfile(key, profile);
    const loaded = await getCachedProfile<UserProfile>(key);

    expect(loaded).toEqual(profile);
    expect(loaded?.repos).toEqual([]);
    expect(getProfileRepoScan(loaded!)).toEqual({
      reposScanned: 100,
      reposTruncated: true,
    });
  });

  it('safely deserializes legacy cached profiles missing longestStreak or repo scan metadata', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const legacyProfile = makeProfile({
      user: { login: 'legacy', public_repos: 4 },
      repos: [makeRepo({ name: 'old-repo-1' }), makeRepo({ name: 'old-repo-2' })],
      stats: { totalStars: 12, contributionStreak: 2 },
    });
    delete (legacyProfile.stats as { longestStreak?: number }).longestStreak;
    delete (legacyProfile.stats as { reposScanned?: number }).reposScanned;
    delete (legacyProfile.stats as { reposTruncated?: boolean }).reposTruncated;

    globalThis.fetch = async () => Response.json({ result: JSON.stringify(legacyProfile) });

    const loaded = await getCachedProfile<UserProfile>('gitcompare:profile:v2:anonymous:legacy');
    expect(loaded).not.toBeNull();
    expect(loaded?.stats.longestStreak).toBeUndefined();
    expect(getProfileRepoScan(loaded!)).toEqual({
      reposScanned: 2,
      reposTruncated: true,
    });
  });
});
