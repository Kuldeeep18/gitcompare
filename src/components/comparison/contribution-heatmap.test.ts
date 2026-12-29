import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { makeContributions, makeProfile } from '@/test/factories';
import { ContributionHeatmap } from './contribution-heatmap';

it('summarizes only visible weeks and skips the legend for missing calendars', () => {
  const userA = makeProfile({ user: { login: 'alice' } });
  userA.contributions = makeContributions({
    contributionCalendar: {
      totalContributions: 17,
      colors: ['#abcdef'],
      weeks: Array.from({ length: 17 }, (_, index) => ({
        contributionDays: [{
          date: new Date(Date.UTC(2026, 0, 1 + index * 7)).toISOString().slice(0, 10),
          weekday: 4,
          contributionCount: 1,
          color: '#abcdef',
        }],
      })),
    },
  });

  const html = renderToStaticMarkup(
    createElement(ContributionHeatmap, { userA, userB: makeProfile() }),
  );

  expect(html).toContain('>Last 16 weeks · 16 contributions</p>');
  expect(html).toContain('aria-label="@alice: Last 16 weeks · 16 contributions"');
  expect(html.match(/role="img"/g)).toHaveLength(1);
  expect(html).not.toContain('2026-01-01');
  expect(html.match(/Less/g)).toHaveLength(1);
  expect(html).toMatch(/Less.*#abcdef.*More/);
});

it('renders all timeframe options with 16 weeks selected by default', () => {
  const html = renderToStaticMarkup(
    createElement(ContributionHeatmap, {
      userA: makeProfile(),
      userB: makeProfile(),
    }),
  );

  expect(html).toContain('aria-label="Contribution timeframe"');
  expect(html).toMatch(/aria-pressed="true"[^>]*>16w<\/button>/);
  expect(html).toMatch(/aria-pressed="false"[^>]*>26w<\/button>/);
  expect(html).toMatch(/aria-pressed="false"[^>]*>52w<\/button>/);
});

it('renders accessible contribution cells and calendar labels', () => {
  const userA = makeProfile({ user: { login: 'alice' } });

  userA.contributions = makeContributions({
    contributionCalendar: {
      totalContributions: 4,
      colors: ['#abcdef'],
      weeks: [
        {
          contributionDays: [
            {
              date: '2026-01-05',
              weekday: 1,
              contributionCount: 1,
              color: '#abcdef',
            },
            {
              date: '2026-01-06',
              weekday: 2,
              contributionCount: 3,
              color: '#abcdef',
            },
            {
              date: '2026-01-07',
              weekday: 3,
              contributionCount: 0,
              color: '#abcdef',
            },
          ],
        },
      ],
    },
  });

  const html = renderToStaticMarkup(
    createElement(ContributionHeatmap, {
      userA,
      userB: makeProfile(),
    }),
  );

  expect(html).toContain('aria-label="1 contribution on 2026-01-05"');
  expect(html).toContain('aria-label="3 contributions on 2026-01-06"');
  expect(html).toContain('aria-label="0 contributions on 2026-01-07"');
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain('>Jan</span>');
  expect(html).toContain('>Mon</span>');
  expect(html).toContain('>Wed</span>');
  expect(html).toContain('>Fri</span>');
  expect(html).toContain('Active days: 2');
  expect(html).toContain('Busiest day: 3');
});
