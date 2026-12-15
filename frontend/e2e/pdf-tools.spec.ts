import { test, expect } from '@playwright/test';

test.describe('PDF Tools Journey', () => {
  test('should display PDF catalog with tools', async ({ page }) => {
    await page.goto('/tools?category=pdf');
    await expect(page).toHaveURL(/tools/);
    const body = page.locator('body');
    await expect(body).toBeVisible();
  });

  test('should navigate to PDF merge tool page', async ({ page }) => {
    await page.goto('/tools/pdf/merge');
    await expect(page).toHaveURL(/merge/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('should navigate to PDF compress tool page', async ({ page }) => {
    await page.goto('/tools/pdf/compress');
    await expect(page).toHaveURL(/compress/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('PDF Edit Studio layout fits cleanly on PC (1280x720) without clipping actions', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => {
      localStorage.setItem('convertxai_onboarding_done', 'true');
    });
    await page.goto('/tools/pdf/edit');

    const fileInput = page.locator('main input[type="file"]').first();
    await expect(fileInput).toBeAttached({ timeout: 15000 });
    await fileInput.setInputFiles('e2e/test_sample.pdf');

    const saveBtn = page.getByRole('button', { name: /Save & Download PDF/i });
    await expect(saveBtn).toBeVisible({ timeout: 15000 });

    const whiteoutBtn = page.getByRole('button', { name: /Whiteout/i });
    const undoBtn = page.getByRole('button', { name: /Undo last edit/i });
    await expect(whiteoutBtn).toBeVisible();
    await expect(undoBtn).toBeVisible();

    for (const btn of [whiteoutBtn, undoBtn, saveBtn]) {
      const box = await btn.boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(1280);
      }
    }

    const hasPageOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasPageOverflow).toBe(false);
  });

  test.describe('PDF Edit Studio Mobile Layout (390x844)', () => {
    test.use({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });

    test('PDF Edit Studio fits cleanly on mobile without overflow and supports adding text', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('convertxai_onboarding_done', 'true');
      });
      await page.goto('/tools/pdf/edit');

      const fileInput = page.locator('main input[type="file"]').first();
      await expect(fileInput).toBeAttached({ timeout: 15000 });
      await fileInput.setInputFiles('e2e/test_sample.pdf');

      const saveBtn = page.getByRole('button', { name: /Save PDF/i });
      await expect(saveBtn).toBeVisible({ timeout: 15000 });

      const saveBox = await saveBtn.boundingBox();
      expect(saveBox).not.toBeNull();
      if (saveBox) {
        expect(saveBox.x).toBeGreaterThanOrEqual(0);
        expect(saveBox.x + saveBox.width).toBeLessThanOrEqual(390);
      }

      const hasPageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasPageOverflow).toBe(false);

      // Verify Add Text tool places a text box on tap
      await page.getByRole('button', { name: /Add Text/i }).tap();
      const canvasImg = page.locator('img[alt="Page 1"]');
      await expect(canvasImg).toBeVisible();
      const imgBox = await canvasImg.boundingBox();
      expect(imgBox).not.toBeNull();
      if (imgBox) {
        await page.mouse.click(imgBox.x + imgBox.width / 2, imgBox.y + imgBox.height / 2);
        await expect(page.locator('input[value="Click to type"]')).toBeVisible();
      }
    });
  });
});
