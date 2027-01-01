import { GitHubUser, GitHubRepo, RepoLanguages } from '@/types/github';
import type { ReleaseSource, ReleaseStatus } from './repo-health';
import { fetchGitHubWithTimeout, getRateLimitError, GitHubApiError } from './github-request';

const GITHUB_API_BASE = 'https://api.github.com';

function getHeaders(): HeadersInit {
  const headers: HeadersInit = {
    'Accept': 'application/vnd.github.v3+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
}

async function requestGitHub(endpoint: string, options?: { revalidate?: number }): Promise<Response> {
  const url = `${GITHUB_API_BASE}${endpoint}`;
  
  const res = await fetchGitHubWithTimeout(url, {
    headers: getHeaders(),
    next: { revalidate: options?.revalidate ?? 300 }, // Cache for 5 minutes
  });

  if (!res.ok) {
    if (res.status === 404) {
      throw new GitHubApiError(`Not found: ${endpoint}`, 404);
    }
    const rateLimitError = getRateLimitError(res.status, res.headers);
    if (rateLimitError) {
      throw rateLimitError;
    }
    if (res.status === 401) {
      throw new GitHubApiError(
        `GitHub API authentication failed: ${res.status} ${res.statusText}`,
        401
      );
    }
    const status = res.status >= 500 ? 502 : 500;
    throw new GitHubApiError(`GitHub API error: ${res.status} ${res.statusText}`, status);
  }
  
  return res;
}

async function fetchGitHub<T>(endpoint: string, options?: { revalidate?: number }): Promise<T> {
  const res = await requestGitHub(endpoint, options);
  return res.json();
}

export async function getUser(username: string): Promise<GitHubUser> {
  return fetchGitHub<GitHubUser>(`/users/${encodeURIComponent(username)}`);
}

export async function getUserRepos(username: string): Promise<GitHubRepo[]> {
  const perPage = 100;
  const maxPages = 5;
  const encoded = encodeURIComponent(username);
  const pageEndpoint = (page: number) =>
    `/users/${encoded}/repos?per_page=${perPage}&page=${page}&sort=updated&type=owner`;

  const firstRes = await requestGitHub(pageEndpoint(1));
  const firstRepos: GitHubRepo[] = await firstRes.json();
  if (firstRepos.length < perPage) return firstRepos;

  const lastPage = parseLastPageFromLinkHeader(firstRes.headers.get('link'));
  if (lastPage !== null) {
    const cappedLastPage = Math.min(lastPage, maxPages);
    if (cappedLastPage <= 1) return firstRepos;
    const remainingPages = await Promise.all(
      Array.from({ length: cappedLastPage - 1 }, (_, i) =>
        fetchGitHub<GitHubRepo[]>(pageEndpoint(i + 2))
      )
    );
    const allRepos: GitHubRepo[] = [...firstRepos];
    for (const pageRepos of remainingPages) {
      allRepos.push(...pageRepos);
    }
    return allRepos;
  }

  const allRepos: GitHubRepo[] = [...firstRepos];
  let page = 2;
  while (page <= maxPages) {
    const repos = await fetchGitHub<GitHubRepo[]>(pageEndpoint(page));
    allRepos.push(...repos);
    if (repos.length < perPage) break;
    page++;
  }

  return allRepos;
}

export async function getRepoDetails(owner: string, repo: string): Promise<GitHubRepo> {
  return fetchGitHub<GitHubRepo>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);
}

export async function getRepoLanguages(owner: string, repo: string): Promise<RepoLanguages> {
  return fetchGitHub<RepoLanguages>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`);
}

export async function getRepoContributors(owner: string, repo: string): Promise<{ login: string; contributions: number; avatar_url: string; html_url?: string }[]> {
  const res = await requestGitHub(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=30`);
  if (res.status === 204) return [];
  return res.json();
}

export function parseLastPageFromLinkHeader(header: string | null): number | null {
  const page = header?.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/)?.[1];
  return page ? Number(page) : null;
}

export async function getRepoContributorCount(owner: string, repo: string): Promise<number> {
  // With one result per page, the last page number is the total count.
  const res = await requestGitHub(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contributors?per_page=1`);
  if (res.status === 204) return 0; // empty repository
  return parseLastPageFromLinkHeader(res.headers.get('link')) ?? (await res.json()).length;
}

export async function getRateLimit(): Promise<{ rate: { limit: number; remaining: number; reset: number } }> {
  // Never cached: an old quota is misleading. GitHub does not count this request against the limit.
  return fetchGitHub('/rate_limit', { revalidate: 0 });
}

export interface LatestReleaseResult {
  release: ReleaseSource | null;
  status: ReleaseStatus;
}

/**
 * Fetch the latest published release of a repository.
 *
 * GitHub answers 404 when a repository has no published releases, which is a
 * normal state and reported as `none`. Authentication failures, rate limits
 * and timeouts are rethrown so the route can still answer 401/429/504, while
 * any other failure is reported as `unavailable` instead of failing the
 * whole repository comparison.
 */
export async function getRepoLatestRelease(owner: string, repo: string): Promise<LatestReleaseResult> {
  try {
    const release = await fetchGitHub<ReleaseSource>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`
    );
    return { release, status: 'found' };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.startsWith('Not found')) {
      return { release: null, status: 'none' };
    }
    if (
      (error instanceof GitHubApiError &&
        (error.status === 401 || error.status === 429 || error.status === 504)) ||
      message.includes('Rate limited') ||
      message.includes('timed out')
    ) {
      throw error;
    }
    console.error('Latest release fetch error:', error);
    return { release: null, status: 'unavailable' };
  }
}
