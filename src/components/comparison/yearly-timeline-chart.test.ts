import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeProfile, makeRepo } from '@/test/factories';
import { YearlyTimelineChart } from './yearly-timeline-chart';

describe('YearlyTimelineChart', () => {
  it('renders an empty state when no valid timeline data exists', () => {
    const profile = makeProfile({ user: { login: 'emptyuser' }, repos: [] });
    const html = renderToStaticMarkup(createElement(YearlyTimelineChart, { profiles: [profile] }));
    expect(html).toContain('Yearly Repository &amp; Star Timeline');
    expect(html).toContain('No timeline data available');
  });

  it('renders a loading state when loading is true', () => {
    const html = renderToStaticMarkup(
      createElement(YearlyTimelineChart, { profiles: [], loading: true }),
    );
    expect(html).toContain('aria-busy="true"');
  });

  it('renders single-user chart with truncation caveat when reposTruncated is true', () => {
    const profile = makeProfile({
      user: { login: 'alice' },
      stats: {
        reposTruncated: true,
        yearlyTimeline: [
          { year: 2022, reposCreated: 2, cumulativeRepos: 2, starsEarned: 15 },
          { year: 2024, reposCreated: 1, cumulativeRepos: 3, starsEarned: 8 },
        ],
      },
    });
    const html = renderToStaticMarkup(createElement(YearlyTimelineChart, { profiles: [profile] }));
    expect(html).toContain('Yearly Repository &amp; Star Timeline');
    expect(html).toContain('truncated repository data');
    expect(html).toContain('@alice');
    expect(html).not.toContain('No timeline data available');
  });

  it('renders multi-user comparison chart and truncation notice for affected user', () => {
    const userA = makeProfile({
      user: { login: 'alice' },
      repos: [makeRepo({ created_at: '2022-01-01T00:00:00Z', stargazers_count: 10 })],
      stats: { reposTruncated: false },
    });
    const userB = makeProfile({
      user: { login: 'bob' },
      repos: [makeRepo({ created_at: '2023-06-01T00:00:00Z', stargazers_count: 25 })],
      stats: { reposTruncated: true },
    });

    const html = renderToStaticMarkup(
      createElement(YearlyTimelineChart, { profiles: [userA, userB] }),
    );
    expect(html).toContain('Yearly Repository &amp; Star Timeline');
    expect(html).toContain('truncated repository data');
    expect(html).toContain('@bob');
    expect(html).not.toContain('No timeline data available');
  });
});
