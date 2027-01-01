import { NextResponse } from 'next/server';
import { getRateLimit } from '@/lib/github-api';
import { GitHubApiError, mapGitHubErrorToResponse } from '@/lib/github-request';

const FALLBACK_MESSAGE = 'Failed to fetch rate limit status';
// The quota changes with every GitHub request, so this response is never cached.
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const { rate } = await getRateLimit();
    return NextResponse.json(
      {
        tokenConfigured: Boolean(process.env.GITHUB_TOKEN?.trim()),
        limit: rate.limit,
        remaining: rate.remaining,
        resetAt: new Date(rate.reset * 1000).toISOString(),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    // Only our own GitHubApiError messages are safe to log and return. The runtime's
    // "invalid header value" error quotes the Authorization header, token included.
    const safeError = error instanceof GitHubApiError ? error : new Error(FALLBACK_MESSAGE);
    console.error('Rate limit fetch error:', safeError);
    const { status, message, headers } = mapGitHubErrorToResponse(safeError, FALLBACK_MESSAGE);
    return NextResponse.json({ error: message }, { status, headers: { ...headers, ...NO_STORE } });
  }
}
