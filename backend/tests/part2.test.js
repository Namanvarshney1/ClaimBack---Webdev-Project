process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const { resetStore } = require('../src/repositories/memory/store');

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
    return { status: res.status, json: await res.json() };
  }
  return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), contentType };
}

async function login(email, password = 'ClaimBack@2026') {
  const res = await request('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200);
  return res.json.data.accessToken;
}

describe('ClaimBack Part 2 — Product & Warranty Management API', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api/v1`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  beforeEach(() => {
    resetStore();
  });

  it('health endpoint reports Part 2+ with MongoDB disabled', async () => {
    const res = await request('/health');
    assert.equal(res.status, 200);
    assert.ok(['part-2', 'part-3'].includes(res.json.data.phase));
    assert.equal(res.json.data.mongodbEnabled, false);
  });

  it('allows manufacturer product CRUD, enforces tenant isolation, and limits retailer visibility', async () => {
    const mfgAToken = await login('manufacturer@novatech.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');
    const retailerToken = await login('retailer@circuitlane.demo');
    const custToken = await login('customer@claimback.demo');

    // Customer cannot create products
    const custCreate = await request('/products', {
      method: 'POST',
      token: custToken,
      body: {
        name: 'Unauthorized',
        brand: 'Fake',
        category: 'Laptops',
        modelNumber: 'FAKE-1',
        description: 'Should be blocked',
      },
    });
    assert.equal(custCreate.status, 403);

    // Manufacturer A creates product
    const createRes = await request('/products', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'NovaBook Studio 16',
        brand: 'NovaTech',
        category: 'Laptops',
        modelNumber: 'NBS16-2026',
        description: '16-inch creator workstation laptop.',
        serialNumberRules: {
          required: true,
          uniquenessScope: 'manufacturer_product',
          pattern: '^NBS16-[0-9]{4}$',
          exampleFormat: 'NBS16-1024',
        },
      },
    });
    assert.equal(createRes.status, 201);
    const productId = createRes.json.data.product.id;
    assert.equal(createRes.json.data.product.manufacturerId, 'biz_novatech_01');

    // Manufacturer A updates own product
    const updateRes = await request(`/products/${productId}`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { name: 'NovaBook Studio 16 OLED' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.json.data.product.name, 'NovaBook Studio 16 OLED');

    // Manufacturer B cannot read or modify Manufacturer A's product
    const crossGet = await request(`/products/${productId}`, { token: mfgBToken });
    assert.equal(crossGet.status, 403);

    const crossPatch = await request(`/products/${productId}`, {
      method: 'PATCH',
      token: mfgBToken,
      body: { name: 'Hijacked' },
    });
    assert.equal(crossPatch.status, 403);

    const crossStatus = await request(`/products/${productId}/status`, {
      method: 'PATCH',
      token: mfgBToken,
      body: { status: 'Discontinued' },
    });
    assert.equal(crossStatus.status, 403);

    // Retailer sees NovaTech products (authorized) but NOT Veridian products (unauthorized)
    const retList = await request('/products', { token: retailerToken });
    assert.equal(retList.status, 200);
    assert.ok(retList.json.data.products.some((p) => p.manufacturerId === 'biz_novatech_01'));
    assert.ok(!retList.json.data.products.some((p) => p.manufacturerId === 'biz_veridian_02'));

    const retUnauth = await request('/products/prd_veridian_mon27', { token: retailerToken });
    assert.equal(retUnauth.status, 403);
  });

  it('creates and versions warranty policies without altering historical snapshots', async () => {
    const mfgAToken = await login('manufacturer@novatech.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Cannot associate another manufacturer's product
    const crossProdPolicy = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'Invalid Cross Policy',
        policyCode: 'NT-CROSS-1',
        productIds: ['prd_veridian_mon27'],
        durationMonths: 12,
        terms: 'Invalid cross-tenant product link',
        effectiveFrom: '2026-01-01',
      },
    });
    assert.equal(crossProdPolicy.status, 403);

    // Create valid policy
    const createPol = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'NovaTech Creator 36M',
        policyCode: 'NT-CRE-36M',
        productIds: ['prd_novabook_15'],
        durationMonths: 36,
        coverage: [
          { component: 'Display & Board', durationMonths: 36 },
          { component: 'Battery', durationMonths: 12 },
        ],
        exclusions: ['Liquid damage'],
        terms: '36-month creator hardware coverage.',
        effectiveFrom: '2025-01-01',
      },
    });
    assert.equal(createPol.status, 201);
    const polId = createPol.json.data.policy.id;
    assert.equal(createPol.json.data.policy.policyVersion, 1);

    // Manufacturer B cannot edit Manufacturer A's policy
    const crossEdit = await request(`/warranties/policies/${polId}`, {
      method: 'PATCH',
      token: mfgBToken,
      body: { durationMonths: 6 },
    });
    assert.equal(crossEdit.status, 403);

    // Updating policy bumps policyVersion to 2, leaving existing reg_demo_01 snapshot at v1
    const editExisting = await request('/warranties/policies/pol_novatech_compute_24m', {
      method: 'PATCH',
      token: mfgAToken,
      body: { durationMonths: 18 },
    });
    assert.equal(editExisting.status, 200);
    assert.equal(editExisting.json.data.policy.policyVersion, 2);

    const custToken = await login('customer@claimback.demo');
    const regDemo = await request('/registrations/reg_demo_01', { token: custToken });
    assert.equal(regDemo.status, 200);
    assert.equal(regDemo.json.data.registration.warrantyPolicySnapshot.policyVersion, 1);
    assert.equal(regDemo.json.data.registration.warrantyPolicySnapshot.durationMonths, 24);
  });

  it('validates invoice uploads and enforces strict invoice access authorization', async () => {
    const cust1Token = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Register a second customer
    const regUser = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Other Customer',
        email: 'other.cust@example.com',
        password: 'OtherUser@2026',
      },
    });
    const cust2Token = regUser.json.data.accessToken;

    // Reject invalid extension / spoofed content
    const badForm = new FormData();
    badForm.append('file', new Blob(['#!/bin/sh'], { type: 'text/plain' }), 'script.sh');
    const badUpload = await request('/files/invoices', {
      method: 'POST',
      token: cust1Token,
      body: badForm,
    });
    assert.equal(badUpload.status, 422);

    // Reject PDF extension with non-PDF magic bytes
    const fakePdfForm = new FormData();
    fakePdfForm.append('file', new Blob(['NOT_A_PDF'], { type: 'application/pdf' }), 'fake.pdf');
    const fakePdfRes = await request('/files/invoices', {
      method: 'POST',
      token: cust1Token,
      body: fakePdfForm,
    });
    assert.equal(fakePdfRes.status, 422);

    // Accept valid PDF
    const goodForm = new FormData();
    goodForm.append(
      'file',
      new Blob(['%PDF-1.4\n%Valid invoice payload'], { type: 'application/pdf' }),
      'receipt.pdf'
    );
    const goodUpload = await request('/files/invoices', {
      method: 'POST',
      token: cust1Token,
      body: goodForm,
    });
    assert.equal(goodUpload.status, 201);
    const invId = goodUpload.json.data.invoice.id;

    // Owning customer can fetch invoice
    const ownFetch = await request(`/files/${invId}`, { token: cust1Token });
    assert.equal(ownFetch.status, 200);

    // Other customer CANNOT fetch invoice (IDOR blocked)
    const otherCustFetch = await request(`/files/${invId}`, { token: cust2Token });
    assert.equal(otherCustFetch.status, 403);

    // Unauthenticated CANNOT fetch invoice
    const unauthFetch = await request(`/files/${invId}`);
    assert.equal(unauthFetch.status, 401);

    // Unrelated manufacturer CANNOT fetch demo invoice linked to NovaTech registration
    const mfgBFetch = await request('/files/inv_demo_01', { token: mfgBToken });
    assert.equal(mfgBFetch.status, 403);

    // Linked manufacturer CAN fetch demo invoice
    const mfgAFetch = await request('/files/inv_demo_01', { token: mfgAToken });
    assert.equal(mfgAFetch.status, 200);

    // Verified registration invoice cannot be deleted (FR-FILE-06)
    const deleteVerifiedInv = await request('/files/inv_demo_01', {
      method: 'DELETE',
      token: cust1Token,
    });
    assert.equal(deleteVerifiedInv.status, 422);
  });

  it('completes registration, enforces duplicate/ownership rules, verifies purchase, generates QR pass, and protects privacy publicly', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Second customer for ownership checks
    const otherUserRes = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Second Customer',
        email: 'second.cust@example.com',
        password: 'OtherUser@2026',
      },
    });
    const cust2Token = otherUserRes.json.data.accessToken;

    // Upload valid invoice
    const invForm = new FormData();
    invForm.append(
      'file',
      new Blob(['%PDF-1.4\n%NovaPhone X Invoice'], { type: 'application/pdf' }),
      'novaphone_invoice.pdf'
    );
    const invRes = await request('/files/invoices', {
      method: 'POST',
      token: custToken,
      body: invForm,
    });
    const invoiceId = invRes.json.data.invoice.id;

    // Reject future purchase date
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const futureReg = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_novaphone_x',
        serialNumber: 'NPX-992014',
        purchaseDate: futureDate,
        invoiceId,
      },
    });
    assert.equal(futureReg.status, 422);

    // Reject duplicate serial number (NB15-2025-88412 already registered for prd_novabook_15)
    const dupReg = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_novabook_15',
        serialNumber: 'NB15-2025-88412',
        purchaseDate: '2026-06-01',
      },
    });
    assert.equal(dupReg.status, 409);

    // Valid registration
    const regRes = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_novaphone_x',
        serialNumber: 'NPX-992014',
        purchaseDate: '2026-06-15',
        retailerId: 'biz_circuitlane_01',
        invoiceId,
      },
    });
    assert.equal(regRes.status, 201);
    const regId = regRes.json.data.registration.id;
    assert.equal(regRes.json.data.registration.verificationStatus, 'Pending Verification');
    assert.equal(regRes.json.data.registration.warrantyStatus, 'Pending Verification');
    assert.equal(regRes.json.data.registration.manufacturerId, 'biz_novatech_01');

    // Eligibility on pending registration -> Requires Manual Review
    const pendingElig = await request('/warranties/check-eligibility', {
      method: 'POST',
      token: custToken,
      body: { registeredProductId: regId },
    });
    assert.equal(pendingElig.status, 200);
    assert.equal(pendingElig.json.data.eligibility.result, 'Requires Manual Review');

    // Warranty card unavailable while pending
    const pendingCard = await request(`/registrations/${regId}/warranty-card`, {
      token: custToken,
    });
    assert.equal(pendingCard.status, 422);

    // Customer 2 cannot read Customer 1's registration
    const otherRead = await request(`/registrations/${regId}`, { token: cust2Token });
    assert.equal(otherRead.status, 403);

    // Manufacturer B cannot verify Manufacturer A's registration
    const mfgBVerify = await request(`/registrations/${regId}/verify`, {
      method: 'POST',
      token: mfgBToken,
      body: { decision: 'Verified' },
    });
    assert.equal(mfgBVerify.status, 403);

    // Manufacturer A verifies registration
    const verifyRes = await request(`/registrations/${regId}/verify`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Verified' },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.data.registration.verificationStatus, 'Verified');
    assert.equal(verifyRes.json.data.registration.warrantyStatus, 'Active');
    assert.equal(verifyRes.json.data.registration.hasWarrantyPass, true);

    // Verified registration cannot be directly overwritten via PATCH (FR-REG-07)
    const patchVerified = await request(`/registrations/${regId}`, {
      method: 'PATCH',
      token: custToken,
      body: { serialNumber: 'NPX-TAMPER' },
    });
    assert.equal(patchVerified.status, 422);

    // Eligibility on verified active registration -> Eligible
    const activeElig = await request('/warranties/check-eligibility', {
      method: 'POST',
      token: custToken,
      body: { registeredProductId: regId },
    });
    assert.equal(activeElig.status, 200);
    assert.equal(activeElig.json.data.eligibility.result, 'Eligible');

    // Exclusion check triggers Requires Manual Review
    const exclusionElig = await request('/warranties/check-eligibility', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: regId,
        issueDescription: 'Phone stopped charging after liquid spill',
      },
    });
    assert.equal(exclusionElig.status, 200);
    assert.equal(exclusionElig.json.data.eligibility.result, 'Requires Manual Review');

    // Digital Warranty Pass generation
    const passRes = await request(`/registrations/${regId}/warranty-card`, { token: custToken });
    assert.equal(passRes.status, 200);
    const pass = passRes.json.data.warrantyPass;
    assert.ok(pass.qrCodeSvg.includes('<svg'));
    assert.ok(pass.qrVerificationToken);

    // Public QR verification (no auth header!)
    const publicRes = await request(`/public/warranty/${pass.qrVerificationToken}`);
    assert.equal(publicRes.status, 200);
    const pub = publicRes.json.data.verification;
    assert.equal(pub.verificationResult, 'Valid');
    assert.equal(pub.productName, 'NovaPhone X');
    assert.ok(pub.maskedSerialNumber.includes('•'));
    // Privacy checks: no private customer fields or internal DB IDs exposed
    assert.equal(pub.customerId, undefined);
    assert.equal(pub.customerName, undefined);
    assert.equal(pub.email, undefined);
    assert.equal(pub.phone, undefined);
    assert.equal(pub.invoiceId, undefined);
    assert.equal(pub.id, undefined);
    assert.equal(pub.serialNumber, undefined);

    // Unknown QR token returns 404
    const invalidQr = await request('/public/warranty/nonexistent_token_123456');
    assert.equal(invalidQr.status, 404);
  });

  it('filters customer catalog to active visible products and returns both product-specific and category warranty policies', async () => {
    const mfgAToken = await login('manufacturer@novatech.demo');
    const custToken = await login('customer@claimback.demo');

    // Create multiple products with varying statuses/visibility
    const pActiveVis = await request('/products', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'NovaBook Air 14',
        brand: 'NovaTech',
        modelNumber: 'NBA14-01',
        category: 'Tablets',
        description: 'Active visible tablet convertible',
        status: 'Active',
        isVisible: true,
      },
    });
    assert.equal(pActiveVis.status, 201);
    const activeId = pActiveVis.json.data.product.id;

    const pHidden = await request('/products', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'NovaBook Internal Prototype',
        brand: 'NovaTech',
        modelNumber: 'NBP-99',
        category: 'Tablets',
        description: 'Hidden internal device',
        status: 'Active',
        isVisible: false,
      },
    });
    assert.equal(pHidden.status, 201);

    const pInactive = await request('/products', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'NovaBook Legacy',
        brand: 'NovaTech',
        modelNumber: 'NBL-00',
        category: 'Tablets',
        description: 'Inactive device',
        status: 'Inactive',
        isVisible: true,
      },
    });
    assert.equal(pInactive.status, 201);

    // Customer catalog returns active visible product (and strips manufacturer private email/phone)
    const catalogRes = await request('/products?limit=100', { token: custToken });
    assert.equal(catalogRes.status, 200);
    const ids = catalogRes.json.data.products.map((p) => p.id);
    assert.ok(ids.includes(activeId));
    assert.ok(!ids.includes(pHidden.json.data.product.id));
    assert.ok(!ids.includes(pInactive.json.data.product.id));
    const sampleItem = catalogRes.json.data.products.find((p) => p.id === activeId);
    assert.equal(sampleItem.manufacturer.email, undefined);

    // Create product-specific Active, category-based Active, Inactive, Retired & future policies
    const polSpecific = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'Tablet Direct Care 12M',
        policyCode: 'NT-TAB-12',
        productIds: [activeId],
        durationMonths: 12,
        terms: 'Product-specific active policy.',
        effectiveFrom: '2025-01-01',
        status: 'Active',
      },
    });
    const polCategory = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'All Tablets Extended 24M',
        policyCode: 'NT-CAT-TAB24',
        category: 'Tablets',
        durationMonths: 24,
        terms: 'Category-wide active policy.',
        effectiveFrom: '2025-01-01',
        status: 'Active',
      },
    });
    const polInactive = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'Suspended Tablet Policy',
        policyCode: 'NT-TAB-INACT',
        productIds: [activeId],
        durationMonths: 6,
        terms: 'Inactive policy should not appear.',
        effectiveFrom: '2025-01-01',
        status: 'Inactive',
      },
    });
    const polFuture = await request('/warranties/policies', {
      method: 'POST',
      token: mfgAToken,
      body: {
        name: 'Future Tablet Policy 2099',
        policyCode: 'NT-TAB-2099',
        productIds: [activeId],
        durationMonths: 36,
        terms: 'Future effective policy should not appear.',
        effectiveFrom: '2099-01-01',
        status: 'Active',
      },
    });
    assert.equal(polSpecific.status, 201);
    assert.equal(polCategory.status, 201);
    assert.equal(polInactive.status, 201);
    assert.equal(polFuture.status, 201);

    const eligiblePolicies = await request(`/warranties/policies?productId=${activeId}`, {
      token: custToken,
    });
    assert.equal(eligiblePolicies.status, 200);
    const polIds = eligiblePolicies.json.data.policies.map((p) => p.id);
    assert.ok(polIds.includes(polSpecific.json.data.policy.id));
    assert.ok(polIds.includes(polCategory.json.data.policy.id));
    assert.ok(!polIds.includes(polInactive.json.data.policy.id));
    assert.ok(!polIds.includes(polFuture.json.data.policy.id));
  });

  it('blocks ReDoS serial regexes, cross-tenant retailer policy enumeration, and invalid document types on registration', async () => {
    const mfgLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'manufacturer@veridian.demo', password: 'ClaimBack@2026' },
    });
    const mfgVeridianToken = mfgLogin.json.data.accessToken;

    const retailerLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'retailer@circuitlane.demo', password: 'ClaimBack@2026' },
    });
    const retailerToken = retailerLogin.json.data.accessToken;

    const custLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'ClaimBack@2026' },
    });
    const custToken = custLogin.json.data.accessToken;

    // ReDoS nested quantifier regex rejected cleanly
    const redosProduct = await request('/products', {
      method: 'POST',
      token: mfgVeridianToken,
      body: {
        name: 'Veridian Acoustic Pro',
        brand: 'Veridian',
        category: 'Audio',
        modelNumber: 'VER-REDOS-01',
        description: 'Testing ReDoS serial pattern protection',
        serialNumberRules: { required: true, pattern: '^(a+)+$' },
      },
    });
    assert.equal(redosProduct.status, 422);

    // Retailer CircuitLane (only linked to NovaTech) cannot inspect Veridian policy
    const veridianPolRes = await request('/warranties/policies?limit=20', {
      token: mfgVeridianToken,
    });
    const veridianPolicyId = veridianPolRes.json.data.policies[0].id;
    const retailerCrossPol = await request(`/warranties/policies/${veridianPolicyId}`, {
      token: retailerToken,
    });
    assert.equal(retailerCrossPol.status, 403);

    // Claim evidence upload cannot be attached as registration invoiceId
    const evForm = new FormData();
    evForm.append(
      'file',
      new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], {
        type: 'image/png',
      }),
      'damage.png'
    );
    const evUpload = await request('/files/claim-evidence', {
      method: 'POST',
      token: custToken,
      body: evForm,
    });
    assert.equal(evUpload.status, 201);

    const invalidReg = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_novabook_15',
        serialNumber: 'NB15-INVALID-DOC-01',
        purchaseDate: '2026-10-01',
        invoiceId: evUpload.json.data.file.id,
      },
    });
    assert.equal(invalidReg.status, 422);
  });
});
