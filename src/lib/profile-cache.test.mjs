import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  getCachedProfile,
  getProfileCacheKey,
  setCachedProfile,
} from './profile-cache.ts';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalGitHubToken = process.env.GITHUB_TOKEN;

afterEach(() => {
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

    assert.equal(
      getProfileCacheKey('  DivyaDev  '),
      'gitcompare:profile:v1:anonymous:divyadev'
    );
  });

  it('uses a separate key scope when GitHub token is configured', () => {
    process.env.GITHUB_TOKEN = 'test-token';

    assert.equal(
      getProfileCacheKey('DivyaDev'),
      'gitcompare:profile:v1:authenticated:divyadev'
    );
  });

  it('returns null when Redis is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    assert.equal(await getCachedProfile('test-key'), null);
  });

  it('reads and parses a cached profile', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya', score: 100 };

    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://redis.example.com');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.Authorization, 'Bearer test-token');
      assert.deepEqual(JSON.parse(options.body), ['GET', 'test-key']);

      return Response.json({ result: JSON.stringify(profile) });
    };

    assert.deepEqual(await getCachedProfile('test-key'), profile);
  });

  it('returns null when cached JSON is invalid', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => Response.json({ result: 'invalid-json' });

    assert.equal(await getCachedProfile('test-key'), null);
  });

  it('stores profiles with a five-minute TTL', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya' };

    globalThis.fetch = async (url, options) => {
      assert.deepEqual(JSON.parse(options.body), [
        'SET',
        'test-key',
        JSON.stringify(profile),
        'EX',
        '300',
      ]);

      return Response.json({ result: 'OK' });
    };

    await assert.doesNotReject(setCachedProfile('test-key', profile));
  });

  it('does not throw when Redis is unavailable', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => {
      throw new Error('Redis unavailable');
    };

    assert.equal(await getCachedProfile('test-key'), null);
    await assert.doesNotReject(
      setCachedProfile('test-key', { username: 'divya' })
    );
  });
});
