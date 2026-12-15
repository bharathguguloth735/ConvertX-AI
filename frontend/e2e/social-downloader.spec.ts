import { test, expect } from '@playwright/test';

test.describe('Social Media Downloader Journey', () => {
  test('should load social media downloader tool', async ({ page }) => {
    await page.goto('/tools/social');
    await expect(page.locator('body')).toBeVisible();
  });
});
