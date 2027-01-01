'use client';

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { UserProfile, YearlyTimelinePoint } from '@/types/comparison';
import { calculateYearlyTimeline } from '@/utils/calculations';

interface YearlyTimelineChartProps {
  profiles: UserProfile[];
  title?: string;
  loading?: boolean;
}

const USER_COLORS = ['#6366f1', '#a855f7', '#10b981', '#f59e0b'];

function getTimeline(profile: UserProfile): YearlyTimelinePoint[] {
  if (Array.isArray(profile.stats.yearlyTimeline)) {
    return profile.stats.yearlyTimeline;
  }
  return calculateYearlyTimeline(profile.repos);
}

type ChartRow = Record<string, number>;

function buildMergedData(
  profiles: UserProfile[],
  timelines: YearlyTimelinePoint[][],
): ChartRow[] {
  const yearSet = new Set<number>();
  for (const timeline of timelines) {
    for (const point of timeline) {
      yearSet.add(point.year);
    }
  }

  const years = Array.from(yearSet).sort((a, b) => a - b);
  const maps = timelines.map(
    (timeline) => new Map(timeline.map((point) => [point.year, point])),
  );
  const runningCumulative = profiles.map(() => 0);

  return years.map((year) => {
    const row: ChartRow = { year };
    profiles.forEach((_, idx) => {
      const point = maps[idx].get(year);
      if (point) {
        runningCumulative[idx] = point.cumulativeRepos;
        row[`repos_${idx}`] = point.reposCreated;
        row[`stars_${idx}`] = point.starsEarned;
      } else {
        row[`repos_${idx}`] = 0;
        row[`stars_${idx}`] = 0;
      }
      row[`cumulative_${idx}`] = runningCumulative[idx];
    });
    return row;
  });
}

export function YearlyTimelineChart({
  profiles,
  title = 'Yearly Repository & Star Timeline',
  loading = false,
}: YearlyTimelineChartProps) {
  if (loading) {
    return (
      <section
        aria-label={title}
        aria-busy="true"
        className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6"
      >
        <div className="h-6 w-64 rounded bg-muted/60 dark:bg-white/10 mb-4" />
        <div className="h-80 w-full rounded-xl bg-muted/40 dark:bg-white/5" />
      </section>
    );
  }

  const timelines = profiles.map(getTimeline);
  const data = buildMergedData(profiles, timelines);
  const truncatedUsers = profiles
    .filter((profile) => profile.stats.reposTruncated)
    .map((profile) => `@${profile.user.login}`);

  const isSingleUser = profiles.length === 1;

  return (
    <section
      aria-label={title}
      className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-xl font-bold flex items-center gap-2 text-foreground">
            <TrendingUp className="h-5 w-5 text-indigo-400" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Repositories created, cumulative growth, and stars earned by repository creation year.
          </p>
        </div>
      </div>

      {truncatedUsers.length > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Timeline is based on truncated repository data for{' '}
            <span className="font-semibold">{truncatedUsers.join(' and ')}</span> (up to 500
            most recently updated public repositories scanned). Historical totals may be incomplete.
          </p>
        </div>
      )}

      {data.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-border dark:border-white/10 bg-muted/20 dark:bg-white/[0.02] px-4 text-center">
          <TrendingUp className="h-8 w-8 text-muted-foreground/50 mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-foreground">No timeline data available</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            No repositories with valid creation dates were found for this timeline.
          </p>
        </div>
      ) : (
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="year"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                stroke="var(--border)"
              />
              <YAxis
                yAxisId="repos"
                allowDecimals={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                stroke="var(--border)"
                label={{
                  value: 'Repositories',
                  angle: -90,
                  position: 'insideLeft',
                  fill: 'var(--muted-foreground)',
                  fontSize: 11,
                }}
              />
              <YAxis
                yAxisId="stars"
                orientation="right"
                allowDecimals={false}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                stroke="var(--border)"
                label={{
                  value: 'Stars',
                  angle: 90,
                  position: 'insideRight',
                  fill: 'var(--muted-foreground)',
                  fontSize: 11,
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  borderColor: 'var(--border)',
                  borderRadius: '8px',
                  color: 'var(--popover-foreground)',
                }}
              />
              <Legend verticalAlign="bottom" height={36} />
              {isSingleUser ? (
                <>
                  <Bar
                    yAxisId="repos"
                    dataKey="repos_0"
                    name="Repos Created"
                    fill="#6366f1"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="repos"
                    type="monotone"
                    dataKey="cumulative_0"
                    name="Cumulative Repos"
                    stroke="#a855f7"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="stars"
                    type="monotone"
                    dataKey="stars_0"
                    name="Stars Earned"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                </>
              ) : (
                profiles.flatMap((profile, idx) => {
                  const color = USER_COLORS[idx % USER_COLORS.length];
                  const login = `@${profile.user.login}`;
                  return [
                    <Bar
                      key={`repos-${login}`}
                      yAxisId="repos"
                      dataKey={`repos_${idx}`}
                      name={`${login} Repos Created`}
                      fill={color}
                      fillOpacity={0.75}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />,
                    <Line
                      key={`cumulative-${login}`}
                      yAxisId="repos"
                      type="monotone"
                      dataKey={`cumulative_${idx}`}
                      name={`${login} Cumulative Repos`}
                      stroke={color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />,
                    <Line
                      key={`stars-${login}`}
                      yAxisId="stars"
                      type="monotone"
                      dataKey={`stars_${idx}`}
                      name={`${login} Stars Earned`}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 2.5 }}
                      isAnimationActive={false}
                    />,
                  ];
                })
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
