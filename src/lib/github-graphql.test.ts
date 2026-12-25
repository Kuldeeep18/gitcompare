import { describe, expect, it } from 'vitest';
import { calculateContributionStreak, calculateLongestStreak } from './github-graphql';
import type { ContributionsCollection } from '@/types/github';

function calendarFromCounts(counts: number[]): ContributionsCollection {
  const start = Date.UTC(2024, 0, 1);
  const days = counts.map((contributionCount, index) => {
    const date = new Date(start + index * 24 * 60 * 60 * 1000);
    return {
      contributionCount,
      date: date.toISOString().slice(0, 10),
      weekday: date.getUTCDay(),
      color: contributionCount > 0 ? '#216e39' : '#ebedf0',
    };
  });

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push({ contributionDays: days.slice(i, i + 7) });
  }

  return {
    totalCommitContributions: counts.reduce((sum, count) => sum + count, 0),
    totalPullRequestContributions: 0,
    totalIssueContributions: 0,
    totalRepositoryContributions: 0,
    contributionCalendar: {
      totalContributions: counts.reduce((sum, count) => sum + count, 0),
      weeks,
    },
  };
}

describe('calculateContributionStreak', () => {
  it('returns 0 for an empty calendar', () => {
    expect(calculateContributionStreak(calendarFromCounts([]))).toBe(0);
  });

  it('returns 0 when every day is zero', () => {
    expect(calculateContributionStreak(calendarFromCounts([0, 0, 0]))).toBe(0);
  });

  it('ignores trailing zeros so an empty today does not wipe the current streak', () => {
    expect(calculateContributionStreak(calendarFromCounts([1, 1, 1, 0]))).toBe(3);
  });
});

describe('calculateLongestStreak', () => {
  it('returns 0 for an empty calendar', () => {
    expect(calculateLongestStreak(calendarFromCounts([]))).toBe(0);
  });

  it('returns 0 when every day is zero', () => {
    expect(calculateLongestStreak(calendarFromCounts([0, 0, 0, 0]))).toBe(0);
  });

  it('counts a single active day', () => {
    expect(calculateLongestStreak(calendarFromCounts([0, 4, 0]))).toBe(1);
  });

  it('keeps the mid-year run even when the current streak is shorter', () => {
    const counts = [1, 1, 1, 1, 1, 0, 1, 1, 0];
    expect(calculateContributionStreak(calendarFromCounts(counts))).toBe(2);
    expect(calculateLongestStreak(calendarFromCounts(counts))).toBe(5);
  });

  it('does not treat a trailing empty today as the longest streak', () => {
    expect(calculateLongestStreak(calendarFromCounts([1, 1, 0]))).toBe(2);
  });
});
