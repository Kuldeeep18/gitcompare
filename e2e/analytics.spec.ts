import { test, expect } from './fixtures/test';

test.describe('analytics page', () => {
  test('analyzes a mocked user, saves to leaderboard, and persists on /leaderboard across reload', async ({
    page,
    githubApiMock,
  }) => {
    const controller = await githubApiMock();

    await page.goto('/analytics');

    const usernameInput = page.getByLabel('GitHub username', { exact: true });
    await usernameInput.fill('octo-alpha');

    await page.getByRole('button', { name: 'Analyze' }).click();

    await expect(page).toHaveURL(/\/analytics\?username=octo-alpha/);
    await expect(page.getByRole('heading', { name: 'Alice Alpha' })).toBeVisible();
    expect(controller.requests).toContain('GET /api/github/user?username=octo-alpha');
    await expect(page.getByText('@octo-alpha').first()).toBeVisible();
    await expect(page.getByText('Developer Score')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Score Breakdown' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Earned Badges' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Repository Highlights' })).toBeVisible();
    const contributed = page.locator('dl > div').filter({ hasText: 'Repos contributed to' });
    await expect(contributed.getByText('17', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Save to Leaderboard' }).click();
    await expect(page.getByText('@octo-alpha saved to leaderboard!')).toBeVisible();

    await page.getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: 'Leaderboard' })
      .click();

    await expect(page).toHaveURL(/\/leaderboard$/);

    const row = page.getByRole('row', { name: /@octo-alpha/ });
    await expect(row).toBeVisible();
    await expect(row.getByText('520')).toBeVisible();
    await expect(row.getByText('640')).toBeVisible();
    await expect(row.getByText('28')).toBeVisible();
    await expect(row.getByText('890')).toBeVisible();

    await page.reload();

    const persistedRow = page.getByRole('row', { name: /@octo-alpha/ });
    await expect(persistedRow).toBeVisible();
    await expect(persistedRow.getByText('520')).toBeVisible();
  });
});
