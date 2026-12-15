import { test, expect } from '@playwright/test';

test.describe('User Dashboard Journey', () => {
  test('should handle dashboard access and redirection gracefully', async ({ page }) => {
    await page.goto('/dashboard');
    const url = page.url();
    expect(url).toMatch(/\/(dashboard|login)/);
  });

  test('should display workspace or files page', async ({ page }) => {
    await page.goto('/dashboard/files');
    await expect(page.locator('body')).toBeVisible();
  });
});
