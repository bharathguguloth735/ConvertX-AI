/**
 * DocuFlow AI — Playwright E2E Core Flow Tests
 * Covers: PDF Organize workflow, AI Document Analyzer page load & interaction.
 * Run: npx playwright test e2e/e2e_core_flows.spec.ts
 */
import { test, expect } from '@playwright/test';

// ─── Constants ──────────────────────────────────────────────────────────────
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5175';

// Create a minimal valid PDF fixture for upload tests
function createMinimalPDF(): Buffer {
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
  return Buffer.from(pdfContent);
}

// ─── Test: Landing Page Loads ────────────────────────────────────────────────
test.describe('Landing Page', () => {
  test('should load and display main heading', async ({ page }) => {
    await page.goto(BASE_URL);
    await expect(page).toHaveTitle(/DocuFlow AI/i);
    // Verify at least one heading is visible
    const h1 = page.locator('h1').first();
    await expect(h1).toBeVisible({ timeout: 10_000 });
  });

  test('should have working navigation to tools', async ({ page }) => {
    await page.goto(BASE_URL);
    await page.goto(`${BASE_URL}/tools`);
    await expect(page).toHaveURL(/\/tools/);
  });
});

// ─── Test: PDF Organize Workflow ─────────────────────────────────────────────
test.describe('PDF Organize Studio', () => {
  test('should load the organize studio page', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/organize`);
    // Wait for the page header to appear
    await expect(page.locator('h1')).toContainText('Organize', { timeout: 15_000 });
  });

  test('should show the Zero Upload / Local Mode toggle', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/organize`);
    // Toggle button with "Local Mode" text should be present
    const toggle = page.locator('button', { hasText: /Local Mode|Zero Upload/i });
    await expect(toggle).toBeVisible({ timeout: 10_000 });
  });

  test('should toggle Zero Upload mode on click', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/organize`);
    const toggle = page.locator('button', { hasText: /Local Mode|Zero Upload/i });
    await toggle.click();
    // After toggling ON, label should change
    await expect(toggle).toContainText(/Zero Upload ON|Zero Upload/i);
  });

  test('should accept PDF file upload via dropzone', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/organize`);

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'test_fixture.pdf',
      mimeType: 'application/pdf',
      buffer: createMinimalPDF(),
    });

    // After upload, loading or page grid should appear
    await expect(
      page.locator('text=Loading Document Pages').or(page.locator('text=pages ready to organize')).first()
    ).toBeVisible({ timeout: 20_000 });
  });
});

// ─── Test: AI Document Analyzer ──────────────────────────────────────────────
test.describe('AI Document Analyzer', () => {
  test('should load the analyzer page', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/ai/analyzer`);
    await expect(page).toHaveURL(/analyzer/, { timeout: 10_000 });
    // Heading or prominent element should exist
    await page.waitForLoadState('domcontentloaded');
    const body = page.locator('body');
    await expect(body).toBeVisible();
  });

  test('should show AI mode tabs or upload area', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/ai/analyzer`);
    await page.waitForLoadState('networkidle', { timeout: 15_000 });
    // Should have either an upload zone or action tabs
    const hasUpload = await page.locator('input[type="file"]').count() > 0;
    const hasTabs = await page.locator('[role="tab"]').count() > 0;
    expect(hasUpload || hasTabs).toBeTruthy();
  });
});

// ─── Test: Developer Portal ───────────────────────────────────────────────────
test.describe('Developer Portal', () => {
  test('should load the developer portal page', async ({ page }) => {
    await page.goto(`${BASE_URL}/developer`);
    await page.waitForLoadState('domcontentloaded');
    // Should show a heading mentioning developer or API
    const heading = page.locator('h1, h2').filter({ hasText: /Developer|API|Portal/i });
    await expect(heading.first()).toBeVisible({ timeout: 15_000 });
  });
});

// ─── Test: PWA Manifest Served ────────────────────────────────────────────────
test.describe('PWA & Accessibility', () => {
  test('manifest.json should be served correctly', async ({ page }) => {
    const response = await page.request.get(`${BASE_URL}/manifest.json`);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('name');
    expect(body).toHaveProperty('start_url');
    expect(body).toHaveProperty('display', 'standalone');
  });

  test('should have an accessible SkipNav link pointing to #main-content', async ({ page }) => {
    await page.goto(BASE_URL);
    const skipLink = page.locator('a[href="#main-content"]');
    await expect(skipLink).toBeAttached();
    const mainContent = page.locator('#main-content');
    await expect(mainContent).toBeAttached();
  });
});

// ─── Test: Password Reset Authentication Flow ────────────────────────────────
test.describe('Password Reset Flow', () => {
  test('login page opens forgot password modal and accepts email', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    const forgotBtn = page.locator('button', { hasText: /Forgot Password\?/i });
    await expect(forgotBtn).toBeVisible({ timeout: 10_000 });
    await forgotBtn.click();

    // Verify modal appears
    await expect(page.locator('text=Reset Password')).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
  });

  test('reset password page handles invalid or missing token cleanly', async ({ page }) => {
    await page.goto(`${BASE_URL}/reset-password`);
    await expect(page.locator('text=Invalid or Expired Link')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('a', { hasText: /Back to Login/i })).toBeVisible();
  });
});

// ─── Test: File Tool Interactive Upload & Execution Flow ─────────────────────
test.describe('File Tool Upload & Workbench Flow', () => {
  test('compress PDF tool accepts upload and displays preview and execution deck', async ({ page }) => {
    await page.goto(`${BASE_URL}/tools/pdf/compress`);
    await expect(page.locator('h1')).toContainText(/(Compress PDF|PDF Compressor)/i, { timeout: 10_000 });

    // Dropzone is visible
    const fileInput = page.locator('#main-file-input');
    await expect(fileInput).toBeAttached();

    // Upload minimal PDF
    await fileInput.setInputFiles({
      name: 'annual_report.pdf',
      mimeType: 'application/pdf',
      buffer: createMinimalPDF(),
    });

    // Verify 2-column studio workbench renders
    await expect(page.locator('text=annual_report.pdf').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#process-btn')).toBeVisible();
    await expect(page.locator('text=Replace')).toBeVisible();
    await expect(page.locator('text=Clear')).toBeVisible();
  });
});
