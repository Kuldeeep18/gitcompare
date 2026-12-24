import { describe, expect, it } from 'vitest';

import { makeProfile } from '@/test/factories';
import type { ComparisonResult, UserProfile } from '@/types/comparison';
import {
  formatComparisonJSON,
  formatComparisonMarkdown,
} from './comparison-export.mjs';

function fixture(): ComparisonResult {
  const profile = (login: string): UserProfile => {
    const base = makeProfile({
      user: {
        login,
        public_repos: 3,
        followers: 0,
        following: 2,
        email: 'private@example.com',
      },
      stats: {
        totalStars: 5,
        totalForks: 0,
        totalWatchers: 1,
        avgStarsPerRepo: 2,
        accountAgeDays: 10,
        totalContributions: 0,
      },
      languages: [{ name: 'C++', bytes: 12, percentage: 100, color: '#f34b7d' }],
    });
    // Private fields must never leak into the exported report.
    const user = { ...base.user, token: 'secret' };
    return { ...base, user };
  };

  return {
    userA: profile('alice'),
    userB: profile('bob'),
    insights: [
      {
        title: 'A|B',
        description: '<script>\nUnicode café',
        winner: 'A',
        icon: 'star',
      },
    ],
    winner: [{ category: 'Stars', winner: 'alice' }],
  };
}

describe('comparison export', () => {
  it('JSON is deterministic and excludes private fields', () => {
    const input = fixture();
    const output = formatComparisonJSON(input);
    const parsed = JSON.parse(output);
    expect(parsed.userA.login).toBe('alice');
    expect(parsed.userA.followers).toBe(0);
    expect(parsed.userA.stats.totalContributions).toBeNull();
    expect(parsed.userA.languages[0].name).toBe('C++');
    expect(output).not.toMatch(/private@example|secret/);
    expect(output).toBe(formatComparisonJSON(input));
  });

  it('Markdown escapes table delimiters and HTML and preserves Unicode', () => {
    const output = formatComparisonMarkdown(fixture());
    expect(output).toContain('| Profile | Language | Repos | Percentage |');
    expect(output).toContain('| alice | C++ | 12 | 100 |');
    expect(output).toContain('A\\|B');
    expect(output).toContain('&lt;script&gt; Unicode café');
    expect(output).toContain('| followers | 0 | 0 |');
    expect(output).toContain('| totalContributions | N/A | N/A |');
    expect(output).toContain('## Category winners');
  });
});
