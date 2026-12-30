import { describe, expect, it } from 'vitest';
import { githubCacheHeaders } from './github-cache-headers';

describe('githubCacheHeaders', () => {
  it('caches only successful 200 responses', () => {
    expect(githubCacheHeaders(200)).toEqual({
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
    });
  });

  it.each([201, 204, 302, 400, 404, 429, 500, 502, 504])('does not cache status %i', (status) => {
    expect(githubCacheHeaders(status)).toEqual({ 'Cache-Control': 'no-store' });
  });
});
