import { test, expect } from '@playwright/test';

test('has title and login button', async ({ page }) => {
  await page.goto('/');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/DocuFlow AI/);

  // Expect the login button to be visible
  const loginButton = page.locator('text=Login');
  await expect(loginButton).toBeVisible();
});

test('can navigate to signup page', async ({ page }) => {
  await page.goto('/auth/login');
  
  // Click the sign up link
  await page.locator('text=Sign up').click();
  
  // Expect URL to have /auth/register
  await expect(page).toHaveURL(/.*register/);
});
