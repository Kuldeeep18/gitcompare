import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  RepoSummaryCard,
  RepoBreakdownPanels,
  type RepoDetails,
  type RepoContributor,
} from './repo-summary-card';

function makeRepo(overrides: Partial<RepoDetails> = {}): RepoDetails {
  return {
    name: 'repo',
    full_name: 'octo/repo',
    html_url: 'https://github.com/octo/repo',
    description: 'A sample repository',
    stargazers_count: 1500,
    forks_count: 30,
    watchers_count: 20,
    open_issues_count: 4,
    size: 2048,
    language: 'TypeScript',
    contributorCount: 6,
    languageBreakdown: {},
    ...overrides,
  };
}

function makeContributor(
  overrides: Partial<RepoContributor> = {},
): RepoContributor {
  return {
    login: 'octocat',
    avatar_url: 'https://avatars.githubusercontent.com/u/583231?v=4',
    contributions: 42,
    html_url: 'https://github.com/octocat',
    ...overrides,
  };
}
describe('RepoSummaryCard', () => {
  const render = (repo: RepoDetails, accent: 'indigo' | 'purple' = 'indigo') =>
    renderToStaticMarkup(
      createElement(RepoSummaryCard, { repo, accent }),
    );

  it('renders the repository name, full name and description', () => {
    const html = render(makeRepo());

    expect(html).toContain('repo</span>');
    expect(html).toContain('octo/repo</a>');
    expect(html).toContain('A sample repository');
  });

  it.each([null, ''])(
    'omits the description when it is %j',
    (description) => {
      const html = render(makeRepo({ description }));

      expect(html).not.toContain('A sample repository');
      expect(html).not.toContain('line-clamp-3');
    },
  );

  it.each([
    'https://github.com/octo/repo',
    'http://github.com/octo/repo',
  ])('renders valid external repository links: %s', (html_url) => {
    const html = render(makeRepo({ html_url }));

    expect(html.match(/<a\b/g)).toHaveLength(2);
    expect(html.split(`href="${html_url}"`)).toHaveLength(3);
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,unsafe',
    'ftp://example.com/repo',
    'not-a-url',
    '/octo/repo',
    '',
    undefined,
  ])('renders plain text instead of an unsafe or missing URL: %j', (html_url) => {
    const html = render(makeRepo({ html_url }));

    expect(html).not.toMatch(/<a\b/);
    expect(html).toMatch(/<h2\b[^>]*>repo<\/h2>/);
    expect(html).toContain('octo/repo</p>');
  });

  it('prefers subscribers_count over watchers_count', () => {
    const html = render(
      makeRepo({
        subscribers_count: 8,
        watchers_count: 20,
      }),
    );

    expect(html).toContain('aria-label="Watchers: 8"');
    expect(html).toContain('8 watchers</span>');
    expect(html).not.toContain('20 watchers</span>');
  });

  it('falls back to watchers_count when subscribers_count is missing', () => {
    const html = render(
      makeRepo({
        subscribers_count: undefined,
        watchers_count: 20,
      }),
    );

    expect(html).toContain('aria-label="Watchers: 20"');
    expect(html).toContain('20 watchers</span>');
  });

  it('preserves zero subscribers instead of falling back to watchers_count', () => {
    const html = render(
      makeRepo({
        subscribers_count: 0,
        watchers_count: 20,
      }),
    );

    expect(html).toContain('aria-label="Watchers: 0"');
    expect(html).toContain('0 watchers</span>');
    expect(html).not.toContain('20 watchers</span>');
  });

  it.each([null, ''])(
    'renders None when the primary language is %j',
    (language) => {
      const html = render(makeRepo({ language }));

      expect(html).toContain('aria-label="Primary Language: None"');
      expect(html).toContain('Primary Language: None</span>');
    },
  );

  it('renders repository health badges using raw repository metadata', () => {
    const html = render(
      makeRepo({
        archived: true,
        fork: true,
        default_branch: 'develop',
        license: {
          key: 'mit',
          name: 'MIT License',
          spdx_id: 'MIT',
        },
      }),
    );

    expect(html).toContain('aria-label="Repository health badges"');
    expect(html).toContain('Archived</li>');
    expect(html).toContain('Fork</li>');
    expect(html).toContain('develop</li>');
    expect(html).toContain('MIT</li>');
  });
});
describe('RepoBreakdownPanels', () => {
  const render = (repoA: RepoDetails, repoB: RepoDetails) =>
    renderToStaticMarkup(
      createElement(RepoBreakdownPanels, { repoA, repoB }),
    );

  const repoA = makeRepo({
    name: 'frontend',
    full_name: 'octo/frontend',
  });

  const repoB = makeRepo({
    name: 'backend',
    full_name: 'octo/backend',
  });

  it('renders language and contributor headings for both repositories', () => {
    const html = render(repoA, repoB);

    expect(html).toContain('Languages · octo/frontend');
    expect(html).toContain('Languages · octo/backend');
    expect(html).toContain('Top Contributors · octo/frontend');
    expect(html).toContain('Top Contributors · octo/backend');
  });

  it('renders empty language breakdown states for both repositories', () => {
    const html = render(repoA, repoB);

    expect(
      html.match(/No language breakdown available\./g),
    ).toHaveLength(2);
  });

  it('renders empty contributor states when contributor data is missing', () => {
    const html = render(repoA, repoB);

    expect(
      html.match(/No contributor data available\./g),
    ).toHaveLength(2);
  });

  it('renders empty contributor states for explicitly empty arrays', () => {
    const html = render(
      { ...repoA, topContributors: [] },
      { ...repoB, topContributors: [] },
    );

    expect(
      html.match(/No contributor data available\./g),
    ).toHaveLength(2);
  });

  it('renders language percentages for populated language breakdowns', () => {
    const html = render(
      {
        ...repoA,
        languageBreakdown: {
          TypeScript: 750,
          JavaScript: 250,
        },
      },
      repoB,
    );

    expect(html).toContain('title="TypeScript: 75%"');
    expect(html).toContain('title="JavaScript: 25%"');
    expect(html).toContain('TypeScript</span>');
    expect(html).toContain('JavaScript</span>');
    expect(
      html.match(/No language breakdown available\./g),
    ).toHaveLength(1);
  });

  it('renders contributor names, avatars and contribution counts', () => {
    const html = render(
      {
        ...repoA,
        topContributors: [makeContributor()],
      },
      repoB,
    );

    expect(html).toContain('octocat</span>');
    expect(html).toContain('alt="octocat"');
    expect(html).toContain('42</span>');
    expect(html).toContain('href="https://github.com/octocat"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(
      html.match(/No contributor data available\./g),
    ).toHaveLength(1);
  });

  it('renders initials instead of an unsafe contributor avatar URL', () => {
    const html = render(
      {
        ...repoA,
        topContributors: [
          makeContributor({
            login: 'octocat',
            avatar_url: 'javascript:alert(1)',
          }),
        ],
      },
      repoB,
    );

    expect(html).toContain('aria-label="octocat"');
    expect(html).toContain('OC');
    expect(html).not.toContain('javascript:');
  });

  it('generates a GitHub profile link when the contributor URL is missing', () => {
    const html = render(
      {
        ...repoA,
        topContributors: [
          makeContributor({
            login: 'hubot',
            html_url: undefined,
          }),
        ],
      },
      repoB,
    );

    expect(html).toContain('href="https://github.com/hubot"');
    expect(html).toContain('hubot</span>');
  });

  it('renders contributor information without an unsafe profile link', () => {
    const html = render(
      {
        ...repoA,
        topContributors: [
          makeContributor({
            html_url: 'javascript:alert(1)',
          }),
        ],
      },
      repoB,
    );

    expect(html).toContain('octocat</span>');
    expect(html).toContain('alt="octocat"');
    expect(html).toContain('42</span>');
    expect(html).not.toMatch(/<a\b/);
  });

  it('limits the displayed contributors to the first six', () => {
    const contributors = Array.from(
      { length: 8 },
      (_, index) =>
        makeContributor({
          login: `contributor-${index + 1}`,
          html_url: undefined,
        }),
    );

    const html = render(
      {
        ...repoA,
        topContributors: contributors,
      },
      repoB,
    );

    for (const contributor of contributors.slice(0, 6)) {
      expect(html).toContain(`alt="${contributor.login}"`);
    }

    expect(html).not.toContain('contributor-7');
    expect(html).not.toContain('contributor-8');
    expect(html.match(/<img\b/g)).toHaveLength(6);
  });

  it('renders populated breakdowns for both repositories independently', () => {
    const html = render(
      {
        ...repoA,
        languageBreakdown: { TypeScript: 100 },
        topContributors: [
          makeContributor({
            login: 'alice',
            html_url: undefined,
          }),
        ],
      },
      {
        ...repoB,
        languageBreakdown: { Python: 100 },
        topContributors: [
          makeContributor({
            login: 'bob',
            html_url: undefined,
          }),
        ],
      },
    );

    expect(html).toContain('title="TypeScript: 100%"');
    expect(html).toContain('title="Python: 100%"');
    expect(html).toContain('alice</span>');
    expect(html).toContain('bob</span>');
    expect(html).not.toContain('No language breakdown available.');
    expect(html).not.toContain('No contributor data available.');
  });
});

describe('RepoSummaryCard activity and homepage', () => {
  const render = (overrides: Partial<RepoDetails>) =>
    renderToStaticMarkup(createElement(RepoSummaryCard, { repo: makeRepo(overrides), accent: 'indigo' }));

  it('shows the relative time of the last push', () => {
    const pushedAt = new Date(Date.now() - 3 * 86_400_000 - 60_000).toISOString();
    const html = render({ pushed_at: pushedAt });
    expect(html).toContain('Last push');
    expect(html).toContain('3d ago');
  });

  it('links to a safe homepage', () => {
    const html = render({ homepage: 'https://docs.example.com/start' });
    expect(html).toContain('href="https://docs.example.com/start"');
    expect(html).toContain('>docs.example.com</span>');
  });

  it('hides unsafe homepages and invalid push dates', () => {
    const html = render({ homepage: 'javascript:alert(1)', pushed_at: 'soon' });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Last push');
  });
});
