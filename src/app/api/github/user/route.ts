import { NextRequest, NextResponse } from 'next/server';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { fetchUserProfile } from '@/services/comparison-service';
import { mapGitHubErrorToResponse } from '@/lib/github-request';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const username = searchParams.get('username');

  if (!username) {
    return NextResponse.json(
      { error: 'Username parameter is required' },
      { status: 400, headers: githubCacheHeaders(400) }
    );
  }

  try {
    const profile = await fetchUserProfile(username);
    return NextResponse.json(profile, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('User fetch error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to fetch user');
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...githubCacheHeaders(status) } });
  }
}
