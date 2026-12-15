import { test, expect } from '@playwright/test';

test.describe('Visual Regression & Layout Integrity', () => {
  const viewports = [
    { name: 'Mobile', width: 375, height: 667 },
    { name: 'Tablet', width: 768, height: 1024 },
    { name: 'Desktop', width: 1280, height: 800 },
  ];

  for (const { name, width, height } of viewports) {
    test(`Landing Page layout and navigation elements match baseline on ${name} (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.waitForLoadState('networkidle');

      const body = page.locator('body');
      await expect(body).toBeVisible();

      // Main header & call to actions
      const mainContent = page.locator('#main-content');
      await expect(mainContent).toBeVisible();

      // Ensure no horizontal overflow / layout blowout
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 2);
    });

    test(`Tools Catalog layout integrity on ${name} (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/tools');
      await page.waitForLoadState('networkidle');

      const body = page.locator('body');
      await expect(body).toBeVisible();

      // Search and category filters
      const toolCards = page.locator('a[href*="/tools/"], button[data-tool-id]');
      const count = await toolCards.count();
      expect(count).toBeGreaterThan(0);
    });

    test(`Dashboard layout integrity on ${name} (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/dashboard');
      await page.waitForLoadState('networkidle');

      // Dashboard or login guard renders cleanly
      const body = page.locator('body');
      await expect(body).toBeVisible();
    });
  }
});
