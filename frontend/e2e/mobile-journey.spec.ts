import { test, expect, devices } from '@playwright/test';

test.describe('Mobile-Specific Journeys & Touch-First Interactions', () => {
  const mobileDevices = [
    { name: 'iPhone 14', width: 390, height: 844, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15' },
    { name: 'Pixel 7', width: 412, height: 915, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36' },
  ];

  for (const dev of mobileDevices) {
    test.describe(`Device: ${dev.name} (${dev.width}x${dev.height})`, () => {
      test.use({
        viewport: { width: dev.width, height: dev.height },
        userAgent: dev.userAgent,
        hasTouch: true,
        isMobile: true,
      });

      test('should render sticky ResponsiveBottomNav with all mobile navigation touchpoints', async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');

        // Verify bottom navigation exists and is visible on mobile viewports
        const bottomNav = page.locator('nav, div').filter({ hasText: /Home/ }).first();
        await expect(bottomNav).toBeVisible();

        // Check for core bottom nav touch actions
        const homeNav = page.locator('a[href="/"], button').filter({ hasText: 'Home' }).first();
        const toolsNav = page.locator('a[href="/tools"], button').filter({ hasText: 'Tools' }).first();
        await expect(homeNav).toBeVisible();
        await expect(toolsNav).toBeVisible();
      });

      test('should open camera capture fallback when camera scanning action is triggered', async ({ page }) => {
        await page.goto('/');
        await page.waitForLoadState('networkidle');

        // Verify camera input exists with environment capture constraint
        const cameraInput = page.locator('input#mobile-camera-capture');
        await expect(cameraInput).toBeAttached();
        await expect(cameraInput).toHaveAttribute('capture', 'environment');
        await expect(cameraInput).toHaveAttribute('accept', 'image/*');
      });

      test('should render mobile dropzone with touch-friendly touch targets', async ({ page }) => {
        await page.goto('/tools/pdf/merge');
        await page.waitForLoadState('networkidle');

        const dropzone = page.locator('div[role="presentation"], div').filter({ hasText: /Drop|Upload|Browse/i }).first();
        await expect(dropzone).toBeVisible();

        // Bounding box must satisfy touch-target minimums (>= 48px height)
        const box = await dropzone.boundingBox();
        if (box) {
          expect(box.height).toBeGreaterThanOrEqual(48);
          expect(box.width).toBeGreaterThanOrEqual(200);
        }
      });

      test('should navigate to tools catalog seamlessly via mobile bottom bar', async ({ page }) => {
        await page.goto('/');
        const toolsLink = page.locator('a[href="/tools"]').first();
        if (await toolsLink.isVisible()) {
          await toolsLink.click();
          await expect(page).toHaveURL(/\/tools/);
        }
      });

      test('should keep Workspace Experience Hub open on mobile tap and stay within viewport', async ({ page }) => {
        await page.addInitScript(() => {
          localStorage.setItem('convertxai_onboarding_done', 'true');
        });
        await page.goto('/');
        await page.waitForLoadState('networkidle');

        const workspaceTrigger = page.locator('#workspace-hub-trigger-mobile');
        await expect(workspaceTrigger).toBeVisible();

        // Tap trigger on touch-enabled mobile device
        await workspaceTrigger.tap();

        const hubDialog = page.getByRole('dialog', { name: /workspace experience hub/i });
        await expect(hubDialog).toBeVisible();

        // Ensure it does not auto-close after hover-leave timeout (220ms+)
        await page.waitForTimeout(500);
        await expect(hubDialog).toBeVisible();

        // Ensure dialog fits within the mobile viewport without left-edge clipping
        const box = await hubDialog.boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(dev.width + 1);
        }

        // Tapping a preference inside the hub (Dark Mode + Language) keeps it open
        await page.getByRole('button', { name: /dark eye comfort/i }).tap();
        await page.waitForTimeout(300);
        await expect(hubDialog).toBeVisible();

        await page.getByRole('button', { name: /हिन्दी/i }).tap();
        await page.waitForTimeout(300);
        await expect(hubDialog).toBeVisible();

        // Close explicitly via close button
        await page.getByRole('button', { name: /close modal/i }).tap();
        await expect(hubDialog).not.toBeVisible();
      });
    });
  }
});
