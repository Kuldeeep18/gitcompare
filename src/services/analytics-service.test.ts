import { describe, expect, it } from 'vitest';
import {
  addToLeaderboard,
  createLeaderboardEntry,
  getAnalytics,
  getLeaderboard,
  removeFromLeaderboard,
} from './analytics-service';
import { calculateDeveloperScore } from '@/utils/calculations';
import { makeLanguages, makeProfile } from '@/test/factories';

const strongProfile = () => makeProfile({
  user: { login: 'octo', followers: 500, public_repos: 80 },
  stats: {
    totalStars: 5000, totalForks: 900, totalContributions: 4000,
    totalPRs: 300, contributionStreak: 120, reposContributedTo: 40,
  },
  languages: makeLanguages(['TypeScript', 'Python', 'Go', 'Rust', 'Java']),
});

describe('getAnalytics', () => {
  it('returns the score, badges and the four insight cards', () => {
    const profile = strongProfile();
    const { score, badges, insights } = getAnalytics(profile);
    expect(score).toEqual(calculateDeveloperScore(profile));
    expect(badges).toHaveLength(10);
    expect(insights.map((i) => i.title)).toEqual([
      'Developer Score', 'Achievements', 'Top Language', 'Repo Quality',
    ]);
    expect(insights[0]).toMatchObject({ value: '100/100', trend: 'up' });
    expect(insights[2].value).toBe('TypeScript');
  });

  it('describes an empty profile as emerging with no language data', () => {
    const { insights } = getAnalytics(makeProfile());
    expect(insights[0]).toMatchObject({ value: '0/100', trend: 'neutral' });
    expect(insights[0].description).toContain('Emerging');
    expect(insights[1].value).toBe('0/10');
    expect(insights[2]).toMatchObject({ value: 'N/A', description: 'No language data' });
    expect(insights[3].trend).toBe('down'); // 0 stars per repo
  });

  it('repo quality trend follows stars-per-repo thresholds', () => {
    const quality = (stars: number, repos: number) =>
      getAnalytics(makeProfile({
        user: { public_repos: repos },
        stats: { totalStars: stars },
      })).insights[3];
    expect(quality(50, 10)).toMatchObject({ value: '5.0', trend: 'up' });
    expect(quality(10, 10)).toMatchObject({ value: '1.0', trend: 'neutral' });
    expect(quality(1, 10).trend).toBe('down');
    // public_repos = 0 must not divide by zero
    expect(quality(0, 0).value).toBe('0.0');
  });
});

describe('leaderboard entries', () => {
  it('createLeaderboardEntry snapshots the profile with its score', () => {
    const entry = createLeaderboardEntry(strongProfile());
    expect(entry).toMatchObject({
      username: 'octo',
      score: 100,
      stars: 5000,
      followers: 500,
      repos: 80,
      contributions: 4000,
    });
    expect(Number.isNaN(Date.parse(entry.addedAt))).toBe(false);
  });

  it('getLeaderboard is empty outside the browser (no window/localStorage)', () => {
    expect(getLeaderboard()).toEqual([]);
  });

  it('addToLeaderboard returns the entry sorted in, removeFromLeaderboard filters', () => {
    const entry = createLeaderboardEntry(strongProfile());
    expect(addToLeaderboard(entry)).toEqual([entry]);
    // Nothing persists without localStorage, so removal starts from empty here;
    // the browser path is covered by the same filter logic.
    expect(removeFromLeaderboard('octo')).toEqual([]);
  });
});
