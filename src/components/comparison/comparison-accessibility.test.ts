import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import { ComparisonStatus } from './comparison-status';
import { ProfileCard } from './profile-card';
import { RepoSummaryCard, type RepoDetails } from './repo-summary-card';
import { StatsComparison } from './stats-comparison';

const userA = makeProfile({ user: { login: 'octo', public_repos: 45, followers: 1500 }, stats: { longestStreak: 7 } });
const userB = makeProfile({ user: { login: 'hubot', public_repos: 12, followers: 20 }, stats: { longestStreak: 3 } });

const repo: RepoDetails = {
  name: 'repo',
  full_name: 'octo/repo',
  description: null,
  stargazers_count: 1500,
  forks_count: 30,
  watchers_count: 20,
  subscribers_count: 8,
  open_issues_count: 4,
  size: 2048,
  language: 'TypeScript',
  contributorCount: 6,
  languageBreakdown: {},
};

/** Counts the metrics that can be reached with Tab and those reached with arrow keys. */
function tabStops(html: string) {
  return {
    tab: html.match(/tabindex="0"/gi)?.length ?? 0,
    arrows: html.match(/tabindex="-1"/gi)?.length ?? 0,
  };
}

describe('ComparisonStatus', () => {
  const render = (props: Parameters<typeof ComparisonStatus>[0]) =>
    renderToStaticMarkup(createElement(ComparisonStatus, props));

  it('stays in the page as an empty polite live region before anything loads', () => {
    const html = render({ loading: false, error: null, names: null });
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('></div>');
  });

  it('announces loading, loaded and failed comparisons', () => {
    expect(render({ loading: true, error: null, names: null })).toContain('Loading comparison results.');
    expect(render({ loading: false, error: null, names: ['octo', 'hubot'] })).toContain(
      'Comparison results loaded for octo and hubot.',
    );
    expect(render({ loading: false, error: 'User not found', names: null })).toContain(
      'Comparison failed: User not found',
    );
  });
});

describe('comparison card metrics', () => {
  it('describes profile metrics and makes them one Tab stop', () => {
    const html = renderToStaticMarkup(createElement(ProfileCard, { profile: userA, position: 'left' }));
    expect(html).toContain('aria-label="octo metrics"');
    expect(html).toContain('aria-label="Public Repositories: 45"');
    expect(html).toContain('aria-label="Followers: 1500"');
    expect(html).toContain('aria-label="Total Stars: 0"');
    expect(tabStops(html)).toEqual({ tab: 1, arrows: 2 });
  });

  it('describes repository metrics and makes them one Tab stop', () => {
    const html = renderToStaticMarkup(createElement(RepoSummaryCard, { repo, accent: 'indigo' }));
    expect(html).toContain('aria-label="octo/repo metrics"');
    for (const label of [
      'Stars: 1.5K',
      'Forks: 30',
      'Watchers: 8',
      'Open Issues: 4',
      'Contributors: 6',
      'Primary Language: TypeScript',
    ]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toMatch(/aria-label="Size: [^"]+"/);
    expect(tabStops(html)).toEqual({ tab: 1, arrows: 6 });
  });

  it('names the user behind each head-to-head value', () => {
    const html = renderToStaticMarkup(
      createElement(StatsComparison, { result: {
        userA: { ...userA, contributionsAvailable: true },
        userB: { ...userB, contributionsAvailable: true },
        insights: [],
        winner: [],
      } }),
    );
    expect(html).toContain('aria-label="octo Public Repositories: 45"');
    expect(html).toContain('aria-label="hubot Public Repositories: 12"');
    expect(html).toContain('aria-label="Max Streak: octo 7 days, hubot 3 days. ');
    expect(tabStops(html)).toEqual({ tab: 1, arrows: 7 });
  });
});
