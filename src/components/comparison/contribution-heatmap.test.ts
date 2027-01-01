
// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fireEvent, render, screen } from '@testing-library/react';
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
            { date: '2026-01-05', weekday: 1, contributionCount: 1, color: '#abcdef' },
            { date: '2026-01-06', weekday: 2, contributionCount: 3, color: '#abcdef' },
            { date: '2026-01-07', weekday: 3, contributionCount: 0, color: '#abcdef' },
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

function makeKeyboardProfile() {
  const profile = makeProfile({ user: { login: 'alice' } });

  profile.contributions = makeContributions({
    contributionCalendar: {
      totalContributions: 5,
      colors: ['#abcdef'],
      weeks: [
        {
          contributionDays: [
            { date: '2026-01-04', weekday: 0, contributionCount: 1, color: '#abcdef' },
            { date: '2026-01-05', weekday: 1, contributionCount: 2, color: '#abcdef' },
            { date: '2026-01-06', weekday: 2, contributionCount: 0, color: '#abcdef' },
          ],
        },
        {
          contributionDays: [
            { date: '2026-01-11', weekday: 0, contributionCount: 1, color: '#abcdef' },
            { date: '2026-01-12', weekday: 1, contributionCount: 1, color: '#abcdef' },
          ],
        },
      ],
    },
  });

  return profile;
}

function getKeyboardCells() {
  return screen.getAllByRole('button', {
    name: /contributions? on 2026-01/,
  });
}

function getCellByLabel(label: string) {
  const cell = getKeyboardCells().find(
    (element) => element.getAttribute('aria-label') === label,
  );

  if (!cell) {
    throw new Error(`Could not find contribution cell: ${label}`);
  }

  return cell;
}

function renderKeyboardHeatmap() {
  render(
    createElement(ContributionHeatmap, {
      userA: makeKeyboardProfile(),
      userB: makeProfile(),
    }),
  );
}

it('uses roving tabindex for contribution cells', () => {
  renderKeyboardHeatmap();

  const cells = getKeyboardCells();
  const tabbableCells = cells.filter(
    (cell) => cell.getAttribute('tabindex') === '0',
  );

  expect(tabbableCells).toHaveLength(1);
  expect(
    cells.filter((cell) => cell.getAttribute('tabindex') === '-1'),
  ).toHaveLength(cells.length - 1);
});

it('moves focus to the next week with ArrowRight', () => {
  renderKeyboardHeatmap();

  const firstCell = getCellByLabel('1 contribution on 2026-01-04');
  const nextWeekCell = getCellByLabel('1 contribution on 2026-01-11');

  firstCell.focus();
  fireEvent.keyDown(firstCell, { key: 'ArrowRight' });

  expect(document.activeElement).toBe(nextWeekCell);
  expect(nextWeekCell.getAttribute('tabindex')).toBe('0');
  expect(firstCell.getAttribute('tabindex')).toBe('-1');
});

it('moves focus to the previous week with ArrowLeft', () => {
  renderKeyboardHeatmap();

  const firstCell = getCellByLabel('1 contribution on 2026-01-04');
  const nextWeekCell = getCellByLabel('1 contribution on 2026-01-11');

  nextWeekCell.focus();
  fireEvent.keyDown(nextWeekCell, { key: 'ArrowLeft' });

  expect(document.activeElement).toBe(firstCell);
});

it('moves focus vertically within the same week with ArrowDown', () => {
  renderKeyboardHeatmap();

  const monday = getCellByLabel('2 contributions on 2026-01-05');
  const tuesday = getCellByLabel('0 contributions on 2026-01-06');

  monday.focus();
  fireEvent.keyDown(monday, { key: 'ArrowDown' });

  expect(document.activeElement).toBe(tuesday);
});

it('moves focus vertically within the same week with ArrowUp', () => {
  renderKeyboardHeatmap();

  const monday = getCellByLabel('2 contributions on 2026-01-05');
  const sunday = getCellByLabel('1 contribution on 2026-01-04');

  monday.focus();
  fireEvent.keyDown(monday, { key: 'ArrowUp' });

  expect(document.activeElement).toBe(sunday);
});

it('moves focus to the first available week with Home', () => {
  renderKeyboardHeatmap();

  const firstSunday = getCellByLabel('1 contribution on 2026-01-04');
  const lastSunday = getCellByLabel('1 contribution on 2026-01-11');

  lastSunday.focus();
  fireEvent.keyDown(lastSunday, { key: 'Home' });

  expect(document.activeElement).toBe(firstSunday);
});

it('moves focus to the last available week with End', () => {
  renderKeyboardHeatmap();

  const firstSunday = getCellByLabel('1 contribution on 2026-01-04');
  const lastSunday = getCellByLabel('1 contribution on 2026-01-11');

  firstSunday.focus();
  fireEvent.keyDown(firstSunday, { key: 'End' });

  expect(document.activeElement).toBe(lastSunday);
});
