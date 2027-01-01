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

function request(query: string) {
  return new NextRequest(`http://localhost/api/github/search${query}`);
}

describe('GET /api/github/search', () => {
  it('returns user suggestions and queries the GitHub users search endpoint', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [
          { login: 'torvalds', type: 'User', avatar_url: 'https://avatars.githubusercontent.com/u/1024025?v=4' },
          { login: 'torvalds-t', type: 'User', avatar_url: null },
          { type: 'User' },
        ],
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await GET(request('?type=users&q=torvalds'));

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=60, stale-while-revalidate=30');
    expect(await res.json()).toEqual({
      items: [
        {
          value: 'torvalds',
          label: 'torvalds',
          description: 'User',
          avatarUrl: 'https://avatars.githubusercontent.com/u/1024025?v=4',
        },
        { value: 'torvalds-t', label: 'torvalds-t', description: 'User', avatarUrl: null },
      ],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/search/users?q=torvalds&per_page=8',
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
  });

  it('returns repository suggestions as owner/repo values', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [
          {
            full_name: 'facebook/react',
            description: 'The library for web interfaces',
            stargazers_count: 230000,
            owner: { avatar_url: 'https://avatars.githubusercontent.com/u/69631?v=4' },
          },
          { description: 'missing full_name' },
        ],
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await GET(request('?type=repos&q=facebook/react'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      items: [
        {
          value: 'facebook/react',
          label: 'facebook/react',
          description: 'The library for web interfaces · ★ 230000',
          avatarUrl: 'https://avatars.githubusercontent.com/u/69631?v=4',
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.github.com/search/repositories?q=facebook%2Freact&per_page=8',
      expect.objectContaining({ next: { revalidate: 60 } }),
    );
  });

  it('rejects missing/invalid type and query without calling GitHub', async () => {
    const fetchMock = vi.fn(async () => json({ items: [] }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    for (const query of [
      '',
      '?q=octocat',
      '?type=orgs&q=octocat',
      '?type=users',
      '?type=users&q=%20%20',
      '?type=users&q=octo%20followers%3A%3E10',
      `?type=repos&q=${'a'.repeat(101)}`,
    ]) {
      const res = await GET(request(query));
      expect(res.status).toBe(400);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps upstream rate limits to 429 with Retry-After and no-store', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () => json({}, 403, { 'retry-after': '45' })) as unknown as typeof fetch;

    const res = await GET(request('?type=users&q=octocat'));

    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('45');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('maps upstream 5xx responses to 502 and does not cache them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi.fn(async () => json({}, 503)) as unknown as typeof fetch;

    const res = await GET(request('?type=repos&q=react'));

    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
