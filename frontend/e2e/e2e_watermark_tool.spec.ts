import { test, expect } from '@playwright/test';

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
    name: 'document_to_watermark.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdfContent),
  };
}

test.describe('PDF Watermark — Continuous Background Pattern & Controls', () => {
  test('renders live watermark preview with continuous background pattern and full controls', async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/tools/pdf/watermark`);

    // Verify title & description
    await expect(page.locator('h1')).toContainText(/PDF Watermark/i);

    // Upload sample PDF
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles([createMinimalPDF()]);

    // Verify uploaded document appears in file list
    await expect(page.locator('text=document_to_watermark.pdf').first()).toBeVisible({ timeout: 5000 });

    // Verify Live Watermark Preview heading
    await expect(page.getByRole('heading', { name: 'Live Watermark Preview' })).toBeVisible();

    // Verify Sample document or uploaded preview has the continuous watermark
    await expect(page.locator('text=Continuous Background Pattern')).toBeVisible();

    // Verify Watermark Text field and change to 'CONFIDENTIAL'
    const textInput = page.locator('input[placeholder*="WATERMARK"]');
    await expect(textInput).toBeVisible();
    await textInput.fill('CONFIDENTIAL');

    // Verify Pattern Style buttons
    await expect(page.locator('button:has-text("Continuous Grid")')).toBeVisible();
    await expect(page.locator('button:has-text("Dense Mesh")')).toBeVisible();
    await expect(page.locator('button:has-text("Single Center")')).toBeVisible();

    // Click Dense Mesh and then Continuous Grid
    await page.locator('button:has-text("Dense Mesh")').click();
    await expect(page.locator('text=Dense Security Mesh')).toBeVisible();

    await page.locator('button:has-text("Continuous Grid")').click();
    await expect(page.locator('text=Continuous Background Pattern')).toBeVisible();

    // Verify Rotation Buttons
    await expect(page.getByRole('button', { name: '45°', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '30°', exact: true })).toBeVisible();

    // Verify Layer Placement buttons
    await expect(page.locator('button:has-text("Background (Behind Text)")')).toBeVisible();
    await expect(page.locator('button:has-text("Foreground (Over Content)")')).toBeVisible();

    // Capture visual screenshot
    await page.screenshot({
      path: 'C:/Users/GUGULOTH BHARATH/.gemini/antigravity-ide/brain/a111d2f6-1612-4be0-b780-364ca57dca90/watermark_continuous_verified.png',
      fullPage: true,
    });
  });
});
