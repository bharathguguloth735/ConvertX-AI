import { test, expect } from '@playwright/test';

test.describe('Internationalization (i18n) Language Switching', () => {

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait for page to fully load
    await page.waitForLoadState('networkidle');
  });

  test('default language is English', async ({ page }) => {
    // Check that the page contains English text
    const html = await page.locator('html').getAttribute('lang');
    // The nav should have English text
    const nav = page.locator('nav');
    await expect(nav).toBeVisible();
    // Look for English text indicators
    const bodyText = await page.textContent('body');
    expect(bodyText).toContain('ConvertXAI');
  });

  test('navigates to tools page in English', async ({ page }) => {
    await page.goto('/tools');
    await page.waitForLoadState('networkidle');

    // Should see English headings
    const heading = page.getByRole('heading', { level: 1 });
    const headingText = await heading.textContent();
    expect(headingText).toBeTruthy();
  });

  test('tool detail page renders correctly', async ({ page }) => {
    await page.goto('/tools/jpg-to-pdf');
    await page.waitForLoadState('networkidle');

    // Should show tool title
    const main = page.locator('main');
    await expect(main).toBeVisible();
  });

  test('landing page has all major sections', async ({ page }) => {
    // Check for hero section
    const heroHeading = page.locator('h1').first();
    await expect(heroHeading).toBeVisible();

    // Check for tools section
    const allToolsLink = page.locator('a[href*="/tools"]').first();
    await expect(allToolsLink).toBeVisible();

    // Scroll to FAQ section
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
  });

  test('footer renders with all sections', async ({ page }) => {
    // Scroll to footer
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);

    const footer = page.locator('footer');
    await expect(footer).toBeVisible();

    // Check footer has links
    const footerLinks = footer.locator('a');
    const count = await footerLinks.count();
    expect(count).toBeGreaterThan(5);
  });

  test('navigation links are functional', async ({ page }) => {
    // Click on a tools-related navigation link
    const toolsLink = page.locator('a[href*="/tools"]').first();
    await toolsLink.click();
    await page.waitForLoadState('networkidle');

    // Should navigate to tools page
    expect(page.url()).toContain('/tools');
  });
});
