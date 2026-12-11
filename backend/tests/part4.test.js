process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const { resetStore, getStore } = require('../src/repositories/memory/store');
const schedulerService = require('../src/modules/jobs/scheduler.service');

let server;
let baseUrl;

async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
  const reqHeaders = {
    ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return { status: res.status, json: await res.json(), headers: res.headers };
  }
  const text = await res.text();
  return { status: res.status, text, contentType, headers: res.headers };
}

async function login(email, password = 'ClaimBack@2026') {
  const res = await request('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.json)}`);
  return res.json.data.accessToken;
}

describe('ClaimBack Part 4 — Analytics, Audit Logs, Scheduled Jobs, CSV Exports & Production Readiness', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  after(async () => {
    schedulerService.stopScheduler();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  beforeEach(() => {
    resetStore();
  });

  it('reports health status cleanly with MongoDB disconnected and Part 4 completed', async () => {
    const res = await request('/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.data.mongodbEnabled, false);
    assert.equal(res.json.data.dataStore, 'memory');
    assert.ok(Array.isArray(res.json.data.completedParts));
    assert.ok(res.json.data.completedParts.includes('part-4'));
  });

  it('computes role-scoped & tenant-isolated analytics cleanly, handles empty ranges safely, and rejects invalid UTC dates', async () => {
    const [superToken, mfgNovaToken, mfgVeridianToken, retailerToken, scToken, custToken] =
      await Promise.all([
        login('admin@claimback.demo'),
        login('manufacturer@novatech.demo'),
        login('manufacturer@veridian.demo'),
        login('retailer@circuitlane.demo'),
        login('service@apexrepair.demo'),
        login('customer@claimback.demo'),
      ]);

    // Role-specific endpoints enforce strict RBAC
    const custRes = await request('/analytics/customer', { token: custToken });
    assert.equal(custRes.status, 200);
    assert.equal(custRes.json.data.analytics.scope.scopeType, 'customer');
    assert.ok(custRes.json.data.analytics.summary.totalRegisteredProducts >= 1);

    const wrongRoleCust = await request('/analytics/manufacturer', { token: custToken });
    assert.equal(wrongRoleCust.status, 403);

    const wrongRoleBiz = await request('/analytics/businesses', { token: mfgNovaToken });
    assert.equal(wrongRoleBiz.status, 403);

    // Super Admin platform analytics & businesses breakdown
    const platformRes = await request('/analytics/platform', { token: superToken });
    assert.equal(platformRes.status, 200);
    assert.ok(platformRes.json.data.analytics.summary.totalBusinesses >= 5);
    assert.ok(platformRes.json.data.analytics.summary.totalUsers >= 6);

    const bizRes = await request('/analytics/businesses', { token: superToken });
    assert.equal(bizRes.status, 200);
    assert.ok(bizRes.json.data.platform.businesses.totalBusinesses >= 5);

    // Manufacturer tenant isolation: NovaTech vs Veridian
    const novaOverview = await request('/analytics/overview?preset=all', { token: mfgNovaToken });
    const veridianOverview = await request('/analytics/overview?preset=all', {
      token: mfgVeridianToken,
    });
    assert.equal(novaOverview.status, 200);
    assert.equal(veridianOverview.status, 200);
    assert.ok(novaOverview.json.data.analytics.summary.claimsReceived >= 1);
    assert.equal(veridianOverview.json.data.analytics.summary.claimsReceived, 0);

    // Retailer & Service Center scoped analytics
    const retRes = await request('/analytics/retailer', { token: retailerToken });
    assert.equal(retRes.status, 200);
    assert.equal(retRes.json.data.analytics.scope.scopeType, 'retailer');

    const scRes = await request('/analytics/service-center', { token: scToken });
    assert.equal(scRes.status, 200);
    assert.ok(scRes.json.data.analytics.summary.assignedCases >= 1);

    // Date presets and empty range zero-safety (no NaN / division by zero)
    for (const preset of ['today', '7d', '30d', '90d', 'this_month', 'previous_month']) {
      const presetRes = await request(`/analytics/claims?preset=${preset}`, {
        token: mfgNovaToken,
      });
      assert.equal(presetRes.status, 200, `Preset ${preset} failed`);
      assert.equal(presetRes.json.data.claims.dateFilter.preset, preset);
    }

    const emptyRangeRes = await request(
      '/analytics/overview?preset=custom&fromDate=2035-01-01&toDate=2035-01-31',
      { token: mfgNovaToken }
    );
    assert.equal(emptyRangeRes.status, 200);
    assert.equal(emptyRangeRes.json.data.analytics.summary.claimsReceived, 0);
    assert.equal(emptyRangeRes.json.data.analytics.summary.avgResolutionDays, null);

    // Invalid date ranges rejected cleanly
    const missingDatesRes = await request('/analytics/overview?preset=custom', {
      token: mfgNovaToken,
    });
    assert.equal(missingDatesRes.status, 422);

    const invertedRangeRes = await request(
      '/analytics/overview?preset=custom&fromDate=2026-12-15&toDate=2026-12-01',
      { token: mfgNovaToken }
    );
    assert.equal(invertedRangeRes.status, 422);

    const malformedDateRes = await request(
      '/analytics/overview?preset=custom&fromDate=not-a-date&toDate=2026-12-10',
      { token: mfgNovaToken }
    );
    assert.equal(malformedDateRes.status, 422);
  });

  it('records immutable sanitized audit trails across domains and strictly isolates tenant visibility', async () => {
    const superToken = await login('admin@claimback.demo');
    const mfgNovaToken = await login('manufacturer@novatech.demo');
    const mfgVeridianToken = await login('manufacturer@veridian.demo');
    const custToken = await login('customer@claimback.demo');

    // Create + update a NovaTech product so Product audit records & before/after diffs are emitted
    const createProd = await request('/products', {
      method: 'POST',
      token: mfgNovaToken,
      body: {
        name: 'NovaBook Ultra Z9',
        brand: 'NovaTech',
        modelNumber: 'NB-UZ9-99',
        category: 'Laptops',
        description: 'Audit-tracked workstation laptop',
      },
    });
    assert.equal(createProd.status, 201);
    const productId = createProd.json.data.product.id;

    const patchProd = await request(`/products/${productId}`, {
      method: 'PATCH',
      token: mfgNovaToken,
      body: { name: 'NovaBook Ultra Z9 Pro' },
    });
    assert.equal(patchProd.status, 200);

    // Trigger an RBAC denial by Customer attempting Super Admin endpoint -> emits AUTHORIZATION_DENIED
    const deniedCust = await request('/analytics/platform', { token: custToken });
    assert.equal(deniedCust.status, 403);

    // Customer cannot access audit log API
    const custAuditList = await request('/audit-logs', { token: custToken });
    assert.equal(custAuditList.status, 403);

    // Super Admin can list all platform audit logs including auth & denials
    const superLogs = await request('/audit-logs?limit=50', { token: superToken });
    assert.equal(superLogs.status, 200);
    const allLogs = superLogs.json.data.auditLogs;
    assert.ok(allLogs.some((l) => l.action === 'AUTH_LOGIN_SUCCESS'));
    assert.ok(allLogs.some((l) => l.action === 'PRODUCT_CREATED' && l.entityId === productId));
    assert.ok(allLogs.some((l) => l.action === 'AUTHORIZATION_DENIED'));

    const prodUpdateLog = allLogs.find(
      (l) => l.action === 'PRODUCT_UPDATED' && l.entityId === productId
    );
    assert.ok(prodUpdateLog);
    assert.equal(prodUpdateLog.previousValues.name, 'NovaBook Ultra Z9');
    assert.equal(prodUpdateLog.newValues.name, 'NovaBook Ultra Z9 Pro');
    assert.ok(prodUpdateLog.requestId, 'Correlation requestId should be attached');

    // Passwords & tokens must never appear in persisted audit logs
    const serialized = JSON.stringify(allLogs);
    assert.ok(!serialized.includes('ClaimBack@2026'));

    // Manufacturer A (NovaTech) sees its own product audit entry; Manufacturer B (Veridian) is blocked
    const novaLogs = await request('/audit-logs?limit=50', { token: mfgNovaToken });
    assert.equal(novaLogs.status, 200);
    assert.ok(novaLogs.json.data.auditLogs.every((l) => l.businessId === 'biz_novatech_01'));

    const veridianCrossRead = await request(`/audit-logs/${prodUpdateLog.id}`, {
      token: mfgVeridianToken,
    });
    assert.equal(veridianCrossRead.status, 403);

    // Immutability checks: no POST/PATCH/DELETE endpoints exist, and repository records are frozen
    const postAttempt = await request('/audit-logs', {
      method: 'POST',
      token: superToken,
      body: { action: 'FAKE' },
    });
    assert.equal(postAttempt.status, 404);

    const patchAttempt = await request(`/audit-logs/${prodUpdateLog.id}`, {
      method: 'PATCH',
      token: superToken,
      body: { description: 'tampered' },
    });
    assert.equal(patchAttempt.status, 404);

    const deleteAttempt = await request(`/audit-logs/${prodUpdateLog.id}`, {
      method: 'DELETE',
      token: superToken,
    });
    assert.equal(deleteAttempt.status, 404);

    const store = getStore();
    assert.ok(Object.isFrozen(store.auditLogs[0]));
  });

  it('executes scheduled warranty expiry reminders idempotently, respects preferences, avoids duplicates, and enforces overlap safety', async () => {
    const superToken = await login('admin@claimback.demo');
    const custToken = await login('customer@claimback.demo');
    const mfgToken = await login('manufacturer@novatech.demo');

    // Non-admin blocked from scheduler controls
    const forbiddenJobs = await request('/admin/scheduled-jobs', { token: mfgToken });
    assert.equal(forbiddenJobs.status, 403);

    const jobsRes = await request('/admin/scheduled-jobs', { token: superToken });
    assert.equal(jobsRes.status, 200);
    const job = jobsRes.json.data.jobs.find((j) => j.jobKey === 'warranty_expiry_reminder');
    assert.ok(job);

    // Locate seeded active verified registration for customer@claimback.demo
    const store = getStore();
    const activeReg = store.registeredProducts.find(
      (r) =>
        r.customerId === 'usr_customer_01' &&
        r.verificationStatus === 'Verified' &&
        r.warrantyStatus === 'Active' &&
        r.warrantyExpiryDate
    );
    assert.ok(activeReg);

    // Pick a deterministic simulationDate exactly 7 days before warrantyExpiryDate
    const expiryMs = new Date(activeReg.warrantyExpiryDate).getTime();
    const sim7DaysBefore = new Date(expiryMs - 7 * 24 * 60 * 60 * 1000).toISOString();

    const firstRun = await request(`/admin/scheduled-jobs/${job.id}/run`, {
      method: 'POST',
      token: superToken,
      body: { simulationDate: sim7DaysBefore },
    });
    assert.equal(firstRun.status, 200);
    assert.ok(firstRun.json.data.summary.sentCount >= 1);

    // Verify notification created with honest skipped email status
    const notifsRes = await request('/notifications?limit=20', { token: custToken });
    assert.equal(notifsRes.status, 200);
    const expiryNotif = notifsRes.json.data.notifications.find(
      (n) => n.type === 'warranty_expiry_reminder' && n.relatedEntityId === activeReg.id
    );
    assert.ok(expiryNotif);
    assert.equal(expiryNotif.deliveryChannels.inApp.status, 'delivered');
    assert.equal(expiryNotif.deliveryChannels.email.status, 'skipped');

    const countAfterFirst = notifsRes.json.data.notifications.filter(
      (n) => n.type === 'warranty_expiry_reminder' && n.relatedEntityId === activeReg.id
    ).length;

    // Duplicate prevention: second run with exact same simulationDate must NOT create another reminder
    const secondRun = await request(`/admin/scheduled-jobs/${job.id}/run`, {
      method: 'POST',
      token: superToken,
      body: { simulationDate: sim7DaysBefore },
    });
    assert.equal(secondRun.status, 200);

    const notifsAfterSecond = await request('/notifications?limit=20', { token: custToken });
    const countAfterSecond = notifsAfterSecond.json.data.notifications.filter(
      (n) => n.type === 'warranty_expiry_reminder' && n.relatedEntityId === activeReg.id
    ).length;
    assert.equal(countAfterSecond, countAfterFirst);

    // Moving to 1-day window creates a separate 1-day reminder cleanly
    const sim1DayBefore = new Date(expiryMs - 1 * 24 * 60 * 60 * 1000).toISOString();
    const thirdRun = await request(`/admin/scheduled-jobs/${job.id}/run`, {
      method: 'POST',
      token: superToken,
      body: { simulationDate: sim1DayBefore },
    });
    assert.equal(thirdRun.status, 200);
    assert.ok(thirdRun.json.data.summary.sentCount >= 1);

    // Disable customer preferences and verify 30-day reminder skips politely
    const prefRes = await request('/notifications/preferences', {
      method: 'PATCH',
      token: custToken,
      body: { inAppEnabled: false, emailEnabled: false },
    });
    assert.equal(prefRes.status, 200);

    const sim30DaysBefore = new Date(expiryMs - 30 * 24 * 60 * 60 * 1000).toISOString();
    const prefSkippedRun = await request(`/admin/scheduled-jobs/${job.id}/run`, {
      method: 'POST',
      token: superToken,
      body: { simulationDate: sim30DaysBefore },
    });
    assert.equal(prefSkippedRun.status, 200);
    const skippedPrefLog = store.reminderLogs.find(
      (l) => l.registeredProductId === activeReg.id && l.deliveryStatus === 'skipped_preference'
    );
    assert.ok(skippedPrefLog);

    // Config update works
    const cfgRes = await request(`/admin/scheduled-jobs/${job.id}/config`, {
      method: 'PATCH',
      token: superToken,
      body: { reminderWindows: [45, 14, 3], batchSize: 25 },
    });
    assert.equal(cfgRes.status, 200);
    assert.deepEqual(cfgRes.json.data.job.reminderWindows, [45, 14, 3]);

    // Overlap protection: concurrent run calls trigger ConflictError (409)
    const originalBatch = store.registeredProducts;
    const runPromiseA = schedulerService.runJob(job.id, { now: new Date(sim30DaysBefore) });
    await assert.rejects(
      () => schedulerService.runJob(job.id, { now: new Date(sim30DaysBefore) }),
      (err) => err.statusCode === 409
    );
    await runPromiseA;
    assert.ok(originalBatch.length >= 1);
  });

  it('exports formula-safe CSVs scoped to tenant & role, blocks forbidden resources/fields, and audits downloads', async () => {
    const superToken = await login('admin@claimback.demo');
    const mfgNovaToken = await login('manufacturer@novatech.demo');
    const mfgVeridianToken = await login('manufacturer@veridian.demo');
    const custToken = await login('customer@claimback.demo');
    const scToken = await login('service@apexrepair.demo');

    // Create NovaTech product containing spreadsheet formula characters to verify neutralization
    const dangerProd = await request('/products', {
      method: 'POST',
      token: mfgNovaToken,
      body: {
        name: '=HYPERLINK("http://evil.example","Click")',
        brand: '+NovaTech',
        modelNumber: '@MOD-900',
        category: 'Laptops',
        description: '-Formula safety test',
      },
    });
    assert.equal(dangerProd.status, 201);

    // Manufacturer exports products -> contains neutralized values, never exposes another tenant
    const prodCsv = await request('/exports/products', { token: mfgNovaToken });
    assert.equal(prodCsv.status, 200);
    assert.ok(prodCsv.contentType.includes('text/csv'));
    assert.ok(prodCsv.text.includes('"\'=HYPERLINK'));
    assert.ok(prodCsv.text.includes('\'+NovaTech'));
    assert.ok(prodCsv.text.includes('\'@MOD-900'));

    // Second manufacturer exports products -> must NOT contain NovaTech's danger product
    const veridianCsv = await request('/exports/products', { token: mfgVeridianToken });
    assert.equal(veridianCsv.status, 200);
    assert.ok(!veridianCsv.text.includes('@MOD-900'));

    // Empty export still emits valid CSV header row
    const emptyCsv = await request('/exports/claims?search=NONEXISTENT_CLAIM_9999', {
      token: mfgNovaToken,
    });
    assert.equal(emptyCsv.status, 200);
    const lines = emptyCsv.text.trim().split('\n');
    assert.equal(lines.length, 1);
    assert.ok(lines[0].includes('Claim Number'));

    // Field allowlist validation blocks non-allowlisted / sensitive column requests
    const badFieldCsv = await request('/exports/products?fields=id,passwordHash', {
      token: mfgNovaToken,
    });
    assert.equal(badFieldCsv.status, 422);

    // Role isolation: Customer cannot export audit-logs, products, or service-requests
    const custAuditExport = await request('/exports/audit-logs', { token: custToken });
    assert.equal(custAuditExport.status, 403);

    const custProdExport = await request('/exports/products', { token: custToken });
    assert.equal(custProdExport.status, 403);

    // Customer & Service Center & Super Admin valid exports succeed
    const custClaimsCsv = await request('/exports/claims', { token: custToken });
    assert.equal(custClaimsCsv.status, 200);

    const scCsv = await request('/exports/service-requests', { token: scToken });
    assert.equal(scCsv.status, 200);

    const analyticsCsv = await request('/exports/analytics?preset=30d', { token: superToken });
    assert.equal(analyticsCsv.status, 200);
    assert.ok(analyticsCsv.text.includes('"Section","Metric / Period","Value","Details"'));

    // Verify CSV_EXPORT_GENERATED was recorded in Audit Logs
    const superLogs = await request('/audit-logs?action=CSV_EXPORT_GENERATED&limit=20', {
      token: superToken,
    });
    assert.equal(superLogs.status, 200);
    assert.ok(superLogs.json.data.auditLogs.length >= 2);
  });

  it('prevents stack trace leaks and handles malformed payloads safely in production error handler', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const badJsonRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"brokenJson": ',
      });
      assert.equal(badJsonRes.status, 400);
      const parsed = await badJsonRes.json();
      assert.equal(parsed.success, false);
      assert.equal(parsed.stack, undefined);
      assert.ok(!JSON.stringify(parsed).includes('node_modules'));
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
