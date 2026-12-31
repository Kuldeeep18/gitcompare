import { test, expect } from './fixtures/test';

test.describe('homepage', () => {
  test('successful comparison submission navigates to /compare and loads results', async ({
    page,
    githubApiMock,
  }) => {
    const controller = await githubApiMock();

    await page.goto('/');

    const userAInput = page.getByLabel('Developer A username', { exact: true });
    const userBInput = page.getByLabel('Developer B username', { exact: true });

    await userAInput.fill('octo-alpha');
    await userBInput.fill('octo-beta');

    await page.getByRole('button', { name: 'Compare Profiles' }).click();

    await expect(page).toHaveURL(/\/compare\?user1=octo-alpha&user2=octo-beta/);
    await expect(page.getByText('@octo-alpha').first()).toBeVisible();
    await expect(page.getByText('@octo-beta').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Swap octo-alpha and octo-beta' }),
    ).toBeVisible();

    expect(controller.requests).toContain(
      'GET /api/github/compare?userA=octo-alpha&userB=octo-beta',
    );
  });

  test('homepage search-form swap reverses the two username inputs', async ({ page }) => {
    await page.goto('/');

    const userAInput = page.getByLabel('Developer A username', { exact: true });
    const userBInput = page.getByLabel('Developer B username', { exact: true });
    const swapButton = page.getByRole('button', {
      name: 'Swap Developer A and Developer B usernames',
    });

    await expect(swapButton).toBeDisabled();

    await userAInput.fill('octo-alpha');
    await userBInput.fill('octo-beta');
    await expect(swapButton).toBeEnabled();

    await swapButton.click();

    await expect(userAInput).toHaveValue('octo-beta');
    await expect(userBInput).toHaveValue('octo-alpha');
    await expect(page).toHaveURL(/\/$/);
  });
});
