import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  'C:\\Users\\varsh\\.gemini\\antigravity\\brain\\3a403bf7-9e67-49c4-b111-d3d5eb6d8ed0\\screenshots\\part4';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 812 },
];

const consoleErrors = [];
const pageErrors = [];
const networkFailures = [];
const httpErrors = [];

function attachListeners(page) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push({ url: page.url(), text: msg.text() });
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push({ url: page.url(), message: err.message });
  });
  page.on('requestfailed', (req) => {
    if (req.url().startsWith('chrome-extension://')) return;
    networkFailures.push({
      url: req.url(),
      method: req.method(),
      failure: req.failure()?.errorText || 'unknown',
    });
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      httpErrors.push({
        url: res.url(),
        status: res.status(),
        method: res.request().method(),
        pageUrl: page.url(),
      });
    }
  });
}

async function checkViewports(page, slug) {
  const out = {};
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const metrics = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      const brokenImages = imgs.filter((img) => !img.complete || img.naturalWidth === 0).length;
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        brokenImages,
      };
    });
    assert.equal(
      metrics.overflow,
      false,
      `Horizontal overflow on ${slug} (${vp.name}): ${metrics.scrollWidth} > ${metrics.innerWidth}`
    );
    assert.equal(metrics.brokenImages, 0, `Broken images detected on ${slug} (${vp.name})`);
    const file = path.join(SCREENSHOT_DIR, `${slug}_${vp.name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    out[vp.name] = { ...metrics, screenshot: file };
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  return out;
}

async function loginViaUI(page, email, password = 'ClaimBack@2026') {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForFunction(() => !window.location.pathname.endsWith('/login'), { timeout: 10000 });
  await page.locator('h1').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(250);
  await page.waitForLoadState('networkidle');
}

async function logoutViaUI(page) {
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login', { timeout: 10000 });
}

async function triggerCsvDownload(page, buttonName = 'Export CSV') {
  const btn = page.getByRole('button', { name: buttonName });
  await btn.waitFor({ state: 'visible', timeout: 10000 });
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }),
    btn.click(),
  ]);
  const filename = download.suggestedFilename();
  assert.ok(filename.endsWith('.csv'), `Expected .csv download, got ${filename}`);
  await page.getByText(`Downloaded ${filename}`).waitFor({ timeout: 10000 });
  return filename;
}

async function run() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox'],
  });

  const summary = {
    downloads: [],
    viewports: {},
  };

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    attachListeners(page);

    // 1. CUSTOMER: Analytics + Date Validation + Exports + Route Guards
    await loginViaUI(page, 'customer@claimback.demo');
    await page.goto(`${BASE_URL}/customer/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Analytics & Operational Reporting').waitFor({ timeout: 10000 });
    await page.getByText('Registered Products').first().waitFor({ timeout: 10000 });

    // Date range preset + client-side validation on inverted dates
    await page.locator('#analytics-date-preset').selectOption('30d');
    await page.waitForLoadState('networkidle');
    await page.getByText('Range: 30d (UTC)').waitFor({ timeout: 10000 });

    await page.locator('#analytics-date-preset').selectOption('custom');
    await page.locator('#analytics-from-date').fill('2026-12-20');
    await page.locator('#analytics-to-date').fill('2026-12-01');
    await page.getByRole('button', { name: 'Apply Range' }).click();
    await page.getByText('Start date must be on or before End date.').waitFor({ timeout: 5000 });

    // Empty future valid custom date range renders cleanly without crash
    await page.locator('#analytics-from-date').fill('2035-01-01');
    await page.locator('#analytics-to-date').fill('2035-01-31');
    await page.getByRole('button', { name: 'Apply Range' }).click();
    await page.waitForLoadState('networkidle');
    await page.getByText('Range: custom (UTC)').waitFor({ timeout: 10000 });

    await page.getByRole('button', { name: 'Reset' }).click();
    await page.waitForLoadState('networkidle');

    summary.viewports.customerAnalytics = await checkViewports(page, 'analytics_customer');
    summary.downloads.push(await triggerCsvDownload(page, 'Export Analytics CSV'));

    // Customer My Claims CSV export
    await page.goto(`${BASE_URL}/customer/claims`, { waitUntil: 'networkidle' });
    summary.downloads.push(await triggerCsvDownload(page, 'Export CSV'));

    // Customer blocked from platform Audit Logs and Scheduled Jobs routes
    await page.goto(`${BASE_URL}/audit-logs`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor({ timeout: 10000 });
    await page.goto(`${BASE_URL}/admin/scheduled-jobs`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor({ timeout: 10000 });

    await logoutViaUI(page);

    // 2. MANUFACTURER 1 (NovaTech): Analytics + Audit Logs + Exports
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Scoped metrics for NovaTech Electronics').waitFor({ timeout: 10000 });
    summary.viewports.manufacturerAnalytics = await checkViewports(page, 'analytics_manufacturer');
    summary.downloads.push(await triggerCsvDownload(page, 'Export Analytics CSV'));

    await page.goto(`${BASE_URL}/manufacturer/catalog`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Product Catalog' }).waitFor({ timeout: 10000 });
    await page.waitForLoadState('networkidle');
    summary.downloads.push(await triggerCsvDownload(page, 'Export CSV'));

    await page.goto(`${BASE_URL}/manufacturer/claims`, { waitUntil: 'networkidle' });
    summary.downloads.push(await triggerCsvDownload(page, 'Export CSV'));

    await page.goto(`${BASE_URL}/audit-logs`, { waitUntil: 'networkidle' });
    await page.getByText('Immutable Audit Logs').waitFor({ timeout: 10000 });
    await page.locator('#audit-action').fill('CSV_EXPORT_GENERATED');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Inspect' }).first().click();
    await page.getByText('Request ID', { exact: true }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await logoutViaUI(page);

    // 3. MANUFACTURER 2 (Veridian): Tenant Isolation in UI
    await loginViaUI(page, 'manufacturer@veridian.demo');
    await page.goto(`${BASE_URL}/manufacturer/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Scoped metrics for Veridian Hardware Systems').waitFor({ timeout: 10000 });
    await page.getByText('Claims Received').waitFor({ timeout: 10000 });
    const claimsReceivedZero = await page.locator('article, div').filter({ hasText: 'Claims Received' }).first().textContent();
    assert.ok(claimsReceivedZero.includes('0'), 'Veridian should have 0 claims received');
    await logoutViaUI(page);

    // 4. RETAILER: Analytics & Export
    await loginViaUI(page, 'retailer@circuitlane.demo');
    await page.goto(`${BASE_URL}/retailer/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Scoped metrics for CircuitLane Retail').waitFor({ timeout: 10000 });
    summary.downloads.push(await triggerCsvDownload(page, 'Export Analytics CSV'));
    await logoutViaUI(page);

    // 5. SERVICE CENTER: Analytics, Viewports & Requests CSV Export
    await loginViaUI(page, 'service@apexrepair.demo');
    await page.goto(`${BASE_URL}/service-center/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Scoped metrics for Apex Repair Hub').waitFor({ timeout: 10000 });
    summary.viewports.serviceCenterAnalytics = await checkViewports(page, 'analytics_service_center');
    await page.goto(`${BASE_URL}/service-center/requests`, { waitUntil: 'networkidle' });
    summary.downloads.push(await triggerCsvDownload(page, 'Export CSV'));
    await logoutViaUI(page);

    // 6. SUPER ADMIN: Platform Analytics, Audit Logs (viewports + filters + CSV), Scheduled Jobs (config + manual trigger)
    await loginViaUI(page, 'admin@claimback.demo');
    await page.goto(`${BASE_URL}/admin/analytics`, { waitUntil: 'networkidle' });
    await page.getByText('Platform-wide operational metrics across tenants').waitFor({ timeout: 10000 });
    summary.viewports.superAdminAnalytics = await checkViewports(page, 'analytics_super_admin');
    summary.downloads.push(await triggerCsvDownload(page, 'Export Analytics CSV'));

    await page.goto(`${BASE_URL}/admin/audit-logs`, { waitUntil: 'networkidle' });
    await page.getByText('Immutable Audit Logs').waitFor({ timeout: 10000 });
    summary.viewports.auditLogsAdmin = await checkViewports(page, 'audit_logs_admin');
    summary.downloads.push(await triggerCsvDownload(page, 'Export Audit CSV'));

    await page.goto(`${BASE_URL}/admin/scheduled-jobs`, { waitUntil: 'networkidle' });
    await page.getByText('Scheduled Jobs & Warranty Reminders').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Save Configuration' }).first().click();
    await page.getByText('Scheduled job configuration saved.').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Run Job Now' }).first().click();
    await page.getByText(/Job executed: processed/).waitFor({ timeout: 10000 });
    summary.viewports.scheduledJobsAdmin = await checkViewports(page, 'scheduled_jobs_admin');

    await logoutViaUI(page);
    await context.close();

    const unexpectedHttpErrors = httpErrors.filter(
      (e) => !(e.url.includes('/api/v1/auth/refresh') && e.status === 401 && e.pageUrl.includes('/login'))
    );
    const unexpectedConsoleErrors = consoleErrors.filter(
      (c) => !(c.text.includes('status of 401') && c.url.includes('/login'))
    );

    assert.equal(
      unexpectedConsoleErrors.length,
      0,
      `Unexpected console errors: ${JSON.stringify(unexpectedConsoleErrors)}`
    );
    assert.equal(pageErrors.length, 0, `Unexpected page errors: ${JSON.stringify(pageErrors)}`);
    assert.equal(networkFailures.length, 0, `Unexpected network failures: ${JSON.stringify(networkFailures)}`);
    assert.equal(
      unexpectedHttpErrors.length,
      0,
      `Unexpected HTTP >=400 errors: ${JSON.stringify(unexpectedHttpErrors)}`
    );

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          part: 'Part 4 Playwright E2E',
          downloadsCount: summary.downloads.length,
          downloads: summary.downloads,
          screenshotDir: SCREENSHOT_DIR,
          viewportsChecked: Object.keys(summary.viewports),
          unexpectedConsoleErrors: unexpectedConsoleErrors.length,
          pageErrors: pageErrors.length,
          networkFailures: networkFailures.length,
          unexpectedHttpErrors: unexpectedHttpErrors.length,
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('PART 4 E2E FAILURE:', err);
  console.error('Console errors:', consoleErrors);
  console.error('Page errors:', pageErrors);
  console.error('Network failures:', networkFailures);
  console.error('HTTP errors:', httpErrors);
  process.exit(1);
});
