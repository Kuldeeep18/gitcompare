import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import { calculateDeveloperScore } from '@/utils/calculations';
import { RadarChart } from './radar-chart';

it('shows both overall developer scores and a missing-contribution caveat', () => {
  const userA = makeProfile({ user: { login: 'alice' }, stats: { totalStars: 40 } });
  const userB = makeProfile({ user: { login: 'bob' } });
  userA.contributionsAvailable = false;
  userA.contributionUnavailableReason = 'missing-token';

  const html = renderToStaticMarkup(createElement(RadarChart, { userA, userB }));
  const scoreA = calculateDeveloperScore(userA).overall;
  const scoreB = calculateDeveloperScore(userB).overall;

  expect(html).toContain(`@alice`);
  expect(html).toContain(`${scoreA}/100`);
  expect(html).toContain(`@bob`);
  expect(html).toContain(`${scoreB}/100`);
  expect(html).toContain('Contribution stats are incomplete');
});
