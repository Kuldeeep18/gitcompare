import { NextRequest, NextResponse } from 'next/server';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { compareUsers } from '@/services/comparison-service';
import { validateComparisonUsernames } from '@/lib/comparison-usernames';
import { mapGitHubErrorToResponse } from '@/lib/github-request';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const usernames = validateComparisonUsernames(
    searchParams.get('userA'),
    searchParams.get('userB')
  );

  if ('error' in usernames) {
    return NextResponse.json({ error: usernames.error }, { status: 400, headers: githubCacheHeaders(400) });
  }

  const { userA, userB } = usernames;

  try {
    const result = await compareUsers(userA, userB);
    return NextResponse.json(result, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('Comparison error:', error);
    const { status, message, headers } = mapGitHubErrorToResponse(error, 'Failed to compare users');
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...githubCacheHeaders(status) } });
  }
}
