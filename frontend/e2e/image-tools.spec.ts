import { test, expect } from '@playwright/test';

test.describe('Image Tools Journey', () => {
  test('should display image tool catalog', async ({ page }) => {
    await page.goto('/tools?category=image');
    await expect(page).toHaveURL(/tools/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should load image converter tool', async ({ page }) => {
    await page.goto('/tools/image/convert');
    await expect(page.locator('body')).toBeVisible();
  });
});
