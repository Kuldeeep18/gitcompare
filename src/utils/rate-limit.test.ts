import { describe, expect, it } from 'vitest';
import { getRateLimitError } from '@/lib/github-request';
import { formatCountdown, parseRateLimitReset } from './rate-limit';

describe('parseRateLimitReset', () => {
  it('reads the reset time from the message the GitHub clients produce', () => {
    const resetAt = Date.parse('2026-12-19T00:05:00.000Z');
    const error = getRateLimitError(
      403,
      new Headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(resetAt / 1000) }),
    );
    expect(parseRateLimitReset(error?.message ?? '')).toBe(resetAt);
  });

  it('still reads a reset time that is already in the past', () => {
    expect(parseRateLimitReset('Rate limited. Resets at 2001-01-01T00:00:00.000Z')).toBe(
      Date.parse('2001-01-01T00:00:00.000Z'),
    );
  });

  it.each([
    ['an empty message', ''],
    ['a rate limit without a reset time', 'Rate limited'],
    ['an unknown reset time', getRateLimitError(429, new Headers())?.message ?? ''],
    ['an impossible date', 'Rate limited. Resets at 2026-99-99T00:00:00.000Z'],
    ['text that is not a date', 'Rate limited. Resets at soon'],
    ['another error that contains a date', 'Not found: 2026-12-19T00:05:00.000Z'],
  ])('returns null for %s', (_case, message) => {
    expect(parseRateLimitReset(message)).toBeNull();
  });
});

describe('formatCountdown', () => {
  it.each([
    [1, '00:01'],
    [1_000, '00:01'],
    [59_001, '01:00'],
    [65_000, '01:05'],
    [3_599_000, '59:59'],
    [3_599_001, '01:00:00'],
    [3_661_000, '01:01:01'],
    [360_000_000, '100:00:00'],
  ])('formats %d ms as %s', (remainingMs, expected) => {
    expect(formatCountdown(remainingMs)).toBe(expected);
  });

  it.each([0, -1, -60_000, Number.NaN, Number.POSITIVE_INFINITY])(
    'shows zero when no valid time is left (%d)',
    (remainingMs) => {
      expect(formatCountdown(remainingMs)).toBe('00:00');
    },
  );
});
