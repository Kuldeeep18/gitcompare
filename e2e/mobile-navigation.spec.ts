import { test, expect } from './fixtures/test';

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens mobile menu, focuses a link, closes on Escape, and restores focus to toggle button', async ({
    page,
  }) => {
    await page.goto('/');

    const menuToggle = page.getByRole('button', { name: 'Toggle menu' });
    const mobileNav = page.locator('#mobile-nav');

    await expect(menuToggle).toBeVisible();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(mobileNav).toBeHidden();

    await menuToggle.click();

    await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(mobileNav).toBeVisible();

    const compareLink = mobileNav.getByRole('link', { name: 'Compare' });
    await compareLink.focus();
    await expect(compareLink).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(mobileNav).toBeHidden();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(menuToggle).toBeFocused();
  });
});
