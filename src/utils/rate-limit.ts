/**
 * Matches the message built by `getRateLimitError` in `src/lib/github-request.ts`:
 * "Rate limited. Resets at 2026-12-19T00:05:00.000Z". When GitHub gives no reset
 * time the message ends in "unknown", which does not match.
 */
const RATE_LIMIT_RESET = /Rate limited\. Resets at (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)/;

/** Reset time in epoch milliseconds, or null when the message has no valid one. */
export function parseRateLimitReset(message: string): number | null {
  const resetAt = Date.parse(RATE_LIMIT_RESET.exec(message)?.[1] ?? '');
  return Number.isNaN(resetAt) ? null : resetAt;
}

/**
 * Formats a duration as `mm:ss`, or `hh:mm:ss` from one hour up. Part of a second
 * counts as a full one, so `00:00` only appears once no time is left.
 */
export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Number.isFinite(remainingMs) ? Math.max(0, Math.ceil(remainingMs / 1000)) : 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = hours > 0 ? [hours, minutes, seconds] : [minutes, seconds];
  return parts.map((part) => String(part).padStart(2, '0')).join(':');
}
