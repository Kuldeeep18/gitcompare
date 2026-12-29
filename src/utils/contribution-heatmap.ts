
export const HEATMAP_WINDOWS = [16, 26, 52] as const;

export type HeatmapWindow = (typeof HEATMAP_WINDOWS)[number];

interface ContributionDay {
  date: string;
  contributionCount: number;
  color: string;
}

interface ContributionWeek {
  contributionDays: ContributionDay[];
}

export function getHeatmapWeeks<T extends ContributionWeek>(
  weeks: T[],
  windowWeeks: HeatmapWindow,
): T[] {
  return weeks.slice(-windowWeeks);
}

export function getHeatmapStats(weeks: ContributionWeek[]) {
  const days = weeks.flatMap((week) => week.contributionDays);

  return {
    total: days.reduce(
      (sum, day) => sum + day.contributionCount,
      0,
    ),
    activeDays: days.filter(
      (day) => day.contributionCount > 0,
    ).length,
    busiestDay: days.reduce(
      (max, day) => Math.max(max, day.contributionCount),
      0,
    ),
  };
}

export function describeContribution(day: ContributionDay): string {
  const count = day.contributionCount;

  return `${count} contribution${count === 1 ? '' : 's'} on ${day.date}`;
}

export function getMonthLabels(weeks: ContributionWeek[]) {
  let previousMonth = '';

  return weeks.map((week) => {
    const date = week.contributionDays[0]?.date;

    if (!date) return '';

    const month = date.slice(0, 7);

    if (month === previousMonth) return '';

    previousMonth = month;

    return new Date(`${date}T00:00:00Z`).toLocaleDateString(
      'en-US',
      { month: 'short', timeZone: 'UTC' },
    );
  });
}
