import { NextRequest, NextResponse } from 'next/server';
import { compareUsers } from '@/services/comparison-service';
import { validateComparisonUsernames } from '@/lib/comparison-usernames';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const usernames = validateComparisonUsernames(
    searchParams.get('userA'),
    searchParams.get('userB')
  );

  if ('error' in usernames) {
    return NextResponse.json({ error: usernames.error }, { status: 400 });
  }

  const { userA, userB } = usernames;

  try {
    const result = await compareUsers(userA, userB);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Comparison error:', error);
    const message = error instanceof Error ? error.message : 'Failed to compare users';
    const status = message.includes('Not found') ? 404 : message.includes('Rate limited') ? 429 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
