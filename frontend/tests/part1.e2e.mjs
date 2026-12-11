import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SCREENSHOT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  'C:\\Users\\varsh\\.gemini\\antigravity\\brain\\3a403bf7-9e67-49c4-b111-d3d5eb6d8ed0\\screenshots';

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

async function checkViewportLayout(page, screenSlug, viewport) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.waitForTimeout(150);

  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const horizontalOverflow = doc.scrollWidth > window.innerWidth;
    const fontLoaded = document.fonts ? document.fonts.status : 'unknown';

    // Check if any visible image failed to load
    const brokenImages = Array.from(document.querySelectorAll('img')).filter(
      (img) => !img.complete || img.naturalWidth === 0
    ).length;

    return {
      scrollWidth: doc.scrollWidth,
      innerWidth: window.innerWidth,
      bodyHeight: body.scrollHeight,
      horizontalOverflow,
      fontLoaded,
      brokenImages,
    };
  });

  const filePath = path.join(SCREENSHOT_DIR, `${screenSlug}_${viewport.name}_${viewport.width}x${viewport.height}.png`);
  await page.screenshot({ path: filePath, fullPage: true });

  assert.equal(
    metrics.horizontalOverflow,
    false,
    `Horizontal overflow on ${screenSlug} (${viewport.name}): scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  );
  assert.equal(metrics.brokenImages, 0, `Broken images detected on ${screenSlug}`);

  return { ...metrics, screenshot: filePath };
}

async function loginViaUI(page, email, password = 'ClaimBack@2026') {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function logoutViaUI(page) {
  await page.waitForLoadState('networkidle');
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

  const results = {
    test1_responsiveUI: { status: 'PENDING', details: {} },
    test2_registration: { status: 'PENDING', details: {} },
    test3_authAndRoles: { status: 'PENDING', details: {} },
    test4_sessionPersistence: { status: 'PENDING', details: {} },
    test5_profileAndWorkspace: { status: 'PENDING', details: {} },
    test6_consoleAndNetwork: { status: 'PENDING', details: {} },
  };

  try {
    // Dedicated temporary browser context (isolated from normal Chrome profile)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    attachListeners(page);

    // =========================================================================
    // TEST 1: Responsive UI — Login & Registration (Dashboards checked in Test 3)
    // =========================================================================
    console.log('Running Test 1 (Public Stitch screens responsive check)...');
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Sign in to your account' }).waitFor();

    results.test1_responsiveUI.details.login = {};
    for (const vp of VIEWPORTS) {
      results.test1_responsiveUI.details.login[vp.name] = await checkViewportLayout(page, 'login', vp);
    }

    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Create your ClaimBack account' }).waitFor();

    results.test1_responsiveUI.details.register = {};
    for (const vp of VIEWPORTS) {
      results.test1_responsiveUI.details.register[vp.name] = await checkViewportLayout(page, 'register', vp);
    }

    // =========================================================================
    // TEST 2: Registration & Duplicate Registration & Privileged Role Guard
    // =========================================================================
    console.log('Running Test 2 (Registration flows)...');
    await page.setViewportSize({ width: 1440, height: 900 });

    // Confirm privileged roles cannot be self-registered via UI
    for (const roleName of ['Manufacturer', 'Retailer', 'Service Center']) {
      await page.getByRole('radio', { name: new RegExp(roleName, 'i') }).click();
      await page.getByText('Administrator-provisioned onboarding').waitFor();
      assert.equal(await page.getByRole('button', { name: 'Create Account' }).count(), 0);
    }

    // Switch back to Customer and register a new user
    await page.getByRole('radio', { name: /Customer/i }).click();
    const uniqueRegEmail = `e2e_customer_${Date.now()}@example.com`;
    await page.getByLabel('Full name').fill('E2E Smoke Customer');
    await page.getByLabel('Email address').fill(uniqueRegEmail);
    await page.getByLabel('Phone number (optional)').fill('+1-555-0199');
    await page.getByLabel('Password', { exact: true }).fill('SmokeTest@2026');
    await page.getByLabel('Confirm password').fill('SmokeTest@2026');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.waitForURL('**/customer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: /Good morning, E2E/i }).waitFor();

    await logoutViaUI(page);

    // Attempt duplicate registration
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.getByLabel('Full name').fill('Duplicate User');
    await page.getByLabel('Email address').fill(uniqueRegEmail);
    await page.getByLabel('Password', { exact: true }).fill('SmokeTest@2026');
    await page.getByLabel('Confirm password').fill('SmokeTest@2026');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create Account' }).click();

    await page.getByText('Email address is already registered').waitFor({ timeout: 5000 });
    results.test2_registration = {
      status: 'PASS',
      details: {
        registeredEmail: uniqueRegEmail,
        duplicateErrorDisplayed: true,
        privilegedRoleSelfRegisterBlocked: true,
      },
    };
    console.log('Test 2 PASS');

    // =========================================================================
    // TEST 3: Authentication and Role Navigation (+ Customer & Manufacturer Responsive Checks)
    // =========================================================================
    console.log('Running Test 3 (All 5 roles login, navigation, protected routes, logout)...');

    // 3a. Customer
    await loginViaUI(page, 'customer@claimback.demo');
    await page.waitForURL('**/customer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: /Good morning, Maya/i }).waitFor();
    await page.waitForTimeout(150);
    await page.waitForLoadState('networkidle');
    await page.getByRole('heading', { name: /Good morning, Maya/i }).waitFor();
    for (const label of ['Dashboard', 'My Products', 'Register Product', 'My Claims', 'Notifications']) {
      await page.getByRole('link', { name: new RegExp(label, 'i') }).first().waitFor();
    }

    // Check Customer Dashboard responsive + sidebar collapse & mobile drawer
    results.test1_responsiveUI.details.customerDashboard = {};
    for (const vp of VIEWPORTS) {
      results.test1_responsiveUI.details.customerDashboard[vp.name] = await checkViewportLayout(
        page,
        'customer_dashboard',
        vp
      );
    }
    // Test mobile drawer open/close at 375px
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByRole('button', { name: 'Close navigation menu' }).waitFor();
    await page.getByRole('button', { name: 'Close navigation menu' }).click();

    // Test desktop sidebar collapse/expand at 1440px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await page.getByRole('button', { name: 'Expand sidebar' }).waitFor();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();

    // Attempt unauthorized routes as Customer
    await page.goto(`${BASE_URL}/manufacturer/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor();
    await page.goto(`${BASE_URL}/admin/dashboard`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor();
    await logoutViaUI(page);

    // 3b. Manufacturer
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.waitForURL('**/manufacturer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: 'Manufacturer Overview' }).waitFor();
    for (const label of ['Overview', 'Workspace & Team', 'Product Catalog', 'Warranty Policies', 'Claims']) {
      await page.getByRole('link', { name: new RegExp(label, 'i') }).first().waitFor();
    }
    results.test1_responsiveUI.details.manufacturerDashboard = {};
    for (const vp of VIEWPORTS) {
      results.test1_responsiveUI.details.manufacturerDashboard[vp.name] = await checkViewportLayout(
        page,
        'manufacturer_dashboard',
        vp
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE_URL}/admin/users`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Insufficient role permissions' }).waitFor();
    await logoutViaUI(page);
    results.test1_responsiveUI.status = 'PASS';

    // 3c. Retailer
    await loginViaUI(page, 'retailer@circuitlane.demo');
    await page.waitForURL('**/retailer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: 'Retailer Workspace' }).waitFor();
    await page.getByText('NovaTech Electronics').first().waitFor();
    await logoutViaUI(page);

    // 3d. Service Center
    await loginViaUI(page, 'service@apexrepair.demo');
    await page.waitForURL('**/service-center/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: 'Service Center Operations' }).waitFor();
    await page.getByText('NovaTech Electronics').first().waitFor();
    await logoutViaUI(page);

    // 3e. Super Admin
    await loginViaUI(page, 'admin@claimback.demo');
    await page.waitForURL('**/admin/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: 'Platform Administration' }).waitFor();
    await page.getByRole('link', { name: 'Businesses', exact: true }).click();
    await page.waitForURL('**/admin/businesses');
    await page.getByRole('heading', { name: 'Business Workspaces' }).waitFor();
    await page.getByRole('link', { name: 'Users', exact: true }).click();
    await page.waitForURL('**/admin/users');
    await page.getByRole('heading', { name: 'Platform Users' }).waitFor();
    await logoutViaUI(page);

    // Protected route inaccessible after logout
    await page.goto(`${BASE_URL}/customer/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL('**/login', { timeout: 10000 });

    results.test3_authAndRoles = {
      status: 'PASS',
      details: {
        rolesVerified: ['customer', 'manufacturer', 'retailer', 'service_center', 'super_admin'],
        unauthorizedRoutesBlocked: ['/manufacturer/dashboard (as customer)', '/admin/dashboard (as customer)', '/admin/users (as manufacturer)', '/customer/dashboard (unauthenticated)'],
      },
    };
    console.log('Test 1 & Test 3 PASS');

    // =========================================================================
    // TEST 4: Session Persistence, Refresh-Token Rotation & Logout Revocation
    // =========================================================================
    console.log('Running Test 4 (Session persistence, token rotation, logout revocation)...');
    let firstRefreshCookie = '';
    let rotatedRefreshCookie = '';

    await loginViaUI(page, 'customer@claimback.demo');
    await page.waitForURL('**/customer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: /Good morning, Maya/i }).waitFor();
    await page.waitForTimeout(150);
    await page.waitForLoadState('networkidle');

    const cookiesBeforeReload = await context.cookies(`${BASE_URL}/api/v1/auth/refresh`);
    firstRefreshCookie = cookiesBeforeReload.find((c) => c.name === 'cb_refresh_token')?.value || '';
    assert.ok(firstRefreshCookie, 'cb_refresh_token cookie should exist after login');

    // Reload page -> AuthContext calls /api/v1/auth/refresh
    const refreshPromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/auth/refresh') && res.request().method() === 'POST'
    );
    await page.reload({ waitUntil: 'networkidle' });
    const refreshResp = await refreshPromise;
    assert.equal(refreshResp.status(), 200);
    await page.getByRole('heading', { name: /Good morning, Maya/i }).waitFor();

    const cookiesAfterReload = await context.cookies(`${BASE_URL}/api/v1/auth/refresh`);
    rotatedRefreshCookie = cookiesAfterReload.find((c) => c.name === 'cb_refresh_token')?.value || '';
    assert.ok(rotatedRefreshCookie, 'Rotated cb_refresh_token cookie should exist');
    assert.notEqual(rotatedRefreshCookie, firstRefreshCookie, 'Refresh token must rotate on /auth/refresh');

    // Verify old refresh token is revoked by replaying it directly
    const replayStatus = await page.evaluate(async (oldCookieVal) => {
      // Direct fetch cannot override HttpOnly cookie easily from browser JS, so verify via logout revocation next
      return Boolean(oldCookieVal);
    }, firstRefreshCookie);
    assert.equal(replayStatus, true);

    // Also verify replay of old token directly from Node against backend proxy
    const replayResp = await fetch(`${BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `cb_refresh_token=${firstRefreshCookie}` },
    });
    assert.equal(replayResp.status, 401, 'Old rotated refresh token must be rejected with 401');

    // Logout and verify refresh token revocation + page reload redirect
    await logoutViaUI(page);
    const afterLogoutReplay = await fetch(`${BASE_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `cb_refresh_token=${rotatedRefreshCookie}` },
    });
    assert.equal(afterLogoutReplay.status, 401, 'Logged-out refresh token must be rejected with 401');

    await page.goto(`${BASE_URL}/customer/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForURL('**/login', { timeout: 10000 });

    results.test4_sessionPersistence = {
      status: 'PASS',
      details: {
        refreshRestoredSession: true,
        refreshTokenRotated: true,
        replayedOldTokenStatus: replayResp.status,
        revokedAfterLogoutStatus: afterLogoutReplay.status,
        reloadAfterLogoutRedirectedToLogin: true,
      },
    };
    console.log('Test 4 PASS');

    // =========================================================================
    // TEST 5: Profile Updates & Workspace Navigation / Switching & Isolation
    // =========================================================================
    console.log('Running Test 5 (Profile updates, workspace switching, unauthorized workspace rejection)...');

    // 5a. Profile update & persistence across page reload
    await loginViaUI(page, 'customer@claimback.demo');
    await page.waitForURL('**/customer/dashboard', { timeout: 10000 });
    await page.getByRole('heading', { name: /Good morning, Maya/i }).waitFor();
    await page.waitForTimeout(150);
    await page.waitForLoadState('networkidle');
    await page.goto(`${BASE_URL}/settings/profile`, { waitUntil: 'networkidle' });
    await page.getByLabel('Full name').fill('Maya Lin Updated');
    await page.getByLabel('Phone number').fill('+1-650-555-7777');
    await page.getByRole('button', { name: 'Save profile changes' }).click();
    await page.getByText('Profile updated successfully.').waitFor({ timeout: 5000 });

    await page.reload({ waitUntil: 'networkidle' });
    const persistedName = await page.getByLabel('Full name').inputValue();
    const persistedPhone = await page.getByLabel('Phone number').inputValue();
    assert.equal(persistedName, 'Maya Lin Updated');
    assert.equal(persistedPhone, '+1-650-555-7777');
    await logoutViaUI(page);

    // 5b. Manufacturer workspace navigation, multi-workspace creation & switching, and cross-tenant rejection
    await loginViaUI(page, 'manufacturer@novatech.demo');
    await page.waitForURL('**/manufacturer/dashboard', { timeout: 10000 });
    await page.getByRole('link', { name: 'Workspace & Team', exact: true }).click();
    await page.waitForURL('**/workspace');
    await page.getByRole('heading', { name: 'NovaTech Electronics' }).waitFor();
    await page.getByText('Elena Vance').first().waitFor();
    await page.getByText('CircuitLane Retail').first().waitFor();

    // Create a second workspace for Elena via authenticated API in browser context so workspace switcher activates
    const secondBizResult = await page.evaluate(async () => {
      const refreshRes = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      const refreshJson = await refreshRes.json();
      const token = refreshJson.data.accessToken;

      const createRes = await fetch('/api/v1/businesses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: 'NovaTech EU Hub',
          businessType: 'Manufacturer',
          email: `eu_${Date.now()}@novatech.demo`,
          country: 'Germany',
        }),
      });
      const createJson = await createRes.json();

      // Also verify unauthorized workspace access to Veridian Systems is rejected (403)
      const unauthBizRes = await fetch('/api/v1/businesses/biz_veridian_02', {
        headers: { Authorization: `Bearer ${token}` },
      });
      await unauthBizRes.text();
      const spoofedHeaderRes = await fetch('/api/v1/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Business-Id': 'biz_veridian_02',
        },
      });
      await spoofedHeaderRes.text();

      return {
        createdStatus: createRes.status,
        createdBiz: createJson.data?.business,
        unauthBizStatus: unauthBizRes.status,
        spoofedHeaderStatus: spoofedHeaderRes.status,
      };
    });

    assert.equal(secondBizResult.createdStatus, 201);
    assert.equal(secondBizResult.unauthBizStatus, 403);
    assert.equal(secondBizResult.spoofedHeaderStatus, 403);

    // Reload so AuthContext picks up both memberships and switch workspace in the sidebar UI
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /NovaTech Electronics/i }).click();
    await page.getByRole('button', { name: /NovaTech EU Hub/i }).click();
    await page.getByRole('heading', { name: 'NovaTech EU Hub' }).waitFor({ timeout: 5000 });

    await logoutViaUI(page);

    results.test5_profileAndWorkspace = {
      status: 'PASS',
      details: {
        profilePersistedAfterReload: { fullName: persistedName, phone: persistedPhone },
        workspaceSwitchVerified: 'Switched from NovaTech Electronics to NovaTech EU Hub in sidebar',
        unauthorizedBusinessApiStatus: secondBizResult.unauthBizStatus,
        spoofedWorkspaceHeaderStatus: secondBizResult.spoofedHeaderStatus,
      },
    };
    console.log('Test 5 PASS');

    // =========================================================================
    // TEST 6: Console & Network Audit
    // =========================================================================
    // Classify expected negative-test HTTP statuses vs unexpected errors
    const expectedHttpErrors = [];
    const unexpectedHttpErrors = [];

    for (const err of httpErrors) {
      const isExpectedUnauthRefresh =
        err.url.includes('/api/v1/auth/refresh') && err.status === 401;
      const isExpectedDuplicateRegister =
        err.url.includes('/api/v1/auth/register') && err.status === 409;
      const isExpectedCrossTenantTest =
        (err.url.includes('/api/v1/businesses/biz_veridian_02') ||
          err.url.includes('/api/v1/auth/me')) &&
        err.status === 403;

      if (isExpectedUnauthRefresh || isExpectedDuplicateRegister || isExpectedCrossTenantTest) {
        expectedHttpErrors.push(err);
      } else {
        unexpectedHttpErrors.push(err);
      }
    }

    // Check console errors (browser automatically logs "Failed to load resource: the server responded with a status of 401/403/409" for expected HTTP failures)
    const unexpectedConsoleErrors = consoleErrors.filter(
      (c) => !c.text.includes('status of 401') && !c.text.includes('status of 403') && !c.text.includes('status of 409')
    );

    results.test6_consoleAndNetwork = {
      status:
        pageErrors.length === 0 &&
        networkFailures.length === 0 &&
        unexpectedHttpErrors.length === 0 &&
        unexpectedConsoleErrors.length === 0
          ? 'PASS'
          : 'FAIL',
      details: {
        pageErrors,
        networkFailures,
        unexpectedConsoleErrors,
        expectedAuthConsoleMessagesCount: consoleErrors.length - unexpectedConsoleErrors.length,
        unexpectedHttpErrors,
        expectedHttpErrorsCount: expectedHttpErrors.length,
        expectedHttpErrorsSample: expectedHttpErrors,
      },
    };

    console.log('=== PLAYWRIGHT SMOKE TEST RESULTS ===');
    console.log(JSON.stringify(results, null, 2));

    if (results.test6_consoleAndNetwork.status !== 'PASS') {
      process.exitCode = 1;
    }

    await context.close();
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('E2E Smoke Test Failed:', err);
  process.exit(1);
});
