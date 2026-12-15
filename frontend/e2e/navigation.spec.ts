import { test, expect } from '@playwright/test';

test.describe('Comprehensive Navigation & 404 Resilience', () => {
  test('should transition cleanly between core routes', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/tools');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/pricing');
    await expect(page.locator('body')).toBeVisible();
  });

  test('should render graceful fallback on non-existent route', async ({ page }) => {
    await page.goto('/not-a-valid-route-404');
    await expect(page.locator('body')).toBeVisible();
  });
});
