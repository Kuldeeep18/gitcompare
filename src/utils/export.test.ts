import { describe, expect, it } from 'vitest';

import { makeContributions, makeProfile } from '@/test/factories';
import type { UserProfile } from '@/types/comparison';
import { exportComparisonToCSV } from './export';

const alice: UserProfile = {
  ...makeProfile({
    user: { login: 'alice', followers: 1200, public_repos: 34 },
    stats: { totalStars: 560, totalContributions: 789 },
  }),
  contributions: makeContributions({ totalCommitContributions: 450 }),
};

const bob: UserProfile = {
  ...makeProfile({
    user: { login: 'bob', followers: 7, public_repos: 8 },
    stats: { totalStars: 9, totalContributions: 11 },
  }),
  contributions: makeContributions({ totalCommitContributions: 10 }),
};

function withLogin(login: string): UserProfile {
  return { ...alice, user: { ...alice.user, login } };
}

describe('exportComparisonToCSV', () => {
  it('writes one row per metric and one column per user', () => {
    expect(exportComparisonToCSV(alice, bob)).toBe(
      [
        'metric,alice,bob',
        'followers,1200,7',
        'repos,34,8',
        'stars,560,9',
        'commits,450,10',
        'contributions,789,11',
      ].join('\r\n'),
    );
  });

  it('writes N/A for commits and contributions that were not measured', () => {
    const unmeasured: UserProfile = {
      ...makeProfile({ user: { login: 'bob', followers: 7, public_repos: 8 }, stats: { totalStars: 9 } }),
      contributionsAvailable: false,
      contributionUnavailableReason: 'missing-token',
    };

    expect(exportComparisonToCSV(alice, unmeasured)).toBe(
      [
        'metric,alice,bob',
        'followers,1200,7',
        'repos,34,8',
        'stars,560,9',
        'commits,450,N/A',
        'contributions,789,N/A',
      ].join('\r\n'),
    );
  });

  it('keeps a measured zero as 0', () => {
    const idle: UserProfile = { ...makeProfile(), contributions: makeContributions() };
    const lines = exportComparisonToCSV(idle, bob).split('\r\n');

    expect(lines).toContain('commits,0,10');
    expect(lines).toContain('contributions,0,11');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)'])('does not let the login %s start a formula', (login) => {
    expect(exportComparisonToCSV(withLogin(login), bob).split('\r\n')[0]).toBe(`metric,'${login},bob`);
    expect(exportComparisonToCSV(bob, withLogin(login)).split('\r\n')[0]).toBe(`metric,bob,'${login}`);
  });

  it('quotes a login that contains commas and quotes', () => {
    const [header] = exportComparisonToCSV(withLogin('=HYPERLINK("https://evil.test","click")'), bob).split('\r\n');

    expect(header).toBe('metric,"\'=HYPERLINK(""https://evil.test"",""click"")",bob');
  });
});
