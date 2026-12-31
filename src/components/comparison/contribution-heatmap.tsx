
'use client';

import { useRef, useState } from 'react';
import { contributionNotice } from '@/utils/contribution-availability';
import { UserProfile } from '@/types/comparison';
import {
  HEATMAP_WINDOWS,
  getHeatmapWeeks,
  getHeatmapStats,
  getMonthLabels,
  describeContribution,
  type HeatmapWindow,
} from '@/utils/contribution-heatmap';

interface ContributionHeatmapProps {
  userA: UserProfile;
  userB: UserProfile;
}

const cellClass =
  'size-3 shrink-0 rounded-[2px] bg-muted ring-1 ring-inset ring-border/50';

const weekdays = ['', 'Mon', '', 'Wed', '', 'Fri', ''];


function ProfileHeatmap({
  profile,
  windowWeeks,
}: {
  profile: UserProfile;
  windowWeeks: HeatmapWindow;
}) {
  const [selectedDay, setSelectedDay] = useState('');
  const [focusedDate, setFocusedDate] = useState('');
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());

  const calendar = profile.contributions?.contributionCalendar;

  if (!calendar) {
    return (
      <div className="flex items-center justify-center h-28 border border-border/60 dark:border-white/5 rounded-xl bg-muted/60 dark:bg-white/5 text-muted-foreground text-xs p-4 text-center">
        {contributionNotice(profile) ?? 'Contribution calendar unavailable.'}
      </div>
    );
  }

  const weeks = getHeatmapWeeks(calendar.weeks, windowWeeks);
  const { total, activeDays, busiestDay } = getHeatmapStats(weeks);
  const months = getMonthLabels(weeks);

  const summary = `Last ${windowWeeks} weeks · ${total} contribution${total === 1 ? '' : 's'}`;

  const colors = calendar.colors ?? [
    '#9be9a8',
    '#40c463',
    '#30a14e',
    '#216e39',
  ];

  // Store each available day with its grid coordinates.
  const dayPositions = weeks.flatMap((week, weekIndex) =>
    week.contributionDays.map((day) => ({
      day,
      weekIndex,
      weekday: new Date(`${day.date}T00:00:00Z`).getUTCDay(),
    })),
  );

  // The first available day is the initial tab stop.
  const activeDate = dayPositions.some(
    ({ day }) => day.date === focusedDate,
  )
    ? focusedDate
    : dayPositions[0]?.day.date ?? '';

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentDate: string,
    weekIndex: number,
    weekday: number,
  ) {
    let candidates = dayPositions.filter(
      ({ day }) => day.date !== currentDate,
    );

    switch (event.key) {
      case 'ArrowLeft':
        candidates = candidates.filter(
          (position) =>
            position.weekday === weekday &&
            position.weekIndex < weekIndex,
        );
        candidates.sort((a, b) => b.weekIndex - a.weekIndex);
        break;

      case 'ArrowRight':
        candidates = candidates.filter(
          (position) =>
            position.weekday === weekday &&
            position.weekIndex > weekIndex,
        );
        candidates.sort((a, b) => a.weekIndex - b.weekIndex);
        break;

      case 'ArrowUp':
        candidates = candidates.filter(
          (position) =>
            position.weekIndex === weekIndex &&
            position.weekday < weekday,
        );
        candidates.sort((a, b) => b.weekday - a.weekday);
        break;

      case 'ArrowDown':
        candidates = candidates.filter(
          (position) =>
            position.weekIndex === weekIndex &&
            position.weekday > weekday,
        );
        candidates.sort((a, b) => a.weekday - b.weekday);
        break;

      case 'Home':
        candidates = candidates.filter(
          (position) => position.weekday === weekday,
        );
        candidates.sort((a, b) => a.weekIndex - b.weekIndex);
        break;

      case 'End':
        candidates = candidates.filter(
          (position) => position.weekday === weekday,
        );
        candidates.sort((a, b) => b.weekIndex - a.weekIndex);
        break;

      default:
        return;
    }

    const target = candidates[0];

    if (!target) return;

    event.preventDefault();

    setFocusedDate(target.day.date);
    dayRefs.current.get(target.day.date)?.focus();
  }

  return (
    <div className="flex flex-col gap-3 text-xs text-muted-foreground">
      <p
        role="img"
        aria-label={`@${profile.user.login}: ${summary}`}
      >
        {summary}
      </p>

      <div className="flex flex-wrap gap-4">
        <span>Active days: {activeDays}</span>
        <span>Busiest day: {busiestDay}</span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="flex gap-1 w-max">
          <div
            className="flex flex-col gap-1 pr-1"
            aria-hidden="true"
          >
            <div className="h-4" />
            {weekdays.map((day, index) => (
              <span key={index} className="h-3 leading-3">
                {day}
              </span>
            ))}
          </div>

          {weeks.map((week, index) => (
            <div
              key={index}
              className="flex flex-col gap-1 w-3"
            >
              <span
                className="h-4 whitespace-nowrap text-[10px]"
                aria-hidden="true"
              >
                {months[index]}
              </span>

              {Array.from({ length: 7 }, (_, weekday) => {
                const day = week.contributionDays.find(
                  (entry) =>
                    new Date(`${entry.date}T00:00:00Z`).getUTCDay() ===
                    weekday,
                );

                if (!day) {
                  return (
                    <span
                      key={weekday}
                      className="size-3"
                      aria-hidden="true"
                    />
                  );
                }

                const description = describeContribution(day);

                return (
                  <button
                    key={day.date}
                    ref={(node) => {
                      if (node) {
                        dayRefs.current.set(day.date, node);
                      } else {
                        dayRefs.current.delete(day.date);
                      }
                    }}
                    type="button"
                    tabIndex={activeDate === day.date ? 0 : -1}
                    className={`${cellClass} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground`}
                    style={
                      day.contributionCount
                        ? { backgroundColor: day.color }
                        : undefined
                    }
                    title={description}
                    aria-label={description}
                    onMouseEnter={() => setSelectedDay(description)}
                    onFocus={() => {
                      setFocusedDate(day.date);
                      setSelectedDay(description);
                    }}
                    onClick={() => setSelectedDay(description)}
                    onKeyDown={(event) =>
                      handleKeyDown(
                        event,
                        day.date,
                        index,
                        weekday,
                      )
                    }
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p aria-live="polite" className="min-h-4">
        {selectedDay || 'Select a day to inspect its contributions.'}
      </p>

      <div
        className="flex items-center justify-end gap-1"
        aria-hidden="true"
      >
        Less
        <span className={cellClass} />

        {colors.map((color) => (
          <span
            key={color}
            className={cellClass}
            style={{ backgroundColor: color }}
          />
        ))}

        More
      </div>
    </div>
  );
}


export function ContributionHeatmap({
  userA,
  userB,
}: ContributionHeatmapProps) {
  const [windowWeeks, setWindowWeeks] =
    useState<HeatmapWindow>(16);

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label="Contribution timeframe"
        className="flex items-center justify-end gap-2"
      >
        {HEATMAP_WINDOWS.map((weeks) => (
          <button
            key={weeks}
            type="button"
            aria-pressed={windowWeeks === weeks}
            onClick={() => setWindowWeeks(weeks)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              windowWeeks === weeks
                ? 'bg-primary text-primary-foreground border-primary'
                : 'border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            {weeks}w
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {[userA, userB].map((profile, index) => (
          <div
            key={`${profile.user.login}-${index}`}
            className="min-w-0 rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6"
          >
            <h4 className="text-sm font-semibold mb-4 text-muted-foreground">
              @{profile.user.login}&apos;s Activity Heatmap
            </h4>

            <ProfileHeatmap
              key={`${profile.user.login}-${windowWeeks}`}
              profile={profile}
              windowWeeks={windowWeeks}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
