import { test, expect } from '@playwright/test';
import * as path from 'path';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5175';

function createMinimalPDF(): { name: string; mimeType: string; buffer: Buffer } {
  const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>
endobj
xref
0 4
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
trailer
<< /Size 4 /Root 1 0 R >>
startxref
190
%%EOF`;
  return {
    name: 'scanned_page_1.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdfContent),
  };
}

function createMinimalPNG(): { name: string; mimeType: string; buffer: Buffer } {
  // Minimal 1x1 valid PNG
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  return {
    name: 'uploaded_photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(pngBase64, 'base64'),
  };
}

test.describe('Rotate Tool — Live Preview & Controls', () => {
  test('PDF Rotate: uploading PDF renders live visual preview and interactive orientation options', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/rotate`);

    // Ensure title is present
    await expect(page.locator('h1')).toContainText(/Rotate PDF/i);

    // Upload minimal PDF
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles([createMinimalPDF()]);

    // Verify the document appears in file list
    await expect(page.locator('text=scanned_page_1.pdf').first()).toBeVisible({ timeout: 5000 });

    // Verify the Live Visual Preview card appeared
    await expect(page.getByRole('heading', { name: 'Live Visual Preview' })).toBeVisible();
    await expect(page.locator('text=Select Rotation Orientation')).toBeVisible();

    // Verify all 4 direction buttons are visible
    const btnRotateLeft = page.locator('button:has-text("Rotate Left")');
    const btnRotateRight = page.locator('button:has-text("Rotate Right")');
    const btnUpDown = page.locator('button:has-text("Up & Down")');
    const btnOriginal = page.locator('button:has-text("Original")');

    await expect(btnRotateLeft).toBeVisible();
    await expect(btnRotateRight).toBeVisible();
    await expect(btnUpDown).toBeVisible();
    await expect(btnOriginal).toBeVisible();

    // Verify initial selection or click Rotate Right (90° CW)
    await btnRotateRight.click();
    await expect(page.locator('text=Rotate Right (90° CW)')).toBeVisible();

    // Click Up & Down (180° Flip)
    await btnUpDown.click();
    await expect(page.locator('text=Up & Down (180° Flip)')).toBeVisible();

    // Click Rotate Left (90° CCW / 270°)
    await btnRotateLeft.click();
    await expect(page.locator('text=Rotate Left (90° CCW)')).toBeVisible();

    // Click Original (0° Upright)
    await btnOriginal.click();
    await expect(page.locator('text=Original Upright (0°)')).toBeVisible();

    // Click +90° stepper button
    const stepPlus = page.locator('button:has-text("+90°")');
    await stepPlus.click();
    await expect(page.locator('text=Rotate Right (90° CW)')).toBeVisible();

    // Capture visual screenshot
    await page.screenshot({
      path: 'C:/Users/GUGULOTH BHARATH/.gemini/antigravity-ide/brain/a111d2f6-1612-4be0-b780-364ca57dca90/rotate_preview_verified.png',
      fullPage: true,
    });
  });

  test('Image Rotate: uploading Photo renders live preview and rotates seamlessly', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/image/rotate`);

    // Ensure title is present
    await expect(page.locator('h1')).toContainText(/Image Rotator/i);

    // Upload minimal PNG photo
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles([createMinimalPNG()]);

    // Verify photo appears
    await expect(page.locator('text=uploaded_photo.png').first()).toBeVisible({ timeout: 5000 });

    // Verify Live Visual Preview card
    await expect(page.getByRole('heading', { name: 'Live Visual Preview' })).toBeVisible();

    // Verify Rotate buttons
    const btnRotateRight = page.locator('button:has-text("Rotate Right")');
    const btnUpDown = page.locator('button:has-text("Up & Down")');

    await btnRotateRight.click();
    await expect(page.locator('text=Rotate Right (90° CW)')).toBeVisible();

    await btnUpDown.click();
    await expect(page.locator('text=Up & Down (180° Flip)')).toBeVisible();
  });
});
