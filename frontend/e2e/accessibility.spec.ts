import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PUBLIC_ROUTES = [
  { name: 'Landing Page', path: '/' },
  { name: 'Tools Catalog', path: '/tools' },
  { name: 'Pricing', path: '/pricing' },
  { name: 'Login', path: '/login' },
  { name: 'Register', path: '/register' },
  { name: 'Accessibility Statement', path: '/accessibility' },
];

test.describe('Automated WCAG 2.1 AA Accessibility Suite (@axe-core/playwright)', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.name} (${route.path}) has zero critical or serious WCAG 2.1 AA violations`, async ({ page }, testInfo) => {
      await page.goto(route.path);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('#main-content, main')).toBeVisible();

      const axeResults = await new AxeBuilder({
        page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'],
      })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      await testInfo.attach(`axe-report-${route.name.toLowerCase().replace(/\s+/g, '-')}.json`, {
        body: JSON.stringify(
          {
            url: page.url(),
            passes: axeResults.passes.length,
            incomplete: axeResults.incomplete.length,
            violations: axeResults.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              description: v.description,
              nodes: v.nodes.length,
            })),
          },
          null,
          2
        ),
        contentType: 'application/json',
      });

      const criticalOrSerious = axeResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );

      expect(
        criticalOrSerious,
        `WCAG 2.1 AA violations on ${route.path}: ${JSON.stringify(
          criticalOrSerious.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            targets: v.nodes.map((n) => n.target),
          })),
          null,
          2
        )}`
      ).toEqual([]);
    });
  }

  test('Skip to main content link receives keyboard focus and landmarks are present', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Document language must be set
    const htmlLang = await page.locator('html').getAttribute('lang');
    expect(htmlLang).toBeTruthy();

    // Pressing Tab focuses the skip-to-content link first
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: /skip to main content/i });
    await expect(skipLink).toBeFocused();

    // Primary landmarks exist
    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.locator('nav').first()).toBeVisible();
    await expect(page.locator('footer').first()).toBeVisible();
  });
});
