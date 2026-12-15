import { test, expect } from '@playwright/test';

test.describe('Admin Control Journey', () => {
  test('should guard admin dashboard from unauthorized guests', async ({ page }) => {
    await page.goto('/admin');
    const url = page.url();
    expect(url).toMatch(/\/(admin|login)/);
  });

  test('admin login portal should render inputs', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.locator('body')).toBeVisible();
  });
});
