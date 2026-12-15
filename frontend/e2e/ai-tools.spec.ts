import { test, expect } from '@playwright/test';

test.describe('AI Tools Journey', () => {
  test('should display AI tools page', async ({ page }) => {
    await page.goto('/tools?category=ai');
    await expect(page).toHaveURL(/tools/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should load AI chat analyzer tool', async ({ page }) => {
    await page.goto('/tools/ai/ask');
    await expect(page.locator('body')).toBeVisible();
  });
});
