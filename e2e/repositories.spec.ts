import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures/test';

test.describe('repositories page', () => {
  test('compares two repositories, renders metrics chart, and swaps client-side without refetching', async ({
    page,
    githubApiMock,
  }) => {
    const controller = await githubApiMock();

    await page.goto('/repositories');

    const repoAInput = page.getByLabel('Repository A', { exact: true });
    const repoBInput = page.getByLabel('Repository B', { exact: true });

    await repoAInput.fill('acme/alpha-core');
    await repoBInput.fill('acme/beta-ui');

    await page.getByRole('button', { name: 'Compare Repositories' }).click();

    await expect(page).toHaveURL(/\/repositories\?repo1=acme%2Falpha-core&repo2=acme%2Fbeta-ui/);
    await expect(page.getByRole('heading', { name: 'alpha-core', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'beta-ui', exact: true })).toBeVisible();

    const languagePanelHeadings = page.getByRole('heading', {
      level: 3,
      name: /^Languages · /,
    });
    await expect(languagePanelHeadings).toHaveText([
      'Languages · acme/alpha-core',
      'Languages · acme/beta-ui',
    ]);

    await expect(page.getByRole('heading', { name: 'Metrics Comparison Chart' })).toBeVisible();
    await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible();

    expect(controller.requests).toEqual([
      'GET /api/github/repos?repo=acme%2Falpha-core',
      'GET /api/github/repos?repo=acme%2Fbeta-ui',
    ]);

    const swapButton = page.getByRole('button', { name: /Swap A ↔ B/ });
    await swapButton.click();

    await expect(repoAInput).toHaveValue('acme/beta-ui');
    await expect(repoBInput).toHaveValue('acme/alpha-core');
    await expect(languagePanelHeadings).toHaveText([
      'Languages · acme/beta-ui',
      'Languages · acme/alpha-core',
    ]);
    await expect(page).toHaveURL(/\/repositories\?repo1=acme%2Fbeta-ui&repo2=acme%2Falpha-core/);

    expect(controller.requests).toEqual([
      'GET /api/github/repos?repo=acme%2Falpha-core',
      'GET /api/github/repos?repo=acme%2Fbeta-ui',
    ]);
  });

  test('exports repository comparison as Markdown with expected filename and content', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/repositories?repo1=acme%2Falpha-core&repo2=acme%2Fbeta-ui');
    await expect(page.getByRole('heading', { name: 'alpha-core', exact: true })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export Markdown' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('gitcompare-acme_alpha-core-vs-acme_beta-ui.md');

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const markdown = await readFile(downloadPath as string, 'utf8');

    expect(markdown).toContain('# GitCompare repository report');
    expect(markdown).toContain('| Metric | acme/alpha-core | acme/beta-ui |');
    expect(markdown).toContain('## Health signals');
    expect(markdown).toContain('## Languages');
    expect(markdown).toContain('## Top contributors');
    expect(markdown).toContain('v2.4.0');
    expect(markdown).toContain('v1.9.2');
    await expect(page.getByText('Markdown report downloaded.')).toBeVisible();
  });

  test('exports repository comparison as JSON matching schemaVersion 1 structure', async ({
    page,
    githubApiMock,
  }) => {
    await githubApiMock();

    await page.goto('/repositories?repo1=acme%2Falpha-core&repo2=acme%2Fbeta-ui');
    await expect(page.getByRole('heading', { name: 'alpha-core', exact: true })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('gitcompare-acme_alpha-core-vs-acme_beta-ui.json');

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const rawJson = await readFile(downloadPath as string, 'utf8');
    const parsed = JSON.parse(rawJson) as {
      schemaVersion: number;
      repoA: {
        fullName: string;
        metrics: { stars: number; forks: number; contributors: number; primaryLanguage: string | null };
        health: { defaultBranch: string; releaseStatus: string };
        languages: Array<{ name: string; bytes: number; percentage: number }>;
        topContributors: Array<{ login: string; contributions: number }>;
      };
      repoB: {
        fullName: string;
        metrics: { stars: number; forks: number; contributors: number; primaryLanguage: string | null };
        health: { defaultBranch: string; releaseStatus: string };
        languages: Array<{ name: string; bytes: number; percentage: number }>;
        topContributors: Array<{ login: string; contributions: number }>;
      };
    };

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.repoA.fullName).toBe('acme/alpha-core');
    expect(parsed.repoA.metrics.stars).toBe(4200);
    expect(parsed.repoA.metrics.contributors).toBe(48);
    expect(parsed.repoA.health.releaseStatus).toBe('found');
    expect(parsed.repoA.languages.length).toBeGreaterThan(0);
    expect(parsed.repoA.topContributors.length).toBeGreaterThan(0);

    expect(parsed.repoB.fullName).toBe('acme/beta-ui');
    expect(parsed.repoB.metrics.stars).toBe(2850);
    expect(parsed.repoB.metrics.contributors).toBe(31);
    expect(parsed.repoB.health.releaseStatus).toBe('found');
    expect(parsed.repoB.languages.length).toBeGreaterThan(0);
    expect(parsed.repoB.topContributors.length).toBeGreaterThan(0);

    await expect(page.getByText('JSON report downloaded.')).toBeVisible();
  });
});
