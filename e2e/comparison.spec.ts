import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures/test';

test.describe('comparison page', () => {
  test('renders both user profiles, key comparison stats, and Recharts visualizations', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/compare?user1=octo-alpha&user2=octo-beta');

    await expect(page.getByText('@octo-alpha').first()).toBeVisible();
    await expect(page.getByText('@octo-beta').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Alice Alpha' }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bob Beta' }).first()).toBeVisible();
    await expect(page.getByText('Platform Insights')).toBeVisible();
    await expect(page.getByText('Developer Capabilities Shape')).toBeVisible();
    await expect(page.getByText('Head-to-Head Comparison')).toBeVisible();

    await expect(page.locator('.recharts-radar-polygon').first()).toBeVisible();
    await expect(page.locator('.recharts-pie-sector').first()).toBeVisible();
  });

  test('comparison-results swap reverses URL parameters, visible user order, and API request', async ({
    page,
    githubApiMock,
  }) => {
    const controller = await githubApiMock();

    await page.goto('/compare');
    await page.getByLabel('Developer A username', { exact: true }).fill('octo-alpha');
    await page.getByLabel('Developer B username', { exact: true }).fill('octo-beta');

    const initialResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/github/compare') &&
        res.url().includes('userA=octo-alpha') &&
        res.url().includes('userB=octo-beta'),
    );
    await page.getByRole('button', { name: 'Compare Profiles' }).click();
    await initialResponsePromise;
    await expect(page).toHaveURL(/\/compare\?user1=octo-alpha&user2=octo-beta/);

    const languageHeadings = page.getByRole('heading', {
      level: 4,
      name: /Top Languages$/,
    });
    await expect(languageHeadings).toHaveText([
      "@octo-alpha's Top Languages",
      "@octo-beta's Top Languages",
    ]);

    const resultsSwapButton = page.getByRole('button', {
      name: 'Swap octo-alpha and octo-beta',
    });
    await expect(resultsSwapButton).toBeVisible();
    await expect(resultsSwapButton).toBeEnabled();

    const swappedResponsePromise = page.waitForResponse(
      (res) =>
        res.url().includes('/api/github/compare') &&
        res.url().includes('userA=octo-beta') &&
        res.url().includes('userB=octo-alpha'),
    );
    await resultsSwapButton.click();
    await swappedResponsePromise;

    await expect(page).toHaveURL(/\/compare\?user1=octo-beta&user2=octo-alpha/);
    await expect(
      page.getByRole('button', { name: 'Swap octo-beta and octo-alpha' }),
    ).toBeVisible();
    await expect(languageHeadings).toHaveText([
      "@octo-beta's Top Languages",
      "@octo-alpha's Top Languages",
    ]);

    expect(controller.requests).toEqual([
      'GET /api/github/compare?userA=octo-alpha&userB=octo-beta',
      'GET /api/github/compare?userA=octo-beta&userB=octo-alpha',
    ]);
  });

  test('exports comparison report as Markdown with expected filename and content', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/compare?user1=octo-alpha&user2=octo-beta');
    await expect(page.getByText('@octo-alpha').first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Markdown' }).click();
    await expect(page.getByText('Markdown report downloaded!')).toBeVisible();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('gitcompare-octo-alpha-vs-octo-beta.md');

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const markdown = await readFile(downloadPath as string, 'utf8');

    expect(markdown).toContain('# GitCompare report');
    expect(markdown).toContain('| Metric | octo-alpha | octo-beta |');
    expect(markdown).toContain('## Languages');
    expect(markdown).toContain('## Insights');
    expect(markdown).toContain('## Category winners');
    expect(markdown).toContain('TypeScript');
    expect(markdown).toContain('Rust');
  });

  test('exports comparison report as JSON matching schemaVersion 1 structure', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/compare?user1=octo-alpha&user2=octo-beta');
    await expect(page.getByText('@octo-alpha').first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    await expect(page.getByText('JSON report downloaded!')).toBeVisible();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('gitcompare-octo-alpha-vs-octo-beta.json');

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const rawJson = await readFile(downloadPath as string, 'utf8');
    const parsed = JSON.parse(rawJson) as {
      schemaVersion: number;
      userA: {
        login: string;
        publicRepos: number;
        followers: number;
        following: number;
        stats: Record<string, number | null>;
        languages: Array<{ name: string; bytes: number; percentage: number }>;
      };
      userB: {
        login: string;
        publicRepos: number;
        followers: number;
        following: number;
        stats: Record<string, number | null>;
        languages: Array<{ name: string; bytes: number; percentage: number }>;
      };
      insights: Array<{ title: string; description: string; winner: string }>;
      winner: Array<{ category: string; winner: string }>;
    };

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.userA.login).toBe('octo-alpha');
    expect(parsed.userA.publicRepos).toBe(28);
    expect(parsed.userA.followers).toBe(640);
    expect(parsed.userA.stats.totalStars).toBe(520);
    expect(parsed.userA.languages.length).toBeGreaterThan(0);

    expect(parsed.userB.login).toBe('octo-beta');
    expect(parsed.userB.publicRepos).toBe(36);
    expect(parsed.userB.followers).toBe(880);
    expect(parsed.userB.stats.totalStars).toBe(910);
    expect(parsed.userB.languages.length).toBeGreaterThan(0);

    expect(parsed.insights.length).toBeGreaterThan(0);
    expect(parsed.winner.length).toBe(8);
  });

  test('saves both compared users to gitcompare_leaderboard in localStorage', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/compare?user1=octo-alpha&user2=octo-beta');
    await expect(page.getByText('@octo-alpha').first()).toBeVisible();

    await page.getByRole('button', { name: 'Save to Leaderboard' }).click();
    await expect(page.getByText('Users added to leaderboard!')).toBeVisible();

    const storedRaw = await page.evaluate(() =>
      window.localStorage.getItem('gitcompare_leaderboard'),
    );
    expect(storedRaw).toBeTruthy();

    const stored = JSON.parse(storedRaw as string) as Array<{
      username: string;
      avatarUrl: string;
      score: number;
      stars: number;
      followers: number;
      repos: number;
      contributions: number;
      addedAt: string;
    }>;

    expect(stored).toHaveLength(2);
    expect(stored.map((entry) => entry.username).sort()).toEqual([
      'octo-alpha',
      'octo-beta',
    ]);
    expect(stored[0].score).toBeGreaterThanOrEqual(stored[1].score);

    const alphaEntry = stored.find((entry) => entry.username === 'octo-alpha');
    const betaEntry = stored.find((entry) => entry.username === 'octo-beta');

    expect(alphaEntry).toMatchObject({
      username: 'octo-alpha',
      stars: 520,
      followers: 640,
      repos: 28,
      contributions: 890,
    });
    expect(alphaEntry?.avatarUrl).toMatch(
      /^https:\/\/avatars\.githubusercontent\.com\/u\/10001\?v=4$/,
    );
    expect(typeof alphaEntry?.score).toBe('number');
    expect(Number.isNaN(Date.parse(alphaEntry?.addedAt ?? ''))).toBe(false);

    expect(betaEntry).toMatchObject({
      username: 'octo-beta',
      stars: 910,
      followers: 880,
      repos: 36,
      contributions: 1240,
    });
    expect(betaEntry?.avatarUrl).toMatch(
      /^https:\/\/avatars\.githubusercontent\.com\/u\/10002\?v=4$/,
    );
    expect(typeof betaEntry?.score).toBe('number');
    expect(Number.isNaN(Date.parse(betaEntry?.addedAt ?? ''))).toBe(false);
  });
});
