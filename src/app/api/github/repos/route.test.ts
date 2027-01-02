import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

const repoPayload = {
  id: 1,
  name: 'react',
  full_name: 'facebook/react',
  stargazers_count: 100,
  forks_count: 10,
  watchers_count: 5,
  subscribers_count: 7,
  open_issues_count: 3,
  license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' },
  topics: ['react', 'ui'],
  archived: false,
  fork: false,
  default_branch: 'main',
};

/** Route GitHub calls by URL suffix. */
function stubGitHub(handlers: {
  details?: () => Response;
  release?: () => Response;
  languages?: () => Response;
  contributors?: (url: string) => Response;
}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/releases/latest')) return (handlers.release ?? (() => json({ tag_name: 'v19.0.0', published_at: '2025-12-01T00:00:00Z' })))();
    if (url.endsWith('/languages')) return (handlers.languages ?? (() => json({ JavaScript: 100 })))();
    if (url.includes('/contributors')) return (handlers.contributors ?? (() => json([{ login: 'a' }])))(url);
    return (handlers.details ?? (() => json(repoPayload)))();
  });
  globalThis.fetch = fn as unknown as typeof fetch;
  return fn;
}

function request(repo?: string) {
  const url = repo === undefined
    ? 'http://localhost/api/github/repos'
    : `http://localhost/api/github/repos?repo=${encodeURIComponent(repo)}`;
  return new NextRequest(url);
}

describe('GET /api/github/repos health signals', () => {
  it('returns license, topics, status, default branch and latest release', async () => {
    stubGitHub({});
    const res = await GET(request('facebook/react'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    const body = await res.json();
    expect(body.full_name).toBe('facebook/react');
    expect(body.subscribers_count).toBe(7);
    expect(body.languageBreakdown).toEqual({ JavaScript: 100 });
    expect(body.contributorCount).toBe(1);
    expect(body.health).toEqual({
      license: { key: 'mit', name: 'MIT License', spdxId: 'MIT' },
      topics: ['react', 'ui'],
      archived: false,
      fork: false,
      defaultBranch: 'main',
      latestRelease: {
        tag: 'v19.0.0',
        name: null,
        publishedAt: '2025-12-01T00:00:00Z',
        prerelease: false,
        url: null,
      },
      releaseStatus: 'found',
    });
  });

  it('handles repositories with zero releases without failing', async () => {
    stubGitHub({ release: () => json({ message: 'Not Found' }, 404) });
    const res = await GET(request('octo/no-releases'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    const body = await res.json();
    expect(body.health.latestRelease).toBeNull();
    expect(body.health.releaseStatus).toBe('none');
  });

  it('marks the release lookup unavailable on unexpected release errors', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({ release: () => json({}, 500) });
    const res = await GET(request('octo/repo'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    const body = await res.json();
    expect(body.health.releaseStatus).toBe('unavailable');
  });

  it('reports archived forks without a license', async () => {
    stubGitHub({
      details: () =>
        json({ ...repoPayload, license: null, topics: [], archived: true, fork: true, default_branch: 'master' }),
      release: () => json({}, 404),
    });
    const body = await (await GET(request('octo/fork'))).json();
    expect(body.health).toMatchObject({
      license: null,
      topics: [],
      archived: true,
      fork: true,
      defaultBranch: 'master',
      releaseStatus: 'none',
    });
  });

  it('counts more than 30 contributors from the Link header', async () => {
    const page = 'https://api.github.com/repositories/1/contributors?per_page=1&page=';
    stubGitHub({
      contributors: (url) =>
        url.endsWith('per_page=1')
          ? json([{ login: 'a' }], 200, { link: `<${page}2>; rel="next", <${page}410>; rel="last"` })
          : json(Array.from({ length: 30 }, (_, i) => ({ login: `user${i}` }))),
    });
    const body = await (await GET(request('facebook/react'))).json();
    expect(body.contributorCount).toBe(410);
    expect(body.topContributors).toHaveLength(10);
  });

  it('reports zero contributors for an empty repository', async () => {
    stubGitHub({ contributors: () => new Response(null, { status: 204 }) });
    const res = await GET(request('octo/empty'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    expect((await res.json()).contributorCount).toBe(0);
  });

  it('still succeeds when contributors cannot be listed', async () => {
    stubGitHub({ contributors: () => json({}, 403) });
    const res = await GET(request('octo/repo'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    expect((await res.json()).contributorCount).toBe(0);
  });

  it('returns 429 when a contributor lookup is rate limited', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({
      contributors: () => json({}, 403, { 'retry-after': '45' }),
    });
    const res = await GET(request('octo/repo'));
    expect(res.status).toBe(429);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Retry-After')).toBe('45');
    expect((await res.json()).error).toMatch(/Rate limited/i);
  });

  it('returns 504 when a contributor lookup times out', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({
      contributors: () => {
        throw new Error('GitHub API request timed out after 10s');
      },
    });
    const res = await GET(request('octo/repo'));
    expect(res.status).toBe(504);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'GitHub API request timed out after 10s' });
  });

  it('returns 429 when the release lookup is rate limited', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({
      release: () => json({}, 403, { 'retry-after': '45' }),
    });
    const res = await GET(request('octo/repo'));
    expect(res.status).toBe(429);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Retry-After')).toBe('45');
  });

  it('returns 404 when the repository does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({ details: () => json({}, 404) });
    const res = await GET(request('octo/missing'));
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it.each([undefined, '', 'noslash', 'owner/', '/repo', 'a/b/c', 'a b/c', 'a/b c', 'a/b?'])(
    'rejects %s before calling GitHub',
    async (repo) => {
      const fetch = stubGitHub({});
      const response = await GET(request(repo));
      expect(response.status).toBe(400);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect((await response.json()).error).toContain('owner/repo');
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('trims surrounding whitespace and accepts repository punctuation', async () => {
    const fetch = stubGitHub({});
    expect((await GET(request('  org-1/my_repo.js  '))).status).toBe(200);
    expect(String(fetch.mock.calls[0][0])).toContain('/repos/org-1/my_repo.js');
  });

  it('does not cache upstream 502 or unexpected 500 responses', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubGitHub({ details: () => json({}, 503) });
    const upstream = await GET(request('octo/repo'));
    expect(upstream.status).toBe(502);
    expect(upstream.headers.get('Cache-Control')).toBe('no-store');

    stubGitHub({ details: () => { throw new Error('Unexpected failure'); } });
    const unexpected = await GET(request('octo/repo'));
    expect(unexpected.status).toBe(500);
    expect(unexpected.headers.get('Cache-Control')).toBe('no-store');
    expect(await unexpected.json()).toEqual({ error: 'Unexpected failure' });
  });
});
