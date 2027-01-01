import type { UserProfile } from '@/types/comparison';
import { escapeCsvField } from '@/utils/leaderboard-export';

export function exportComparisonToCSV(userA: UserProfile, userB: UserProfile): string {
  const row = (name: string, read: (profile: UserProfile) => string | number) =>
    [name, read(userA), read(userB)].map(escapeCsvField).join(',');

  return [
    row('metric', ({ user }) => user.login),
    row('followers', ({ user }) => user.followers),
    row('repos', ({ user }) => user.public_repos),
    row('stars', ({ stats }) => stats.totalStars),
    row('commits', ({ contributions }) => contributions?.totalCommitContributions ?? 'N/A'),
    // Without contribution data stats.totalContributions is 0, but nothing was measured.
    row('contributions', ({ contributions, stats }) => (contributions ? stats.totalContributions : 'N/A')),
  ].join('\r\n');
}
