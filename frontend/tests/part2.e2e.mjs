import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  'C:\\Users\\varsh\\.gemini\\antigravity\\brain\\3a403bf7-9e67-49c4-b111-d3d5eb6d8ed0\\screenshots\\part2';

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
    await page.waitForTimeout(120);
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    }));
    assert.equal(
      metrics.overflow,
      false,
      `Horizontal overflow on ${slug} (${vp.name}): ${metrics.scrollWidth} > ${metrics.innerWidth}`
    );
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
}

async function logoutViaUI(page) {
  await page.getByRole('button', { name: 'Open profile menu' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login', { timeout: 10000 });
}

async function run() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox'],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    attachListeners(page);

    // =========================================================================
    // 1. Manufacturer: Product Catalog CRUD + Warranty Policies
    // =========================================================================
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.waitForURL('**/manufacturer/dashboard');

    await page.getByRole('link', { name: 'Product Catalog', exact: true }).click();
    await page.waitForURL('**/manufacturer/catalog');
    await page.getByRole('heading', { name: 'Product Catalog' }).waitFor();
    const catalogViewports = await checkViewports(page, 'mfg_catalog');

    // Create product via modal
    const modelCode = `NBS16-${Date.now().toString().slice(-4)}`;
    await page.getByRole('button', { name: 'Add Product' }).click();
    await page.getByLabel('Product name').fill('NovaBook Studio 16');
    await page.getByLabel('Brand').fill('NovaTech');
    await page.getByLabel('Model number').fill(modelCode);
    await page.getByLabel('Description').fill('Creator workstation laptop with 16-inch display.');
    await page.getByLabel('Example serial format').fill('NBS16-2026-0001');
    await page.getByRole('button', { name: 'Create product' }).click();
    await page.getByText('NovaBook Studio 16').first().waitFor({ timeout: 5000 });

    // Edit product & inspect product details
    await page.getByRole('link', { name: 'NovaBook Studio 16', exact: true }).click();
    await page.getByRole('heading', { name: 'NovaBook Studio 16' }).waitFor();
    await page.getByRole('button', { name: 'Edit Product' }).click();
    await page.getByLabel('Product name').fill('NovaBook Studio 16 OLED');
    await page.getByRole('button', { name: 'Save product changes' }).click();
    await page.getByRole('heading', { name: 'NovaBook Studio 16 OLED' }).waitFor();

    // Create Warranty Policy associating the new product
    await page.getByRole('link', { name: 'Warranty Policies', exact: true }).click();
    await page.waitForURL('**/manufacturer/policies');
    await page.getByRole('heading', { name: 'Warranty Policies' }).waitFor();
    const policyViewports = await checkViewports(page, 'mfg_policies');

    const policyCode = `NT-STU-${Date.now().toString().slice(-4)}`;
    await page.getByRole('button', { name: 'Create Warranty Policy', exact: true }).click();
    await page.getByLabel('Policy name').fill('NovaBook Studio Care');
    await page.getByLabel('Policy code').fill(policyCode);
    await page.getByLabel('NovaBook Studio 16 OLED').check();
    await page.getByRole('button', { name: 'Create warranty policy', exact: true }).click();
    await page.getByText('NovaBook Studio Care').waitFor({ timeout: 5000 });

    await logoutViaUI(page);

    // =========================================================================
    // 2. Customer: Register Product + Invoice Upload + Duplicate Check
    // =========================================================================
    await loginViaUI(page, 'customer@claimback.demo');
    await page.waitForURL('**/customer/dashboard');

    await page.getByRole('link', { name: 'Register Product', exact: true }).click();
    await page.waitForURL('**/customer/register-product');
    await page.getByRole('heading', { name: 'Register a Purchased Product' }).waitFor();
    const registerViewports = await checkViewports(page, 'customer_register_product');

    // Select newly created NovaBook Studio 16 OLED
    const selectLocator = page.getByLabel('Product');
    const optionValue = await selectLocator.evaluate((sel) => {
      const opt = Array.from(sel.options).find((o) => o.text.includes('NovaBook Studio 16 OLED'));
      return opt ? opt.value : '';
    });
    assert.ok(optionValue, 'Newly created product should appear in Customer registration catalog');
    await selectLocator.selectOption(optionValue);

    const uniqueSerial = `NBS16-2026-${Date.now().toString().slice(-5)}`;
    await page.getByLabel('Serial number').fill(uniqueSerial);
    await page.getByLabel('Purchase date').fill('2026-06-15');

    // Upload real PDF invoice via Playwright file input
    await page.locator('#reg-invoice-file').setInputFiles({
      name: 'studio16_invoice.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%ClaimBack E2E Test Invoice\n'),
    });
    await page.getByText('Uploaded').waitFor({ timeout: 5000 });

    await page.getByRole('button', { name: 'Submit Product Registration' }).click();
    await page.waitForURL('**/customer/products/*', { timeout: 10000 });
    await page.getByText('Pending Verification').first().waitFor();

    // Check duplicate serial rejection
    await page.getByRole('link', { name: 'Register Product', exact: true }).click();
    await page.waitForURL('**/customer/register-product');
    await page.getByLabel('Product').selectOption(optionValue);
    await page.getByLabel('Serial number').fill(uniqueSerial);
    await page.getByLabel('Purchase date').fill('2026-06-15');
    await page.getByRole('button', { name: 'Submit Product Registration' }).click();
    await page.getByText('Duplicate serial number registration detected').waitFor({ timeout: 5000 });

    await logoutViaUI(page);

    // =========================================================================
    // 3. Manufacturer: Verify Purchase & Issue Digital Warranty Pass
    // =========================================================================
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.waitForURL('**/manufacturer/dashboard');
    await page.getByRole('link', { name: 'Registrations', exact: true }).click();
    await page.waitForURL('**/manufacturer/registrations');

    // Find row with uniqueSerial and review
    const targetRow = page.locator('tr', { hasText: uniqueSerial });
    await targetRow.waitFor({ timeout: 5000 });
    await targetRow.getByRole('button', { name: 'Review' }).click();

    await page.getByRole('button', { name: 'Inspect Invoice' }).click();
    await page.getByText('studio16_invoice.pdf').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Close', exact: true }).first().click();

    await page.getByRole('button', { name: /Verify & Issue Warranty Pass/i }).click();
    await page.locator('tr', { hasText: uniqueSerial }).getByText('Verified').waitFor({ timeout: 5000 });
    await logoutViaUI(page);

    // =========================================================================
    // 4. Customer: My Products, Details, Eligibility, Digital Pass & Public QR
    // =========================================================================
    await loginViaUI(page, 'customer@claimback.demo');
    await page.waitForURL('**/customer/dashboard');
    await page.getByRole('link', { name: 'My Products', exact: true }).click();
    await page.waitForURL('**/customer/products');
    await page.getByRole('heading', { name: 'My Registered Products' }).waitFor();
    const myProductsViewports = await checkViewports(page, 'customer_my_products');

    // Open details for newly verified registration
    const card = page.locator('article', { hasText: uniqueSerial });
    await card.getByRole('button', { name: 'Details' }).click();
    await page.waitForURL('**/customer/products/*');
    await page.getByRole('heading', { name: 'NovaBook Studio 16 OLED' }).waitFor();

    // Run backend eligibility check
    await page.getByRole('button', { name: 'Check Warranty Eligibility' }).click();
    await page.getByText('Eligible', { exact: true }).waitFor({ timeout: 5000 });

    // View Digital Warranty Pass
    await page.getByRole('link', { name: /Digital Warranty Pass/i }).click();
    await page.waitForURL('**/customer/warranties/*/pass');
    await page.getByText('Digital Warranty Pass').first().waitFor();
    const passViewports = await checkViewports(page, 'digital_warranty_pass');

    // Verify SVG QR code is rendered
    const svgCount = await page.locator('svg').count();
    assert.ok(svgCount >= 1, 'QR code SVG must be rendered on Digital Warranty Pass');

    const verifyHref = await page
      .getByRole('link', { name: /Open Public Verification/i })
      .getAttribute('href');
    assert.ok(verifyHref && verifyHref.startsWith('/verify/'), 'Public verification href expected');

    // Log out and open public QR verification route unauthenticated
    await logoutViaUI(page);
    await page.goto(`${BASE_URL}${verifyHref}`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'NovaBook Studio 16 OLED' }).waitFor();
    await page.getByText('Valid', { exact: true }).waitFor();
    const publicQrViewports = await checkViewports(page, 'public_qr_verify');

    // Confirm customer email & full serial are NOT exposed on public QR page
    const publicBodyText = await page.locator('body').innerText();
    assert.ok(!publicBodyText.includes('customer@claimback.demo'), 'Customer email must not appear on public QR page');
    assert.ok(!publicBodyText.includes(uniqueSerial), 'Full unmasked serial must not appear on public QR page');

    // Verify invalid token state
    await page.goto(`${BASE_URL}/verify/invalid_nonexistent_token_999`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Warranty Verification Failed' }).waitFor();

    // =========================================================================
    // 5. Console & Network Audit
    // =========================================================================
    const unexpectedHttpErrors = httpErrors.filter(
      (e) =>
        !(e.url.includes('/api/v1/auth/refresh') && e.status === 401) &&
        !(e.url.includes('/api/v1/registrations') && e.status === 409) &&
        !(e.url.includes('/api/v1/public/warranty/invalid_nonexistent_token_999') && e.status === 404)
    );
    const unexpectedConsoleErrors = consoleErrors.filter(
      (c) =>
        !c.text.includes('status of 401') &&
        !c.text.includes('status of 409') &&
        !c.text.includes('status of 404')
    );

    assert.equal(pageErrors.length, 0, `Unexpected pageErrors: ${JSON.stringify(pageErrors)}`);
    assert.equal(networkFailures.length, 0, `Unexpected networkFailures: ${JSON.stringify(networkFailures)}`);
    assert.equal(unexpectedHttpErrors.length, 0, `Unexpected HTTP errors: ${JSON.stringify(unexpectedHttpErrors)}`);
    assert.equal(
      unexpectedConsoleErrors.length,
      0,
      `Unexpected console errors: ${JSON.stringify(unexpectedConsoleErrors)}`
    );

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          viewports: {
            mfgCatalog: catalogViewports,
            mfgPolicies: policyViewports,
            customerRegister: registerViewports,
            customerMyProducts: myProductsViewports,
            digitalPass: passViewports,
            publicQrVerify: publicQrViewports,
          },
          consoleAudit: {
            pageErrors: [],
            networkFailures: [],
            unexpectedHttpErrors: [],
            unexpectedConsoleErrors: [],
            expectedAuthAndNegativeChecks: httpErrors.length,
          },
        },
        null,
        2
      )
    );

    await context.close();
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('Part 2 E2E Failed:', err);
  process.exit(1);
});
