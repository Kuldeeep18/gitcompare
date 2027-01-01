import { NextRequest, NextResponse } from 'next/server';
import { validateGitHubUsername } from '@/lib/comparison-usernames';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { fetchUserProfile } from '@/services/comparison-service';
import { mapGitHubErrorToResponse } from '@/lib/github-request';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const rawUsername = searchParams.get('username');
  const validated = validateGitHubUsername(rawUsername);

  if ('error' in validated) {
    return NextResponse.json(
      { error: validated.error },
      { status: 400, headers: githubCacheHeaders(400) }
    );
  }

  try {
    const profile = await fetchUserProfile(validated.username);
    return NextResponse.json(profile, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('User fetch error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to fetch user');
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...githubCacheHeaders(status) } });
  }
}
