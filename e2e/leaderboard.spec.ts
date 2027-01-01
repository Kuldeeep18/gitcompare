import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { LeaderboardEntry } from '@/types/analytics';
import { createAvatarUrl } from './fixtures/github';
import { test, expect } from './fixtures/test';

const SEEDED_ENTRIES: LeaderboardEntry[] = [
  {
    username: 'octo-beta',
    avatarUrl: createAvatarUrl(10002),
    score: 88,
    stars: 910,
    followers: 880,
    repos: 36,
    contributions: 1240,
    addedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    username: 'octo-alpha',
    avatarUrl: createAvatarUrl(10001),
    score: 76,
    stars: 520,
    followers: 640,
    repos: 28,
    contributions: 890,
    addedAt: '2026-12-02T00:00:00.000Z',
  },
  {
    username: 'octo-gamma',
    avatarUrl: createAvatarUrl(10003),
    score: 61,
    stars: 310,
    followers: 410,
    repos: 19,
    contributions: 540,
    addedAt: '2026-12-03T00:00:00.000Z',
  },
];

async function seedLeaderboard(page: Page, entries: LeaderboardEntry[] = SEEDED_ENTRIES) {
  await page.goto('/leaderboard');
  await page.evaluate((payload) => {
    window.localStorage.setItem('gitcompare_leaderboard', JSON.stringify(payload));
  }, entries);
  await page.reload();
}

test.describe('leaderboard page', () => {
  test('renders an accessible initials fallback for an unsafe seeded avatar', async ({
    page,
  }) => {
    await seedLeaderboard(page, [
      {
        username: 'unsafe-avatar',
        avatarUrl: 'https://evil.example/avatar.png',
        score: 50,
        stars: 100,
        followers: 25,
        repos: 5,
        contributions: 200,
        addedAt: '2026-12-04T00:00:00.000Z',
      },
    ]);

    const row = page.getByRole('row', { name: /@unsafe-avatar/ });
    await expect(row).toBeVisible();
    await expect(row.getByRole('img', { name: 'unsafe-avatar' })).toBeVisible();
    await expect(row.locator('img')).toHaveCount(0);
  });

  test('renders empty state and disables collection actions when no entries are saved', async ({
    page,
  }) => {
    await page.goto('/leaderboard');

    await expect(page.getByText('Leaderboard is empty')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Export JSON' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Clear all' })).toBeDisabled();
  });

  test('renders saved entries and filters them via search input', async ({ page }) => {
    await seedLeaderboard(page);

    await expect(page.getByRole('row', { name: /@octo-beta/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /@octo-alpha/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /@octo-gamma/ })).toBeVisible();

    const searchInput = page.getByLabel('Search saved profiles');
    await searchInput.fill('beta');

    await expect(page.getByRole('row', { name: /@octo-beta/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /@octo-alpha/ })).toBeHidden();
    await expect(page.getByRole('row', { name: /@octo-gamma/ })).toBeHidden();
    await expect(page.getByText(/Showing 1–1 of 1 matching profile/)).toBeVisible();

    await page.getByRole('button', { name: 'Clear search' }).click();

    await expect(page.getByRole('row', { name: /@octo-alpha/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /@octo-gamma/ })).toBeVisible();
  });

  test('exports saved entries as date-stamped CSV and JSON files', async ({ page }) => {
    await seedLeaderboard(page);
    const expectedDate = new Date().toISOString().slice(0, 10);

    const csvDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const csvDownload = await csvDownloadPromise;

    expect(csvDownload.suggestedFilename()).toBe(`gitcompare-leaderboard-${expectedDate}.csv`);
    const csvPath = await csvDownload.path();
    expect(csvPath).toBeTruthy();
    const csvContent = await readFile(csvPath as string, 'utf8');
    const csvLines = csvContent.split('\r\n');
    expect(csvLines[0]).toBe('rank,username,score,stars,followers,repos,contributions,addedAt');
    expect(csvLines).toHaveLength(4);
    expect(csvLines[1]).toContain('1,octo-beta,88,910,880,36,1240,2026-12-01T00:00:00.000Z');

    const jsonDownloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const jsonDownload = await jsonDownloadPromise;

    expect(jsonDownload.suggestedFilename()).toBe(`gitcompare-leaderboard-${expectedDate}.json`);
    const jsonPath = await jsonDownload.path();
    expect(jsonPath).toBeTruthy();
    const jsonContent = await readFile(jsonPath as string, 'utf8');
    const parsed = JSON.parse(jsonContent) as Array<LeaderboardEntry & { rank: number }>;
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({
      rank: 1,
      username: 'octo-beta',
      score: 88,
      stars: 910,
      followers: 880,
      repos: 36,
      contributions: 1240,
    });
    expect(parsed[1]).toMatchObject({ rank: 2, username: 'octo-alpha', score: 76 });
    expect(parsed[2]).toMatchObject({ rank: 3, username: 'octo-gamma', score: 61 });
  });

  test('removes a saved entry through the in-page confirmation dialog and persists across reload', async ({
    page,
  }) => {
    await seedLeaderboard(page);

    await page.getByRole('button', { name: 'Remove @octo-alpha from leaderboard' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Remove this profile?' })).toBeVisible();
    await expect(
      dialog.getByText('Remove @octo-alpha from your saved leaderboard standings.'),
    ).toBeVisible();

    await dialog.getByRole('button', { name: 'Remove' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('row', { name: /@octo-alpha/ })).toBeHidden();
    await expect(page.getByRole('row', { name: /@octo-beta/ })).toBeVisible();

    await page.reload();

    await expect(page.getByRole('row', { name: /@octo-alpha/ })).toBeHidden();
    await expect(page.getByRole('row', { name: /@octo-beta/ })).toBeVisible();
  });
});
