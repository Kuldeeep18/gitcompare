
import { describe, expect, it } from 'vitest';
import {
  getHeatmapWeeks,
  getHeatmapStats,
  describeContribution,
  getMonthLabels,
} from './contribution-heatmap';

function makeWeek(date: string, count: number) {
  return {
    contributionDays: [
      {
        date,
        contributionCount: count,
        color: '#40c463',
      },
    ],
  };
}

describe('contribution heatmap utilities', () => {
  const weeks = Array.from({ length: 52 }, (_, i) =>
    makeWeek('2026-01-01', i),
  );

  it.each([16, 26, 52] as const)(
    'returns the latest %i weeks',
    (windowWeeks) => {
      expect(getHeatmapWeeks(weeks, windowWeeks)).toEqual(
        weeks.slice(-windowWeeks),
      );
    },
  );

  it('handles incomplete calendars', () => {
    expect(getHeatmapWeeks(weeks.slice(0, 5), 16)).toHaveLength(5);
  });

  it('calculates contribution statistics', () => {
    expect(
      getHeatmapStats([
        makeWeek('2026-01-01', 0),
        makeWeek('2026-01-08', 3),
        makeWeek('2026-01-15', 7),
      ]),
    ).toEqual({
      total: 10,
      activeDays: 2,
      busiestDay: 7,
    });
  });

  it('handles empty calendars', () => {
    expect(getHeatmapStats([])).toEqual({
      total: 0,
      activeDays: 0,
      busiestDay: 0,
    });
  });

  it.each([0, 1, 5])('describes %i contributions', (count) => {
    const day = makeWeek('2026-01-01', count).contributionDays[0];

    expect(describeContribution(day)).toBe(
      `${count} contribution${count === 1 ? '' : 's'} on 2026-01-01`,
    );
  });

  it('labels month transitions without repetition', () => {
    expect(
      getMonthLabels([
        makeWeek('2026-01-01', 1),
        makeWeek('2026-01-08', 2),
        makeWeek('2026-02-01', 3),
      ]),
    ).toEqual(['Jan', '', 'Feb']);
  });
});
