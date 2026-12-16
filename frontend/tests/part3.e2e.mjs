import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  'C:\\Users\\varsh\\.gemini\\antigravity\\brain\\3a403bf7-9e67-49c4-b111-d3d5eb6d8ed0\\screenshots\\part3';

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

function pngEvidencePayload(name = 'hinge-issue.png') {
  return {
    name,
    mimeType: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
  };
}

async function submitCustomerClaimViaUI(page, description, attachEvidence = true) {
  await page.goto(`${BASE_URL}/customer/claims/new`, { waitUntil: 'networkidle' });
  await page.locator('#claim-issue-category').selectOption('Display / Screen');
  await page.locator('#claim-description').fill(description);
  if (attachEvidence) {
    await page.getByTestId('evidence-upload-input').first().setInputFiles(pngEvidencePayload('screen-defect.png'));
    await page.getByText('screen-defect.png').waitFor({ timeout: 10000 });
  }
  await page.getByRole('button', { name: 'Review Claim' }).click();
  await page.getByRole('button', { name: 'Confirm & Submit Claim' }).click();
  await page.waitForURL('**/customer/claims/clm_*', { timeout: 10000 });
  const claimHeading = page.locator('h1', { hasText: /^CB-/ });
  await claimHeading.waitFor({ timeout: 10000 });
  await page.waitForLoadState('networkidle');

  const claimId = page.url().split('/customer/claims/')[1];
  const claimNumber = (await claimHeading.textContent()).trim();
  assert.match(claimNumber, /^CB-\d{4}-\d{6}$/);
  return { claimId, claimNumber };
}

async function run() {
  await fs.mkdir(SCREENSHOT_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox'],
  });

  const results = {};

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    attachListeners(page);

    // ─── WORKFLOW A: Customer -> Manufacturer -> Service Center -> Confirm -> Resolved -> Closed ───
    await loginViaUI(page, 'customer@claimback.demo');
    await checkViewports(page, 'customer_dashboard_live');

    const claimA = await submitCustomerClaimViaUI(
      page,
      'Horizontal flicker line appeared along lower display bezel after wake from sleep.',
      true
    );
    await checkViewports(page, 'customer_claim_details');

    await logoutViaUI(page);

    // Manufacturer reviews, approves, assigns Apex Repair Hub
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await checkViewports(page, 'manufacturer_dashboard_live');

    await page.goto(`${BASE_URL}/manufacturer/claims`, { waitUntil: 'networkidle' });
    const mfgClaimLink = page.getByRole('link', { name: claimA.claimNumber });
    await mfgClaimLink.waitFor({ timeout: 10000 });
    await mfgClaimLink.click();
    await page.waitForURL(`**/manufacturer/claims/${claimA.claimId}`, { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await checkViewports(page, 'manufacturer_claim_review');

    await page.getByRole('button', { name: 'Approve Claim' }).click();
    await page.getByText('Claim approved and ready for service assignment or resolution.').waitFor({ timeout: 10000 });

    await page.getByRole('button', { name: 'Assign Service Center' }).click();
    await page.getByText('Service center assigned and notified.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    // Service Center accepts, inspects, updates repair, submits final report
    await loginViaUI(page, 'service@apexrepair.demo');
    await page.goto(`${BASE_URL}/service-center/requests`, { waitUntil: 'networkidle' });
    await checkViewports(page, 'service_center_requests');

    const claimARow = page.locator('tr', { hasText: claimA.claimNumber });
    await claimARow.getByRole('link', { name: 'Manage Job' }).click();
    await page.waitForURL('**/service-center/requests/srv_*', { timeout: 10000 });
    await page.waitForLoadState('networkidle');
    await checkViewports(page, 'service_center_job_details');

    await page.getByRole('button', { name: 'Accept Service Assignment' }).click();
    await page.getByText('Service assignment accepted.').waitFor({ timeout: 10000 });

    await page.locator('#sc-diagnosis').fill('Faulty eDP ribbon cable and inverter controller.');
    await page.locator('#sc-condition').fill('Mint chassis, no impact or liquid marks.');
    await page.locator('#sc-findings').fill('Verified signal drop at eDP connector J3 during flex test.');
    await page.getByRole('button', { name: 'Save Inspection Findings' }).click();
    await page.getByText('Inspection recorded and manufacturer notified.').waitFor({ timeout: 10000 });

    await page.locator('#sc-repair-status').selectOption('Repair In Progress');
    await page.locator('#sc-repair-details').fill('Installing OEM shielded eDP harness.');
    await page.locator('#sc-parts-used').fill('OEM eDP Harness');
    await page.getByRole('button', { name: 'Post Repair Status Update' }).click();
    await page.getByRole('alert').getByText('Repair status updated to Repair In Progress.').waitFor({ timeout: 10000 });

    await page.locator('#sc-resolution-type').selectOption('Repaired');
    await page.locator('#sc-report-summary').fill('Replaced eDP harness and passed 4-hour thermal display burn-in.');
    await page.getByRole('button', { name: 'Submit Final Service Report' }).click();
    await page.getByText('Final service report submitted for manufacturer confirmation.').waitFor({ timeout: 10000 });

    await logoutViaUI(page);

    // Manufacturer confirms resolution -> Resolved -> Closed
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimA.claimId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Confirm Resolution (Mark Resolved)' }).click();
    await page.getByText('Claim moved to Resolved.').waitFor({ timeout: 10000 });

    await page.getByRole('button', { name: 'Close Claim' }).click();
    await page.getByText('Claim moved to Closed.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    // Customer verifies full chronological timeline up to Claim Closed
    await loginViaUI(page, 'customer@claimback.demo');
    await page.goto(`${BASE_URL}/customer/claims/${claimA.claimId}`, { waitUntil: 'networkidle' });
    for (const stepText of [
      'Claim Submitted',
      'Claim Approved',
      'Service Center Assigned',
      'Assignment Accepted',
      'Inspection Recorded',
      'Repair Status Updated',
      'Final Service Report',
      'Claim Resolved',
      'Claim Closed',
    ]) {
      await page.getByText(stepText).first().waitFor({ timeout: 10000 });
    }
    results.workflowA = `PASS (${claimA.claimNumber} Submitted -> Closed)`;

    // ─── WORKFLOW B: Rejected Claim with Mandatory Reason ───
    const claimB = await submitCustomerClaimViaUI(
      page,
      'USB-C charger port stopped outputting power after visible chassis dent.',
      false
    );
    await logoutViaUI(page);

    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimB.claimId}`, { waitUntil: 'networkidle' });
    await page.locator('#rejection-reason').fill('Physical impact damage on port enclosure is excluded under policy.');
    await page.getByRole('button', { name: 'Reject Claim' }).click();
    await page.getByText('Claim has been rejected with reason recorded.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    await loginViaUI(page, 'customer@claimback.demo');
    await page.goto(`${BASE_URL}/customer/claims/${claimB.claimId}`, { waitUntil: 'networkidle' });
    await page.getByText('Physical impact damage on port enclosure is excluded under policy.').first().waitFor({ timeout: 10000 });
    results.workflowB = `PASS (${claimB.claimNumber} Rejected cleanly)`;

    // ─── WORKFLOW C: Additional Information Request & Customer Response ───
    const claimC = await submitCustomerClaimViaUI(
      page,
      'Dead pixel cluster noticed in upper-left quadrant on dark screens.',
      false
    );
    await logoutViaUI(page);

    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimC.claimId}`, { waitUntil: 'networkidle' });
    await page.locator('#info-request-msg').fill('Please attach a close-up photo showing the pixel cluster with serial label.');
    await page.locator('#info-required-items').fill('Pixel close-up, Serial label');
    await page.getByRole('button', { name: 'Send Information Request' }).click();
    await page.getByText('Additional information request sent to customer.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    await loginViaUI(page, 'customer@claimback.demo');
    await page.goto(`${BASE_URL}/customer/claims/${claimC.claimId}`, { waitUntil: 'networkidle' });
    await page.locator('#cust-info-response').fill('Attached requested close-up pixel photo with underside serial.');
    await page.getByTestId('evidence-upload-input').first().setInputFiles(pngEvidencePayload('pixel-closeup.png'));
    await page.getByText('pixel-closeup.png').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Submit Response' }).click();
    await page.getByText('Your response and supporting evidence were submitted for manufacturer review.').waitFor({ timeout: 10000 });
    await page.getByText('Attached requested close-up pixel photo with underside serial.').first().waitFor({ timeout: 10000 });
    results.workflowC = `PASS (${claimC.claimNumber} Info request & response preserved)`;
    await logoutViaUI(page);

    // ─── WORKFLOW D: Service Assignment Decline & Reassignment ───
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimC.claimId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Approve Claim' }).click();
    await page.getByText('Claim approved and ready for service assignment or resolution.').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Assign Service Center' }).click();
    await page.getByText('Service center assigned and notified.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    await loginViaUI(page, 'service@apexrepair.demo');
    await page.goto(`${BASE_URL}/service-center/requests`, { waitUntil: 'networkidle' });
    const claimCRow = page.locator('tr', { hasText: claimC.claimNumber });
    await claimCRow.getByRole('link', { name: 'Manage Job' }).click();
    await page.waitForURL('**/service-center/requests/srv_*', { timeout: 10000 });
    await page.waitForLoadState('networkidle');

    await page.locator('#sc-decline-reason').fill('Calibration fixture under scheduled maintenance until Friday.');
    await page.getByRole('button', { name: 'Decline Assignment' }).click();
    await page.getByText('Assignment declined. Claim returned to manufacturer queue.').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    // Manufacturer sees claim back at Approved and can assign again
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimC.claimId}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Assign Service Center' }).waitFor({ timeout: 10000 });
    results.workflowD = `PASS (${claimC.claimNumber} declined -> returned to Approved for reassignment)`;
    await logoutViaUI(page);

    // ─── WORKFLOW E: Tenant & Ownership Isolation ───
    const errorsBeforeIsolation = httpErrors.length;
    await loginViaUI(page, 'manufacturer@veridian.demo');
    await page.goto(`${BASE_URL}/manufacturer/claims/${claimA.claimId}`, { waitUntil: 'networkidle' });
    await page.getByText('You do not have permission to access this claim').waitFor({ timeout: 10000 });
    await logoutViaUI(page);

    await loginViaUI(page, 'customer@claimback.demo');
    await page.goto(`${BASE_URL}/service-center/requests`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor({ timeout: 10000 });
    results.workflowE = 'PASS (Cross-manufacturer 403 enforced & Customer blocked from SC routes)';

    // Ignore intentional 403 tested in Workflow E from unexpected HTTP error failure check
    const expectedForbiddenUrls = new Set(
      httpErrors.slice(errorsBeforeIsolation).filter((e) => e.status === 403).map((e) => e.url)
    );

    // ─── WORKFLOW F: In-App Notifications & Responsive Viewports ───
    await page.goto(`${BASE_URL}/customer/notifications`, { waitUntil: 'networkidle' });
    await checkViewports(page, 'notifications_page');
    await page.getByRole('button', { name: 'Mark All Read' }).click();
    await page.getByText('Unread Only (0)').waitFor({ timeout: 10000 });
    results.workflowF = 'PASS (Live notifications rendered, read state persisted)';

    const unexpectedHttpErrors = httpErrors.filter(
      (e) =>
        !(e.url.includes('/api/v1/auth/refresh') && e.status === 401) &&
        !(e.status === 403 && expectedForbiddenUrls.has(e.url))
    );
    const unexpectedConsoleErrors = consoleErrors.filter(
      (c) => !c.text.includes('status of 401') && !c.text.includes('status of 403')
    );

    assert.equal(
      unexpectedConsoleErrors.length,
      0,
      `Console errors: ${JSON.stringify(unexpectedConsoleErrors)}`
    );
    assert.equal(pageErrors.length, 0, `Page errors: ${JSON.stringify(pageErrors)}`);
    assert.equal(networkFailures.length, 0, `Network failures: ${JSON.stringify(networkFailures)}`);
    assert.equal(
      unexpectedHttpErrors.length,
      0,
      `Unexpected HTTP errors: ${JSON.stringify(unexpectedHttpErrors)}`
    );

    console.log(JSON.stringify({ status: 'PASS', results }, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('PART 3 E2E FAILED:', err);
  console.error({ consoleErrors, pageErrors, networkFailures, httpErrors });
  process.exit(1);
});
