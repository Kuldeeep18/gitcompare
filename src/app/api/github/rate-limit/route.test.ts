import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const RESET_AT = '2026-12-19T00:05:00.000Z';
const RESET_EPOCH = Date.parse(RESET_AT) / 1000;
const TOKEN = 'fake-token-for-tests';
const originalToken = process.env.GITHUB_TOKEN;

// Only fetch is mocked, so these tests cover the real GitHub client as well.
const fetchMock = vi.fn<typeof fetch>();
const consoleError = vi.spyOn(console, 'error');

const quota = (remaining: number) =>
  Response.json({ rate: { limit: 60, remaining, reset: RESET_EPOCH, used: 60 - remaining } });
const logged = () =>
  consoleError.mock.calls
    .flat()
    .map((value) => (value instanceof Error ? `${value.message}\n${value.stack}` : String(value)))
    .join('\n');

beforeEach(() => {
  delete process.env.GITHUB_TOKEN;
  fetchMock.mockReset();
  consoleError.mockReset().mockImplementation(() => {});
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = originalToken;
});

describe('GET /api/github/rate-limit', () => {
  it('returns the quota without caching it anywhere', async () => {
    fetchMock.mockResolvedValue(quota(42));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      tokenConfigured: false,
      limit: 60,
      remaining: 42,
      resetAt: RESET_AT,
    });
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      'https://api.github.com/rate_limit',
      expect.objectContaining({ next: { revalidate: 0 } }),
    );
  });

  it('reports an exhausted quota as a normal response', async () => {
    fetchMock.mockResolvedValue(quota(0));
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ remaining: 0, resetAt: RESET_AT });
  });

  it('says that a token is configured without returning it', async () => {
    process.env.GITHUB_TOKEN = TOKEN;
    fetchMock.mockResolvedValue(quota(42));
    const body = await (await GET()).text();
    expect(JSON.parse(body)).toMatchObject({ tokenConfigured: true });
    expect(body).not.toContain(TOKEN);
  });

  it('treats a blank token as not configured', async () => {
    process.env.GITHUB_TOKEN = '  \n';
    fetchMock.mockResolvedValue(quota(42));
    expect(await (await GET()).json()).toMatchObject({ tokenConfigured: false });
  });

  it('does not leak the token when the runtime quotes the request headers in its error', async () => {
    process.env.GITHUB_TOKEN = `${TOKEN}\nextra`;
    // The error Node's fetch throws for a token with a line break inside it.
    fetchMock.mockImplementation(async (_url, init) => {
      const { Authorization } = init?.headers as Record<string, string>;
      throw new TypeError(`Headers.append: "${Authorization}" is an invalid header value.`);
    });
    const response = await GET();
    const body = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(body)).toEqual({ error: 'Failed to fetch rate limit status' });
    expect(logged()).toContain('Failed to fetch rate limit status');
    expect(logged()).not.toContain(TOKEN);
  });

  it('maps a rate-limit error to 429 and keeps Retry-After', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 403, headers: { 'retry-after': '45' } }));
    const response = await GET();
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('45');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await response.json()).error).toMatch(/^Rate limited\. Resets at /);
  });

  it.each([
    ['a GitHub outage', () => new Response('', { status: 503, statusText: 'Service Unavailable' }), 502, 'GitHub API error: 503 Service Unavailable'],
    ['a rejected token', () => new Response('', { status: 401, statusText: 'Unauthorized' }), 401, 'GitHub API authentication failed: 401 Unauthorized'],
    ['an unexpected payload', () => Response.json({}), 500, 'Failed to fetch rate limit status'],
  ])('maps %s without caching', async (_case, upstream, status, error) => {
    fetchMock.mockResolvedValue(upstream());
    const response = await GET();
    expect(response.status).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ error });
  });
});
