import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { makeContributions, makeProfile } from '@/test/factories';
import { StatsComparison } from './stats-comparison';

it('shows N/A and no winner for GraphQL metrics when one profile has no contribution data', () => {
  const userA = makeProfile({ user: { login: 'alice' }, stats: { totalContributions: 0, totalPRs: 0, totalIssues: 0, longestStreak: 0 } });
  userA.contributions = null;
  userA.contributionsAvailable = false;
  userA.contributionUnavailableReason = 'missing-token';

  const userB = makeProfile({ user: { login: 'bob' }, stats: { totalContributions: 5, totalPRs: 3, totalIssues: 2, longestStreak: 1 } });
  userB.contributions = makeContributions();
  userB.contributionsAvailable = true;

  const html = renderToStaticMarkup(
    createElement(StatsComparison, {
      result: { userA, userB, insights: [], winner: [] },
    }),
  );

  expect(html).toContain('>N/A<');
  expect(html).not.toContain('text-purple-400 font-bold');
  expect(html).toContain('>1 day<');
});
