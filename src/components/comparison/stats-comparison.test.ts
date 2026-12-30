import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeContributions, makeProfile } from '@/test/factories';
import type { UserProfile } from '@/types/comparison';
import { StatsComparison } from './stats-comparison';

const measured = {
  ...makeProfile({ user: { login: 'octo', followers: 10 }, stats: { longestStreak: 1, totalContributions: 8, totalPRs: 2 } }),
  contributions: makeContributions(),
};
const missing = {
  ...makeProfile({ user: { login: 'hubot', followers: 1 } }),
  contributionsAvailable: false,
};

function render(userA: UserProfile, userB: UserProfile) {
  const result = { userA, userB, insights: [], winner: [] };
  return renderToStaticMarkup(createElement(StatsComparison, { result }));
}

describe('StatsComparison', () => {
  it('keeps measured values, including zero, but never rewards missing data', () => {
    for (const html of [render(measured, missing), render(missing, measured)]) {
      expect(html).toContain('octo Max Streak: 1 day"');
      expect(html).toContain('octo Issues Created: 0"');
      expect(html).toContain('octo Followers: 10"');
      for (const label of ['Contributions', 'Max Streak', 'Pull Requests', 'Issues Created']) {
        const row = html.split('class="space-y-2"').find(part => part.includes(`hubot ${label}: N/A`));
        expect(row).toContain('>N/A</span>');
        expect(row).not.toContain('font-bold');
        expect(row?.match(/width:50%/g)).toHaveLength(2);
      }
    }
  });

  it('uses null as the fallback and respects an explicit unavailable flag', () => {
    const html = render({ ...measured, contributionsAvailable: false }, makeProfile({ user: { login: 'bot' } }));
    expect(html).toContain('Max Streak: octo N/A, bot N/A.');
    expect(html.match(/>N\/A<\/span>/g)).toHaveLength(8);
  });

  it('compares measured streaks and preserves plural days', () => {
    const other = { ...missing, contributionsAvailable: true, stats: { ...missing.stats, longestStreak: 3 } };
    const html = render(measured, other);
    expect(html).toContain('Max Streak: octo 1 day, hubot 3 days.');
    expect(html).toContain('text-purple-400 font-bold">3 days');
    expect(html).toContain('width:75%');
  });

  it('shows N/A and no winner for GraphQL metrics when one profile has no contribution data', () => {
    const userA = makeProfile({ user: { login: 'alice' }, stats: { totalContributions: 0, totalPRs: 0, totalIssues: 0, longestStreak: 0 } });
    userA.contributions = null;
    userA.contributionsAvailable = false;
    userA.contributionUnavailableReason = 'missing-token';

    const userB = makeProfile({ user: { login: 'bob' }, stats: { totalContributions: 5, totalPRs: 3, totalIssues: 2, longestStreak: 1 } });
    userB.contributions = makeContributions();
    userB.contributionsAvailable = true;

    const html = render(userA, userB);

    expect(html).toContain('>N/A<');
    expect(html).not.toContain('text-purple-400 font-bold');
    expect(html).toContain('>1 day<');
  });
});
