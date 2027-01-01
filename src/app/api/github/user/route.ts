import { NextRequest, NextResponse } from 'next/server';
import { validateGitHubUsername } from '@/lib/comparison-usernames';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { fetchUserProfile } from '@/services/comparison-service';
import { mapGitHubErrorToResponse } from '@/lib/github-request';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const result = validateGitHubUsername(searchParams.get('username'));

  if ('error' in result) {
    return NextResponse.json(
      { error: result.error },
      { status: 400, headers: githubCacheHeaders(400) }
    );
  }

  try {
    const profile = await fetchUserProfile(result.username);
    return NextResponse.json(profile, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('User fetch error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to fetch user');
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...githubCacheHeaders(status) } });
  }
}
