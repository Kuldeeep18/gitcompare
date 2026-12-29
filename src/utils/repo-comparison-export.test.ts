import { describe, expect, it } from 'vitest';
import type { RepoDetails } from '@/components/comparison/repo-summary-card';
import {
  formatRepoComparisonJSON, formatRepoComparisonMarkdown, repoComparisonExportFilename,
} from './repo-comparison-export';

const repo = (fullName: string, extra: Partial<RepoDetails> = {}): RepoDetails => ({
  name: fullName.split('/')[1],
  full_name: fullName,
  description: null,
  stargazers_count: 10,
  forks_count: 2,
  watchers_count: 10,
  subscribers_count: 3,
  open_issues_count: 1,
  size: 2048,
  language: 'TypeScript',
  contributorCount: 4,
  languageBreakdown: { TypeScript: 75, CSS: 25 },
  ...extra,
});

describe('repository comparison export', () => {
  it('writes the same JSON for the same input, with health and language shares', () => {
    const a = repo('octo/one', {
      license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' },
      topics: ['cli'],
      topContributors: [{ login: 'asha', avatar_url: 'x', contributions: 7 }],
    });
    const b = repo('octo/two');
    const json = formatRepoComparisonJSON(a, b);
    expect(formatRepoComparisonJSON(a, b)).toBe(json);
    const report = JSON.parse(json);
    expect(report.schemaVersion).toBe(1);
    expect(report.repoA.metrics.watchers).toBe(3);
    expect(report.repoA.health.license.spdxId).toBe('MIT');
    expect(report.repoA.health.topics).toEqual(['cli']);
    expect(report.repoA.languages).toEqual([
      { name: 'TypeScript', bytes: 75, percentage: 75 },
      { name: 'CSS', bytes: 25, percentage: 25 },
    ]);
    expect(report.repoA.topContributors).toEqual([{ login: 'asha', contributions: 7 }]);
    expect(report.repoB.health.license).toBeNull();
  });

  it('lists every language instead of grouping the smaller ones', () => {
    const many = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((n) => [n, 1]));
    const report = JSON.parse(formatRepoComparisonJSON(repo('o/a', { languageBreakdown: many }), repo('o/b')));
    expect(report.repoA.languages).toHaveLength(8);
  });

  it('escapes Markdown delimiters and HTML, and keeps each cell on one line', () => {
    const markdown = formatRepoComparisonMarkdown(
      repo('octo/one', { description: 'a | b <script>\nnext_line [x]' }),
      repo('octo/two'),
    );
    expect(markdown).toContain('| Description | a \\| b &lt;script&gt; next\\_line \\[x\\] | N/A |');
    expect(markdown).not.toContain('<script>');
    expect(markdown).toContain('| License | No license | No license |');
    expect(markdown).toContain('| octo/one | TypeScript | 75 | 75 |');
  });

  it('builds a safe file name', () => {
    const name = repoComparisonExportFilename('octo/one', '../two', 'json');
    expect(name).toMatch(/^gitcompare-.+-vs-.+\.json$/);
    expect(name).not.toContain('/');
  });
});
