// Run with `npm test` (node:test; Node strips the types from the .ts import).
// A full Vitest suite is tracked separately in #22.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  GITHUB_REQUEST_TIMEOUT_MS,
  fetchGitHubWithTimeout,
  getRateLimitError,
} from './github-request.ts';

const NOW = Date.parse('2026-12-19T00:00:00.000Z');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('getRateLimitError', () => {
  it('maps 429 with retry-after seconds to a reset time', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': '60' }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:01:00.000Z'
    );
  });

  it('maps 429 with x-ratelimit-reset to a reset time', () => {
    const reset = String(NOW / 1000 + 300);
    const error = getRateLimitError(
      429,
      new Headers({ 'x-ratelimit-reset': reset }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:05:00.000Z'
    );
  });

  it('prefers retry-after over x-ratelimit-reset', () => {
    const error = getRateLimitError(
      429,
      new Headers({
        'retry-after': '30',
        'x-ratelimit-reset': String(NOW / 1000 + 3600),
      }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:00:30.000Z'
    );
  });

  it('accepts an HTTP-date retry-after', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': 'Sat, 19 Dec 2026 00:02:00 GMT' }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:02:00.000Z'
    );
  });

  it('still reports a 429 with no timing headers', () => {
    const error = getRateLimitError(429, new Headers(), NOW);
    assert.equal(error?.message, 'Rate limited. Resets at unknown');
  });

  it('ignores malformed timing headers instead of printing Invalid Date', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': 'soon', 'x-ratelimit-reset': 'never' }),
      NOW
    );
    assert.equal(error?.message, 'Rate limited. Resets at unknown');
  });

  it('treats 403 with no quota remaining as a primary rate limit', () => {
    const error = getRateLimitError(
      403,
      new Headers({
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(NOW / 1000 + 120),
      }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:02:00.000Z'
    );
  });

  it('treats 403 with retry-after as a secondary rate limit', () => {
    const error = getRateLimitError(
      403,
      new Headers({ 'retry-after': '45', 'x-ratelimit-remaining': '59' }),
      NOW
    );
    assert.equal(
      error?.message,
      'Rate limited. Resets at 2026-12-19T00:00:45.000Z'
    );
  });

  it('leaves a plain 403 forbidden alone', () => {
    const error = getRateLimitError(
      403,
      new Headers({ 'x-ratelimit-remaining': '59' }),
      NOW
    );
    assert.equal(error, null);
  });

  it('does not throw on absurd timing headers', () => {
    // Both overflow Date; must come back as unknown, not a RangeError
    // from toISOString().
    const error = getRateLimitError(
      429,
      new Headers({
        'retry-after': '99999999999999999999',
        'x-ratelimit-reset': '99999999999999999999',
      }),
      NOW
    );
    assert.equal(error?.message, 'Rate limited. Resets at unknown');
  });

  it('rejects non-integer retry-after values', () => {
    for (const value of ['1e3', '0x10', '60.5', '-5']) {
      const error = getRateLimitError(
        429,
        new Headers({ 'retry-after': value }),
        NOW
      );
      assert.equal(error?.message, 'Rate limited. Resets at unknown', value);
    }
  });

  it('ignores other error statuses', () => {
    assert.equal(getRateLimitError(404, new Headers(), NOW), null);
    assert.equal(
      getRateLimitError(500, new Headers({ 'retry-after': '5' }), NOW),
      null
    );
  });
});

describe('fetchGitHubWithTimeout', () => {
  it('passes an abort signal and the caller options through', async () => {
    let seenInit;
    globalThis.fetch = async (url, init) => {
      seenInit = init;
      return new Response('{}', { status: 200 });
    };

    const res = await fetchGitHubWithTimeout('https://api.github.com/users/x', {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });

    assert.equal(res.status, 200);
    assert.ok(seenInit.signal instanceof AbortSignal);
    assert.equal(seenInit.headers.Accept, 'application/vnd.github.v3+json');
    assert.equal(GITHUB_REQUEST_TIMEOUT_MS, 10_000);
  });

  it('turns an upstream stall into a clear timeout error', async () => {
    globalThis.fetch = (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(init.signal.reason)
        );
      });

    // AbortSignal.timeout() uses an unref'd timer in Node, so keep the event
    // loop alive until the mock fetch rejects.
    const keepAlive = setTimeout(() => {}, 250);
    try {
      await assert.rejects(
        fetchGitHubWithTimeout('https://api.github.com/users/x', {}, 20),
        /GitHub API request timed out after 0\.02s/
      );
    } finally {
      clearTimeout(keepAlive);
    }
  });

  it('keeps a caller abort as an abort, not a timeout', async () => {
    globalThis.fetch = (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(init.signal.reason)
        );
      });

    const caller = new AbortController();
    const pending = fetchGitHubWithTimeout(
      'https://api.github.com/users/x',
      { signal: caller.signal },
      60_000
    );
    caller.abort();
    await assert.rejects(pending, (error) => {
      assert.equal(error.name, 'AbortError');
      assert.doesNotMatch(error.message, /timed out/);
      return true;
    });
  });

  it('rethrows non-timeout network errors unchanged', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };

    await assert.rejects(
      fetchGitHubWithTimeout('https://api.github.com/users/x'),
      /fetch failed/
    );
  });
});
