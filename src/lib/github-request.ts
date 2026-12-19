/**
 * Shared request handling for the GitHub REST and GraphQL clients.
 *
 * Both clients talk to api.github.com from server routes, so they need the
 * same two guards:
 * - a timeout, so a stalled upstream cannot hang an API route forever;
 * - consistent rate-limit errors. GitHub signals a primary rate limit with
 *   `403`/`429` plus `x-ratelimit-remaining: 0`, and a secondary rate limit
 *   with `403`/`429` plus a `retry-after` header. The API routes map any
 *   error message containing "Rate limited" to HTTP 429, so that wording is
 *   part of the contract here.
 */

/** How long to wait for api.github.com before giving up, in milliseconds. */
export const GITHUB_REQUEST_TIMEOUT_MS = 10_000;

type GitHubFetchInit = RequestInit & {
  next?: { revalidate?: number };
};

/**
 * Parse a `retry-after` header value into a Date. GitHub sends delta-seconds,
 * but the HTTP spec also allows an HTTP-date, so accept both.
 */
function parseRetryAfter(value: string, now: number): Date | null {
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return new Date(now + seconds * 1000);
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Work out when a rate limit lifts, preferring `retry-after` (secondary
 * limits) and falling back to `x-ratelimit-reset` (primary limits, epoch
 * seconds).
 */
function rateLimitResetDate(headers: Headers, now: number): Date | null {
  const retryAfter = headers.get('retry-after');
  if (retryAfter) {
    const date = parseRetryAfter(retryAfter, now);
    if (date) return date;
  }

  const reset = headers.get('x-ratelimit-reset');
  if (reset) {
    const epochSeconds = Number(reset);
    if (Number.isFinite(epochSeconds) && epochSeconds > 0) {
      return new Date(epochSeconds * 1000);
    }
  }

  return null;
}

/**
 * Return a rate-limit Error for a GitHub response, or null when the response
 * is not a rate limit. A bare `403` with quota remaining is a genuine
 * forbidden response, not a rate limit, so it returns null and the caller
 * reports the upstream status instead.
 */
export function getRateLimitError(
  status: number,
  headers: Headers,
  now: number = Date.now()
): Error | null {
  if (status !== 403 && status !== 429) return null;

  const remaining = headers.get('x-ratelimit-remaining');
  const isRateLimited =
    status === 429 || remaining === '0' || headers.has('retry-after');
  if (!isRateLimited) return null;

  const resetDate = rateLimitResetDate(headers, now);
  return new Error(
    `Rate limited. Resets at ${resetDate ? resetDate.toISOString() : 'unknown'}`
  );
}

/**
 * fetch() with a hard timeout. A timeout surfaces as a plain Error naming the
 * budget, instead of the runtime's AbortError/TimeoutError, so API routes can
 * show something a user can act on.
 */
export async function fetchGitHubWithTimeout(
  url: string,
  init: GitHubFetchInit = {},
  timeoutMs: number = GITHUB_REQUEST_TIMEOUT_MS
): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw new Error(
        `GitHub API request timed out after ${timeoutMs / 1000}s`
      );
    }
    throw error;
  }
}
