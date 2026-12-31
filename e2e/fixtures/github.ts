import type { RepoDetails } from '@/components/comparison/repo-summary-card';
import type { RepoHealth } from '@/lib/repo-health';
import type {
  ComparisonInsight,
  ComparisonResult,
  UserProfile,
  UserStats,
} from '@/types/comparison';
import type {
  ContributionsCollection,
  ContributionWeek,
  GitHubRepo,
  GitHubUser,
  LanguageBreakdown,
} from '@/types/github';

export function createAvatarDataUri(label: string, backgroundHex: string): string {
  const safeLabel = label.slice(0, 2).toUpperCase();
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">',
    `<rect width="96" height="96" rx="48" fill="${backgroundHex}"/>`,
    `<text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="34" font-weight="700">${safeLabel}</text>`,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createContributionWeeks(seed: number): ContributionWeek[] {
  const weeks: ContributionWeek[] = [];
  const start = new Date('2026-01-04T00:00:00Z');
  const palette = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'] as const;

  for (let weekIndex = 0; weekIndex < 12; weekIndex += 1) {
    const contributionDays = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const dayDate = new Date(start);
      dayDate.setUTCDate(start.getUTCDate() + weekIndex * 7 + weekday);
      const count = ((weekIndex + weekday + seed) % 4) + 1;
      const color = palette[Math.min(count, palette.length - 1)];
      contributionDays.push({
        contributionCount: count,
        date: dayDate.toISOString().slice(0, 10),
        weekday,
        color,
      });
    }
    weeks.push({ contributionDays });
  }

  return weeks;
}

export interface CreateUserProfileOptions {
  login: string;
  name: string;
  avatarLabel: string;
  avatarColor: string;
  seed: number;
  followers: number;
  following: number;
  publicRepos: number;
  totalStars: number;
  totalForks: number;
  totalContributions: number;
  longestStreak: number;
  contributionStreak: number;
  totalPRs: number;
  totalIssues: number;
  languages: LanguageBreakdown[];
}

export function createUserProfile(options: CreateUserProfileOptions): UserProfile {
  const {
    login,
    name,
    avatarLabel,
    avatarColor,
    seed,
    followers,
    following,
    publicRepos,
    totalStars,
    totalForks,
    totalContributions,
    longestStreak,
    contributionStreak,
    totalPRs,
    totalIssues,
    languages,
  } = options;

  const avatarUrl = createAvatarDataUri(avatarLabel, avatarColor);

  const user: GitHubUser = {
    login,
    id: 10_000 + seed,
    avatar_url: avatarUrl,
    html_url: `https://github.com/${login}`,
    name,
    company: 'GitCompare Fixture Org',
    blog: `https://${login}.example.dev`,
    location: 'Remote',
    email: null,
    bio: `Deterministic fixture profile for ${name}.`,
    twitter_username: login,
    public_repos: publicRepos,
    public_gists: 4 + seed,
    followers,
    following,
    created_at: `201${Math.min(9, 7 + seed)}-04-15T00:00:00Z`,
    updated_at: '2026-12-15T00:00:00Z',
  };

  const primaryLanguage = languages[0]?.name ?? 'TypeScript';
  const secondaryLanguage = languages[1]?.name ?? 'JavaScript';
  const primaryStars = Math.round(totalStars * 0.65);
  const secondaryStars = Math.max(1, totalStars - primaryStars);
  const primaryForks = Math.round(totalForks * 0.6);
  const secondaryForks = Math.max(1, totalForks - primaryForks);

  const repos: GitHubRepo[] = [
    {
      id: 20_000 + seed * 10 + 1,
      name: `${login}-core`,
      full_name: `${login}/${login}-core`,
      html_url: `https://github.com/${login}/${login}-core`,
      description: `Primary ${primaryLanguage} toolkit maintained by ${login}.`,
      fork: false,
      created_at: '2021-02-10T00:00:00Z',
      updated_at: '2026-12-10T00:00:00Z',
      pushed_at: '2026-12-12T00:00:00Z',
      homepage: `https://${login}.example.dev/core`,
      size: 1480 + seed * 120,
      stargazers_count: primaryStars,
      watchers_count: primaryStars,
      subscribers_count: Math.max(5, Math.round(primaryStars * 0.15)),
      language: primaryLanguage,
      forks_count: primaryForks,
      open_issues_count: 6 + seed,
      license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' },
      archived: false,
      topics: ['typescript', 'developer-tools'],
      visibility: 'public',
      default_branch: 'main',
    },
    {
      id: 20_000 + seed * 10 + 2,
      name: `${login}-ui`,
      full_name: `${login}/${login}-ui`,
      html_url: `https://github.com/${login}/${login}-ui`,
      description: `Accessible ${secondaryLanguage} component library.`,
      fork: false,
      created_at: '2022-06-18T00:00:00Z',
      updated_at: '2026-11-28T00:00:00Z',
      pushed_at: '2026-11-28T00:00:00Z',
      homepage: null,
      size: 760 + seed * 80,
      stargazers_count: secondaryStars,
      watchers_count: secondaryStars,
      subscribers_count: Math.max(3, Math.round(secondaryStars * 0.12)),
      language: secondaryLanguage,
      forks_count: secondaryForks,
      open_issues_count: 3 + seed,
      license: { key: 'apache-2.0', name: 'Apache License 2.0', spdx_id: 'Apache-2.0' },
      archived: false,
      topics: ['react', 'accessibility'],
      visibility: 'public',
      default_branch: 'main',
    },
  ];

  const weeks = createContributionWeeks(seed);
  const contributions: ContributionsCollection = {
    totalCommitContributions: Math.max(1, totalContributions - totalPRs - totalIssues - 12),
    totalPullRequestContributions: totalPRs,
    totalIssueContributions: totalIssues,
    totalRepositoryContributions: 12,
    contributionCalendar: {
      totalContributions,
      weeks,
    },
  };

  const stats: UserStats = {
    totalStars,
    totalForks,
    totalWatchers: totalStars,
    avgStarsPerRepo: Number((totalStars / Math.max(1, publicRepos)).toFixed(1)),
    mostStarredRepo: { name: `${login}-core`, stars: primaryStars },
    mostForkedRepo: { name: `${login}-core`, forks: primaryForks },
    accountAgeDays: 2400 + seed * 180,
    totalContributions,
    contributionStreak,
    longestStreak,
    totalPRs,
    totalIssues,
    reposContributedTo: 14 + seed * 3,
    reposScanned: publicRepos,
    reposTruncated: false,
  };

  return {
    user,
    repos,
    contributions,
    contributionsAvailable: true,
    languages,
    stats,
  };
}

function buildInsights(profileA: UserProfile, profileB: UserProfile): ComparisonInsight[] {
  const nameA = profileA.user.login;
  const nameB = profileB.user.login;
  const insights: ComparisonInsight[] = [];

  if (profileA.stats.totalStars !== profileB.stats.totalStars) {
    const aLeads = profileA.stats.totalStars > profileB.stats.totalStars;
    const diff = Math.abs(profileA.stats.totalStars - profileB.stats.totalStars);
    insights.push({
      title: 'Star Power',
      description: `${aLeads ? nameA : nameB} has ${diff} more stars across their repositories`,
      winner: aLeads ? 'A' : 'B',
      icon: '⭐',
    });
  }

  if (profileA.stats.totalContributions !== profileB.stats.totalContributions) {
    const aLeads = profileA.stats.totalContributions > profileB.stats.totalContributions;
    const maxContrib = Math.max(
      profileA.stats.totalContributions,
      profileB.stats.totalContributions,
    );
    insights.push({
      title: 'Most Active Developer',
      description: `${aLeads ? nameA : nameB} is more active with ${maxContrib} contributions`,
      winner: aLeads ? 'A' : 'B',
      icon: '🔥',
    });
  }

  if (profileA.languages.length !== profileB.languages.length) {
    const aLeads = profileA.languages.length > profileB.languages.length;
    const maxLangs = Math.max(profileA.languages.length, profileB.languages.length);
    insights.push({
      title: 'Language Diversity',
      description: `${aLeads ? nameA : nameB} is more diverse, using ${maxLangs} languages`,
      winner: aLeads ? 'A' : 'B',
      icon: '🌐',
    });
  }

  return insights;
}

export function createComparisonResult(
  profileA: UserProfile,
  profileB: UserProfile,
): ComparisonResult {
  const clonedA = structuredClone(profileA);
  const clonedB = structuredClone(profileB);
  const loginA = clonedA.user.login;
  const loginB = clonedB.user.login;

  const metricPairs: Array<{ category: string; valueA: number; valueB: number }> = [
    { category: 'Followers', valueA: clonedA.user.followers, valueB: clonedB.user.followers },
    { category: 'Public Repos', valueA: clonedA.user.public_repos, valueB: clonedB.user.public_repos },
    { category: 'Total Stars', valueA: clonedA.stats.totalStars, valueB: clonedB.stats.totalStars },
    { category: 'Total Forks', valueA: clonedA.stats.totalForks, valueB: clonedB.stats.totalForks },
    { category: 'Contributions', valueA: clonedA.stats.totalContributions, valueB: clonedB.stats.totalContributions },
    { category: 'Max Streak', valueA: clonedA.stats.longestStreak, valueB: clonedB.stats.longestStreak },
    { category: 'Pull Requests', valueA: clonedA.stats.totalPRs, valueB: clonedB.stats.totalPRs },
    { category: 'Issues', valueA: clonedA.stats.totalIssues, valueB: clonedB.stats.totalIssues },
  ];

  const winner = metricPairs.map(({ category, valueA, valueB }) => ({
    category,
    winner: valueA > valueB ? loginA : valueB > valueA ? loginB : 'tie',
  }));

  return {
    userA: clonedA,
    userB: clonedB,
    insights: buildInsights(clonedA, clonedB),
    winner,
  };
}

export interface CreateRepoDetailsOptions {
  owner: string;
  name: string;
  description: string;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  size: number;
  primaryLanguage: string;
  contributorCount: number;
  languageBreakdown: Record<string, number>;
  topics: string[];
  releaseTag: string;
  avatarColor: string;
}

export function createRepoDetails(options: CreateRepoDetailsOptions): RepoDetails {
  const fullName = `${options.owner}/${options.name}`;
  const health: RepoHealth = {
    license: { key: 'mit', name: 'MIT License', spdxId: 'MIT' },
    topics: options.topics,
    archived: false,
    fork: false,
    defaultBranch: 'main',
    latestRelease: {
      tag: options.releaseTag,
      name: `Release ${options.releaseTag}`,
      publishedAt: '2026-12-01T00:00:00Z',
      prerelease: false,
      url: `https://github.com/${fullName}/releases/tag/${options.releaseTag}`,
    },
    releaseStatus: 'found',
  };

  return {
    name: options.name,
    full_name: fullName,
    html_url: `https://github.com/${fullName}`,
    description: options.description,
    stargazers_count: options.stars,
    forks_count: options.forks,
    watchers_count: options.watchers,
    subscribers_count: options.watchers,
    open_issues_count: options.openIssues,
    size: options.size,
    language: options.primaryLanguage,
    contributorCount: options.contributorCount,
    topContributors: [
      {
        login: `${options.owner}-lead`,
        avatar_url: createAvatarDataUri(options.owner, options.avatarColor),
        contributions: 142,
        html_url: `https://github.com/${options.owner}-lead`,
      },
      {
        login: `${options.name}-dev`,
        avatar_url: createAvatarDataUri(options.name, '#0ea5e9'),
        contributions: 68,
        html_url: `https://github.com/${options.name}-dev`,
      },
    ],
    languageBreakdown: options.languageBreakdown,
    license: { key: 'mit', name: 'MIT License', spdx_id: 'MIT' },
    topics: options.topics,
    archived: false,
    fork: false,
    default_branch: 'main',
    pushed_at: '2026-12-18T00:00:00Z',
    homepage: `https://${options.name}.example.dev`,
    health,
  };
}

export const MOCK_PROFILES: Record<string, UserProfile> = {
  'octo-alpha': createUserProfile({
    login: 'octo-alpha',
    name: 'Alice Alpha',
    avatarLabel: 'AA',
    avatarColor: '#4f46e5',
    seed: 1,
    followers: 640,
    following: 42,
    publicRepos: 28,
    totalStars: 520,
    totalForks: 74,
    totalContributions: 890,
    longestStreak: 38,
    contributionStreak: 12,
    totalPRs: 64,
    totalIssues: 29,
    languages: [
      { name: 'TypeScript', bytes: 18, count: 18, percentage: 64.3, color: '#3178c6' },
      { name: 'JavaScript', bytes: 7, count: 7, percentage: 25.0, color: '#f1e05a' },
      { name: 'CSS', bytes: 3, count: 3, percentage: 10.7, color: '#563d7c' },
    ],
  }),
  'octo-beta': createUserProfile({
    login: 'octo-beta',
    name: 'Bob Beta',
    avatarLabel: 'BB',
    avatarColor: '#9333ea',
    seed: 2,
    followers: 880,
    following: 55,
    publicRepos: 36,
    totalStars: 910,
    totalForks: 132,
    totalContributions: 1240,
    longestStreak: 54,
    contributionStreak: 19,
    totalPRs: 92,
    totalIssues: 41,
    languages: [
      { name: 'Rust', bytes: 20, count: 20, percentage: 55.6, color: '#dea584' },
      { name: 'TypeScript', bytes: 16, count: 16, percentage: 44.4, color: '#3178c6' },
    ],
  }),
  'octo-gamma': createUserProfile({
    login: 'octo-gamma',
    name: 'Carol Gamma',
    avatarLabel: 'CG',
    avatarColor: '#059669',
    seed: 3,
    followers: 410,
    following: 28,
    publicRepos: 19,
    totalStars: 310,
    totalForks: 45,
    totalContributions: 540,
    longestStreak: 25,
    contributionStreak: 7,
    totalPRs: 34,
    totalIssues: 18,
    languages: [
      { name: 'Python', bytes: 12, count: 12, percentage: 63.2, color: '#3572A5' },
      { name: 'Go', bytes: 7, count: 7, percentage: 36.8, color: '#00ADD8' },
    ],
  }),
};

export const MOCK_REPOS: Record<string, RepoDetails> = {
  'acme/alpha-core': createRepoDetails({
    owner: 'acme',
    name: 'alpha-core',
    description: 'Deterministic TypeScript SDK for developer analytics.',
    stars: 4200,
    forks: 540,
    watchers: 190,
    openIssues: 24,
    size: 8420,
    primaryLanguage: 'TypeScript',
    contributorCount: 48,
    languageBreakdown: {
      TypeScript: 240_000,
      JavaScript: 45_000,
      CSS: 15_000,
    },
    topics: ['typescript', 'analytics', 'sdk'],
    releaseTag: 'v2.4.0',
    avatarColor: '#4f46e5',
  }),
  'acme/beta-ui': createRepoDetails({
    owner: 'acme',
    name: 'beta-ui',
    description: 'Accessible UI primitives for modern React applications.',
    stars: 2850,
    forks: 310,
    watchers: 125,
    openIssues: 14,
    size: 5120,
    primaryLanguage: 'JavaScript',
    contributorCount: 31,
    languageBreakdown: {
      JavaScript: 180_000,
      TypeScript: 70_000,
    },
    topics: ['react', 'ui', 'a11y'],
    releaseTag: 'v1.9.2',
    avatarColor: '#9333ea',
  }),
};

export function findMockProfile(
  username: string,
  overrides?: Record<string, UserProfile>,
): UserProfile | undefined {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return undefined;

  if (overrides) {
    for (const [key, profile] of Object.entries(overrides)) {
      if (key.toLowerCase() === normalized || profile.user.login.toLowerCase() === normalized) {
        return structuredClone(profile);
      }
    }
  }

  for (const [key, profile] of Object.entries(MOCK_PROFILES)) {
    if (key.toLowerCase() === normalized || profile.user.login.toLowerCase() === normalized) {
      return structuredClone(profile);
    }
  }

  return undefined;
}

export function findMockRepo(
  repoFullName: string,
  overrides?: Record<string, RepoDetails>,
): RepoDetails | undefined {
  const normalized = repoFullName.trim().toLowerCase();
  if (!normalized) return undefined;

  if (overrides) {
    for (const [key, repo] of Object.entries(overrides)) {
      if (key.toLowerCase() === normalized || repo.full_name.toLowerCase() === normalized) {
        return structuredClone(repo);
      }
    }
  }

  for (const [key, repo] of Object.entries(MOCK_REPOS)) {
    if (key.toLowerCase() === normalized || repo.full_name.toLowerCase() === normalized) {
      return structuredClone(repo);
    }
  }

  return undefined;
}
