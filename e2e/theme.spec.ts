import { test, expect } from './fixtures/test';

test.describe('theme persistence', () => {
  test('defaults to dark theme, switches to light mode, persists across reload, and switches back to dark', async ({
    page,
  }) => {
    await page.goto('/');

    const html = page.locator('html');
    const toggleButton = page.getByRole('button', { name: 'Toggle theme' });

    await expect(toggleButton.locator('svg')).toBeVisible();
    await expect(html).toHaveClass(/\bdark\b/);

    await toggleButton.click();
    await expect(html).not.toHaveClass(/\bdark\b/);

    await page.reload();

    await expect(toggleButton.locator('svg')).toBeVisible();
    await expect(html).not.toHaveClass(/\bdark\b/);

    await toggleButton.click();
    await expect(html).toHaveClass(/\bdark\b/);
  });
});
