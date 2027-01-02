import { NextRequest, NextResponse } from 'next/server';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { getRepoDetails, getRepoLanguages, getRepoContributors, getRepoContributorCount, getRepoLatestRelease } from '@/lib/github-api';
import { buildRepoHealth } from '@/lib/repo-health';
import { GitHubApiError, mapGitHubErrorToResponse } from '@/lib/github-request';

/**
 * Contributor data is optional, so most lookup failures fall back to an
 * empty list or unknown count. Rate limits and timeouts are different:
 * swallowing them would hide an upstream condition the caller should see
 * as 429 or 504, so those errors propagate to the route error mapper.
 */
function rethrowRateLimitOrTimeout<T>(fallback: T) {
  return (error: unknown): T => {
    const message = error instanceof Error ? error.message : '';
    if (
      (error instanceof GitHubApiError && (error.status === 429 || error.status === 504)) ||
      message.includes('Rate limited') ||
      message.includes('timed out')
    ) {
      throw error;
    }
    return fallback;
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const repo = searchParams.get('repo')?.trim(); // format: owner/repo

  if (!repo || !/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(repo)) {
    return NextResponse.json(
      { error: 'Repository parameter is required in owner/repo format' },
      { status: 400, headers: githubCacheHeaders(400) }
    );
  }

  const [owner, repoName] = repo.split('/');

  try {
    const [details, languages, contributors, contributorCount, latestRelease] = await Promise.all([
      getRepoDetails(owner, repoName),
      getRepoLanguages(owner, repoName),
      getRepoContributors(owner, repoName).catch(rethrowRateLimitOrTimeout([])),
      getRepoContributorCount(owner, repoName).catch(rethrowRateLimitOrTimeout(null)),
      getRepoLatestRelease(owner, repoName),
    ]);

    const health = buildRepoHealth(details, latestRelease.release, latestRelease.status);

    return NextResponse.json({
      ...details,
      languageBreakdown: languages,
      contributorCount: contributorCount ?? contributors.length,
      topContributors: contributors.slice(0, 10),
      // Health signals are also exposed as a grouped object; the spread of
      // `details` above keeps the raw GitHub fields for existing consumers.
      health,
    }, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('Repo fetch error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to fetch repository');
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...githubCacheHeaders(status) } });
  }
}
