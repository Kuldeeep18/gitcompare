import { NextRequest, NextResponse } from 'next/server';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { searchGitHubSuggestions, type GitHubSearchType } from '@/lib/github-api';
import { mapGitHubErrorToResponse } from '@/lib/github-request';

const MAX_QUERY_LENGTH = 100;
// Logins allow letters, digits and hyphens; repository names also allow
// dots and underscores, and a repo query may be `owner/repo`. Anything
// else (including GitHub search qualifiers such as `followers:>10`) is
// rejected before it reaches the upstream search API.
const QUERY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

function parseSearchParams(request: NextRequest): { type: GitHubSearchType; query: string } | { error: string } {
  const type = request.nextUrl.searchParams.get('type');
  if (type !== 'users' && type !== 'repos') {
    return { error: 'Search type must be "users" or "repos"' };
  }

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim();
  if (!query) {
    return { error: 'Search query "q" is required' };
  }
  if (query.length > MAX_QUERY_LENGTH || !QUERY_PATTERN.test(query)) {
    return { error: 'Search query contains unsupported characters' };
  }

  return { type, query };
}

export async function GET(request: NextRequest) {
  const parsed = parseSearchParams(request);
  if ('error' in parsed) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: githubCacheHeaders(400) },
    );
  }

  try {
    const items = await searchGitHubSuggestions(parsed.type, parsed.query);
    return NextResponse.json(
      { items },
      {
        headers: {
          ...githubCacheHeaders(200),
          // Autocomplete suggestions use a shorter TTL than the other
          // GitHub routes so new users/repos surface quickly.
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=30',
        },
      },
    );
  } catch (error) {
    console.error('GitHub search error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to search GitHub');
    return NextResponse.json(
      { error: message },
      { status, headers: { ...headers, ...githubCacheHeaders(status) } },
    );
  }
}
