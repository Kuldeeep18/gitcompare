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

/** Structured error raised by GitHub REST/GraphQL clients for accurate HTTP mapping. */
export class GitHubApiError extends Error {
  readonly status: number;
  readonly retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    if (retryAfter !== undefined) {
      this.retryAfter = retryAfter;
    }
  }
}

export interface GitHubErrorResponse {
  status: number;
  message: string;
  headers?: Record<string, string>;
}

/**
 * Maps any GitHub client or unexpected error to an HTTP response status,
 * message, and optional headers (e.g. `Retry-After` on rate limits).
 */
export function mapGitHubErrorToResponse(
  error: unknown,
  fallbackMessage: string
): GitHubErrorResponse {
  const message = error instanceof Error ? error.message : fallbackMessage;

  if (error instanceof GitHubApiError) {
    return error.status === 429 && error.retryAfter !== undefined
      ? { status: 429, message, headers: { 'Retry-After': String(error.retryAfter) } }
      : { status: error.status, message };
  }

  if (message.includes('Not found')) return { status: 404, message };
  if (message.includes('Rate limited')) return { status: 429, message };
  if (message.includes('timed out')) return { status: 504, message };
  if (/(?:GitHub|GraphQL) API error: 5\d\d\b/.test(message)) return { status: 502, message };

  return { status: 500, message };
}

type GitHubFetchInit = RequestInit & {
  next?: { revalidate?: number };
};

/**
 * Parse a `retry-after` header value into a Date. GitHub sends delta-seconds,
 * but the HTTP spec also allows an HTTP-date, so accept both.
 */
function parseRetryAfter(value: string, now: number): Date | null {
  // Delta-seconds is a plain non-negative integer; Number() alone would
  // also accept "1e3", "0x10" and "60.5", which are not valid here.
  if (/^\d+$/.test(value.trim())) {
    const date = new Date(now + Number(value) * 1000);
    // A huge value overflows Date; report unknown instead of throwing
    // later in toISOString().
    return Number.isNaN(date.getTime()) ? null : date;
  }
  // Only HTTP-dates ("Sat, 19 Dec 2026 ... GMT") reach here; a bare
  // number that failed the integer check above is malformed, and
  // Date() would happily parse things like "-5" as a year.
  if (!/[A-Za-z]{3}/.test(value)) return null;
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
      const date = new Date(epochSeconds * 1000);
      if (!Number.isNaN(date.getTime())) return date;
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
  const retryAfter = resetDate
    ? Math.max(1, Math.ceil((resetDate.getTime() - now) / 1000))
    : undefined;
  return new GitHubApiError(
    `Rate limited. Resets at ${resetDate ? resetDate.toISOString() : 'unknown'}`,
    429,
    retryAfter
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
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      // Keep a caller-supplied signal working alongside the timeout
      // instead of silently replacing it.
      signal: init.signal
        ? AbortSignal.any([init.signal, timeoutSignal])
        : timeoutSignal,
    });
  } catch (error) {
    if (timeoutSignal.aborted) {
      throw new GitHubApiError(
        `GitHub API request timed out after ${timeoutMs / 1000}s`,
        504
      );
    }
    throw error;
  }
}
