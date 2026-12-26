import { contributionNotice } from '@/utils/contribution-availability';
import { UserProfile } from '@/types/comparison';

interface ContributionHeatmapProps {
  userA: UserProfile;
  userB: UserProfile;
}

export function ContributionHeatmap({ userA, userB }: ContributionHeatmapProps) {
  const renderCalendar = (profile: UserProfile) => {
    const calendar = profile.contributions?.contributionCalendar;

    if (!calendar) {
      return (
        <div className="flex items-center justify-center h-28 border border-border/60 dark:border-white/5 rounded-xl bg-muted/60 dark:bg-white/5 text-muted-foreground text-xs p-4 text-center">
          {contributionNotice(profile) ?? 'Contribution calendar unavailable.'}
        </div>
      );
    }

    // Show the last 16 weeks to keep the heatmap compact and readable.
    const weeks = calendar.weeks.slice(-16);

    return (
      <div className="flex flex-col gap-1 w-full overflow-x-auto select-none">
        <div className="flex gap-1">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1">
              {week.contributionDays.map((day, dIdx) => {
                const isEmpty = day.contributionCount === 0 || !day.color;
                return (
                  <div
                    key={dIdx}
                    className={
                      isEmpty
                        ? 'h-3 w-3 rounded-[2px] bg-slate-200 dark:bg-slate-800'
                        : 'h-3 w-3 rounded-[2px]'
                    }
                    style={isEmpty ? undefined : { backgroundColor: day.color }}
                    title={`${day.contributionCount} contributions on ${day.date}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
        <h4 className="text-sm font-semibold mb-4 text-muted-foreground">
          @{userA.user.login}&apos;s Activity Heatmap
        </h4>
        {renderCalendar(userA)}
      </div>

      <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
        <h4 className="text-sm font-semibold mb-4 text-muted-foreground">
          @{userB.user.login}&apos;s Activity Heatmap
        </h4>
        {renderCalendar(userB)}
      </div>
    </div>
  );
}
