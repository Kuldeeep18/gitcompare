import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getRepoContributors,
  getRepoDetails,
  getRepoLanguages,
  getRepoLatestRelease,
  getUser,
  getUserRepos,
} from './github-api';
import { makeRepo, makeUser } from '@/test/factories';

const originalToken = process.env.GITHUB_TOKEN;

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('github-api REST client (#77)', () => {
  beforeEach(() => {
    delete process.env.GITHUB_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  });

  it('sends Authorization header when GITHUB_TOKEN is set and URL-encodes usernames', async () => {
    process.env.GITHUB_TOKEN = 'test-token-123';
    const user = makeUser({ login: 'octo cat' });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(user));

    const result = await getUser('octo cat');
    expect(result).toEqual(user);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/users/octo%20cat');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer test-token-123');
    expect((init?.headers as Record<string, string>).Accept).toBe('application/vnd.github.v3+json');
  });

  it('omits Authorization header when GITHUB_TOKEN is absent', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(makeUser()));
    await getUser('octocat');
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('trims GITHUB_TOKEN and treats a blank one as absent', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => jsonResponse(makeUser()));
    const sentAuthorization = () =>
      (fetchMock.mock.lastCall?.[1]?.headers as Record<string, string>).Authorization;

    process.env.GITHUB_TOKEN = '  test-token-123\n';
    await getUser('octocat');
    expect(sentAuthorization()).toBe('Bearer test-token-123');

    process.env.GITHUB_TOKEN = '   ';
    await getUser('octocat');
    expect(sentAuthorization()).toBeUndefined();
  });

  it('maps 404, 429 rate-limit, and 5xx errors cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({}, 404));
    await expect(getUser('missing')).rejects.toThrow('Not found: /users/missing');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({}, 429, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' })
    );
    await expect(getRepoDetails('org', 'repo')).rejects.toThrow(/Rate limited/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' })
    );
    await expect(getRepoLanguages('org', 'repo')).rejects.toThrow('GitHub API error: 502 Bad Gateway');
  });

  it('maps HTTP 401 to an explicit 401 authentication error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 401, statusText: 'Unauthorized' })
    );

    await expect(getUser('octocat')).rejects.toMatchObject({
      name: 'GitHubApiError',
      status: 401,
      message: 'GitHub API authentication failed: 401 Unauthorized',
    });
  });

  it('rethrows HTTP 401 from the latest release lookup instead of reporting unavailable', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 401, statusText: 'Unauthorized' })
    );

    await expect(getRepoLatestRelease('octo', 'repo')).rejects.toMatchObject({
      name: 'GitHubApiError',
      status: 401,
      message: 'GitHub API authentication failed: 401 Unauthorized',
    });
  });

  it('URL-encodes owner and repo for details, languages, and contributors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(makeRepo()))
      .mockResolvedValueOnce(jsonResponse({ TypeScript: 100 }))
      .mockResolvedValueOnce(jsonResponse([{ login: 'alice', contributions: 3, avatar_url: 'a' }]));

    await getRepoDetails('my org', 'my/repo');
    await getRepoLanguages('my org', 'my/repo');
    await getRepoContributors('my org', 'my/repo');

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo/languages');
    expect(fetchMock.mock.calls[2][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo/contributors?per_page=30');
  });

  it('returns no contributors when GitHub answers 204 for an empty repository', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));

    await expect(getRepoContributors('octo', 'empty')).resolves.toEqual([]);
  });

  it('paginates getUserRepos and stops on a partial page', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRepo({ id: i + 1 }));
    const page2 = [makeRepo({ id: 101 }), makeRepo({ id: 102 })];
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(page1))
      .mockResolvedValueOnce(jsonResponse(page2));

    const repos = await getUserRepos('octocat');
    expect(repos).toHaveLength(102);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('page=2');
  });

  it('caps getUserRepos pagination at 5 pages (500 repos)', async () => {
    const fullPage = Array.from({ length: 100 }, (_, i) => makeRepo({ id: i + 1 }));
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => jsonResponse(fullPage));

    const repos = await getUserRepos('huge-org');
    expect(repos).toHaveLength(500);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('fetches pages 2..lastPage in parallel via Link rel="last" while preserving order', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRepo({ id: 100 + i }));
    const page2 = Array.from({ length: 100 }, (_, i) => makeRepo({ id: 200 + i }));
    const page3 = Array.from({ length: 12 }, (_, i) => makeRepo({ id: 300 + i }));

    let active = 0;
    let maxConcurrent = 0;
    const resolvers: Array<() => void> = [];

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (/[?&]page=1(?:&|$)/.test(url)) {
        return jsonResponse(page1, 200, {
          link: '<https://api.github.com/users/octocat/repos?per_page=100&page=2>; rel="next", <https://api.github.com/users/octocat/repos?per_page=100&page=3>; rel="last"',
        });
      }
      active++;
      maxConcurrent = Math.max(maxConcurrent, active);
      await new Promise<void>((resolve) => {
        resolvers.push(resolve);
        if (resolvers.length === 2) {
          // Resolve page 3 before page 2 to confirm order is still [page1, page2, page3].
          resolvers[1]();
          resolvers[0]();
        }
      });
      active--;
      return jsonResponse(/[?&]page=2(?:&|$)/.test(url) ? page2 : page3);
    });

    const repos = await getUserRepos('octocat');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(maxConcurrent).toBe(2);
    expect(repos).toHaveLength(212);
    expect(repos[0].id).toBe(100);
    expect(repos[100].id).toBe(200);
    expect(repos[200].id).toBe(300);
    expect(repos[211].id).toBe(311);
  });

  it('caps parallel Link rel="last" pagination at 5 pages', async () => {
    const makePage = (offset: number) =>
      Array.from({ length: 100 }, (_, i) => makeRepo({ id: offset + i }));

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const match = url.match(/[?&]page=(\d+)(?:&|$)/);
      const pageNum = match ? Number(match[1]) : 1;
      if (pageNum === 1) {
        return jsonResponse(makePage(100), 200, {
          link: '<https://api.github.com/users/huge-org/repos?per_page=100&page=9>; rel="last"',
        });
      }
      return jsonResponse(makePage(pageNum * 100));
    });

    const repos = await getUserRepos('huge-org');
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(repos).toHaveLength(500);
    expect(repos[0].id).toBe(100);
    expect(repos[400].id).toBe(500);
  });

  it('handles Link rel="last" pointing to page 1 without extra requests', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRepo({ id: i + 1 }));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(page1, 200, {
        link: '<https://api.github.com/users/exact100/repos?per_page=100&page=1>; rel="last"',
      })
    );

    const repos = await getUserRepos('exact100');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(repos).toHaveLength(100);
  });
});
