process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const { resetStore, getStore } = require('../src/repositories/memory/store');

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
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.json)}`);
  return res.json.data.accessToken;
}

async function registerCustomer(email, fullName = 'Second Customer') {
  const res = await request('/auth/register', {
    method: 'POST',
    body: {
      fullName,
      email,
      password: 'ClaimBack@2026',
    },
  });
  assert.equal(res.status, 201);
  return {
    token: res.json.data.accessToken,
    user: res.json.data.user,
  };
}

function makeEvidenceFormData(fileName = 'damage-photo.png') {
  const fd = new FormData();
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  fd.append('file', new Blob([pngBytes], { type: 'image/png' }), fileName);
  return fd;
}

function makeInvoiceFormData(fileName = 'purchase-invoice.pdf') {
  const fd = new FormData();
  fd.append('file', new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'], { type: 'application/pdf' }), fileName);
  return fd;
}

function recentIsoDate(daysAgo = 5) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

describe('ClaimBack Part 3 — Claims, Service Operations & Notifications API', () => {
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

  it('submits claim for verified owned product, generates unique CB number, runs eligibility, enforces duplicates and ownership', async () => {
    const custToken = await login('customer@claimback.demo');
    const secondCust = await registerCustomer('other.customer@example.com', 'Other Customer');
    const mfgToken = await login('manufacturer@novatech.demo');

    // Upload claim evidence as customer 1
    const evUpload = await request('/files/claim-evidence', {
      method: 'POST',
      token: custToken,
      body: makeEvidenceFormData('hinge-crack.png'),
    });
    assert.equal(evUpload.status, 201);
    const evidenceId = evUpload.json.data.file.id;

    // Customer 2 cannot submit a claim for customer 1's registered product
    const foreignClaim = await request('/claims', {
      method: 'POST',
      token: secondCust.token,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Hardware Malfunction',
        description: 'Attempting to claim another customer device.',
        issueDate: recentIsoDate(3),
      },
    });
    assert.equal(foreignClaim.status, 403);

    // Unverified registration (reg_demo_02) cannot be claimed yet
    const unverifiedClaim = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_02',
        issueCategory: 'Battery / Power',
        description: 'Battery drains rapidly on unverified registration.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(unverifiedClaim.status, 422);

    // Submit valid claim on verified owned product reg_demo_01
    const submitRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Display / Screen',
        description: 'Backlight bleed along the bottom bezel noticed during daily work.',
        issueDate: recentIsoDate(3),
        preferredServiceMethod: 'Authorized Service Center',
        evidenceIds: [evidenceId],
      },
    });
    assert.equal(submitRes.status, 201);
    const claim = submitRes.json.data.claim;
    assert.match(claim.claimNumber, /^CB-\d{4}-\d{6}$/);
    assert.notEqual(claim.claimNumber, 'CB-2026-000101');
    assert.equal(claim.status, 'Submitted');
    assert.equal(claim.eligibilityResult, 'Eligible');
    assert.ok(claim.eligibilityReason);
    assert.equal(claim.evidence[0].id, evidenceId);

    // Duplicate active claim on same product is rejected with 409 Conflict
    const dupRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Display / Screen',
        description: 'Duplicate active submission attempt for same laptop.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(dupRes.status, 409);

    // Evidence access & deletion rules: unrelated customer blocked; linked file cannot be deleted
    const unauthorizedFile = await request(`/files/${evidenceId}`, {
      token: secondCust.token,
    });
    assert.equal(unauthorizedFile.status, 403);

    const authorizedMfgFile = await request(`/files/${evidenceId}`, {
      token: mfgToken,
    });
    assert.equal(authorizedMfgFile.status, 200);

    const deleteClaimEvidence = await request(`/files/${evidenceId}`, {
      method: 'DELETE',
      token: custToken,
    });
    assert.equal(deleteClaimEvidence.status, 422);
  });

  it('handles Not Eligible rejection and Requires Manual Review preservation without auto-approval', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Upload invoice & register Veridian monitor
    const invRes = await request('/files/invoices', {
      method: 'POST',
      token: custToken,
      body: makeInvoiceFormData(),
    });
    assert.equal(invRes.status, 201);

    const regVeridian = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_veridian_mon27',
        serialNumber: 'VP27-990011',
        purchaseDate: recentIsoDate(30),
        invoiceId: invRes.json.data.invoice.id,
        retailerName: 'Independent Store',
        purchasePrice: 499,
      },
    });
    assert.equal(regVeridian.status, 201);
    const veridianRegId = regVeridian.json.data.registration.id;

    // Manufacturer B verifies purchase so claim can be submitted
    const verifyRes = await request(`/registrations/${veridianRegId}/verify`, {
      method: 'POST',
      token: mfgBToken,
      body: { decision: 'Verified', note: 'Approved for Part 3 test' },
    });
    assert.equal(verifyRes.status, 200);

    // Issue description referencing a policy exclusion ("crack") triggers Requires Manual Review and never auto-approves
    const manualReviewClaim = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: veridianRegId,
        issueCategory: 'Display / Screen',
        description: 'Screen panel developed vertical crack lines along the bezel edge.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(manualReviewClaim.status, 201);
    assert.equal(manualReviewClaim.json.data.claim.status, 'Submitted');
    assert.equal(manualReviewClaim.json.data.claim.eligibilityResult, 'Requires Manual Review');

    // Expired warranty produces Not Eligible and blocks claim submission cleanly with 422
    const store = getStore();
    const targetReg = store.registeredProducts.find((r) => r.id === 'reg_demo_02');
    targetReg.verificationStatus = 'Verified';
    targetReg.warrantyStatus = 'Expired';
    targetReg.warrantyExpiryDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    const expiredClaim = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_02',
        issueCategory: 'Audio / Microphone',
        description: 'Right earcup audio cut out after expiration.',
        issueDate: recentIsoDate(1),
      },
    });
    assert.equal(expiredClaim.status, 422);
    assert.match(expiredClaim.json.message, /expired/i);
  });

  it('enforces manufacturer tenant isolation, mandatory rejection reason, invalid transitions, info-request history, and cancellation rules', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Submit claim for NovaTech product (reg_demo_01)
    const createRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Battery / Power',
        description: 'Battery swells slightly and holds less than 30 minutes of charge.',
        issueDate: recentIsoDate(4),
      },
    });
    assert.equal(createRes.status, 201);
    const claimId = createRes.json.data.claim.id;

    // Manufacturer A sees it; Manufacturer B (Veridian) cannot view or act on it
    const mfgAList = await request('/claims', { token: mfgAToken });
    assert.equal(mfgAList.status, 200);
    assert.ok(mfgAList.json.data.claims.some((c) => c.id === claimId));

    const mfgBGet = await request(`/claims/${claimId}`, { token: mfgBToken });
    assert.equal(mfgBGet.status, 403);

    const mfgBList = await request('/claims', { token: mfgBToken });
    assert.equal(mfgBList.status, 200);
    assert.ok(!mfgBList.json.data.claims.some((c) => c.id === claimId));

    // Invalid transition: Submitted -> Closed directly must fail
    const invalidClose = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Closed' },
    });
    assert.equal(invalidClose.status, 422);

    // Move to Under Review
    const underReview = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Under Review', note: 'Initial triage started' },
    });
    assert.equal(underReview.status, 200);
    assert.equal(underReview.json.data.claim.status, 'Under Review');

    // Request additional information
    const reqInfo = await request(`/claims/${claimId}/request-information`, {
      method: 'POST',
      token: mfgAToken,
      body: {
        message: 'Please upload a clear photo of the underside serial plate and battery health report.',
        requiredItems: ['Serial plate photo', 'Battery health screenshot'],
      },
    });
    assert.equal(reqInfo.status, 200);
    assert.equal(reqInfo.json.data.claim.status, 'More Information Required');
    assert.equal(reqInfo.json.data.claim.infoRequests.length, 1);

    // Customer uploads evidence and responds -> preserves request & adds response without overwriting
    const evUpload = await request('/files/claim-evidence', {
      method: 'POST',
      token: custToken,
      body: makeEvidenceFormData('serial-plate.png'),
    });
    const serialPhotoId = evUpload.json.data.file.id;

    const custResp = await request(`/claims/${claimId}/respond`, {
      method: 'POST',
      token: custToken,
      body: {
        message: 'Attached clear serial plate photo showing NB15-8821-044.',
        evidenceIds: [serialPhotoId],
      },
    });
    assert.equal(custResp.status, 200);
    assert.equal(custResp.json.data.claim.status, 'Under Review');
    assert.equal(custResp.json.data.claim.infoRequests.length, 1);
    assert.ok(custResp.json.data.claim.infoRequests[0].response);
    assert.equal(custResp.json.data.claim.infoRequests[0].response.evidenceIds[0], serialPhotoId);

    // Rejection without reason fails validation
    const rejectMissingReason = await request(`/claims/${claimId}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Rejected', rejectionReason: '' },
    });
    assert.equal(rejectMissingReason.status, 422);

    // Valid rejection succeeds
    const rejectOk = await request(`/claims/${claimId}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: {
        decision: 'Rejected',
        rejectionReason: 'Unauthorized hardware modification discovered on underside inspection.',
      },
    });
    assert.equal(rejectOk.status, 200);
    assert.equal(rejectOk.json.data.claim.status, 'Rejected');

    // Verify customer cannot cancel an already Rejected claim
    const cancelRejected = await request(`/claims/${claimId}/cancel`, {
      method: 'POST',
      token: custToken,
      body: { reason: 'No longer needed' },
    });
    assert.equal(cancelRejected.status, 422);

    // Now submit another claim (previous is Rejected -> not active!) and cancel while Submitted
    const secondSubmit = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Hardware Malfunction',
        description: 'Cooling fan makes grinding noise under moderate load.',
        issueDate: recentIsoDate(1),
      },
    });
    assert.equal(secondSubmit.status, 201);
    const secondId = secondSubmit.json.data.claim.id;

    const cancelOk = await request(`/claims/${secondId}/cancel`, {
      method: 'POST',
      token: custToken,
      body: { reason: 'Resolved via BIOS fan calibration update.' },
    });
    assert.equal(cancelOk.status, 200);
    assert.equal(cancelOk.json.data.claim.status, 'Cancelled');
  });

  it('executes complete service center assignment, decline/reassign, inspection, repair, replacement rec, final report, manufacturer confirmation, timeline & isolated notifications', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const svcToken = await login('service@apexrepair.demo');
    const retailerToken = await login('retailer@circuitlane.demo');
    const mfgBToken = await login('manufacturer@veridian.demo');

    // Customer submits claim
    const submitRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Hardware Malfunction',
        description: 'USB-C charging controller stopped negotiating power delivery.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(submitRes.status, 201);
    const claimId = submitRes.json.data.claim.id;

    // Cannot assign before claim is Approved
    const assignBeforeApprove = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    assert.equal(assignBeforeApprove.status, 422);

    // Manufacturer reviews & approves claim
    const approveRes = await request(`/claims/${claimId}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Approved', note: 'Covered under Standard Warranty 24M.' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.data.claim.status, 'Approved');

    // Assigning unapproved / unrelated service center must be rejected (422 inactive MetroTech, and 403 even if active without relationship)
    const assignInactive = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_metrotech_02' },
    });
    assert.equal(assignInactive.status, 422);

    const store = getStore();
    const metro = store.businesses.find((b) => b.id === 'biz_metrotech_02');
    metro.status = 'Active';
    const assignUnauth = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_metrotech_02' },
    });
    assert.equal(assignUnauth.status, 403);

    // Assign authorized service center Apex Repair Hub
    const assignOk = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01', note: 'Priority motherboard power diagnostic.' },
    });
    assert.equal(assignOk.status, 201);
    const sr1Id = assignOk.json.data.serviceRequest.id;

    // Duplicate assignment while active must fail
    const dupAssign = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    assert.ok([409, 422].includes(dupAssign.status));

    // Customer cannot cancel once claim is Service Assigned
    const cancelDuringService = await request(`/claims/${claimId}/cancel`, {
      method: 'POST',
      token: custToken,
      body: { reason: 'Too late cancellation check' },
    });
    assert.equal(cancelDuringService.status, 422);

    // Service center isolation checks
    const retailerSrList = await request('/service-requests', { token: retailerToken });
    assert.equal(retailerSrList.status, 403);

    const mfgBSrGet = await request(`/service-requests/${sr1Id}`, { token: mfgBToken });
    assert.equal(mfgBSrGet.status, 403);

    // Test decline with mandatory reason check -> returns claim to Approved
    const declineMissingReason = await request(`/service-requests/${sr1Id}/decline`, {
      method: 'POST',
      token: svcToken,
      body: { reason: '' },
    });
    assert.equal(declineMissingReason.status, 422);

    const declineOk = await request(`/service-requests/${sr1Id}/decline`, {
      method: 'POST',
      token: svcToken,
      body: { reason: 'Micro-soldering bench temporarily at full capacity this week.' },
    });
    assert.equal(declineOk.status, 200);
    assert.equal(declineOk.json.data.serviceRequest.assignmentStatus, 'Declined');

    const claimAfterDecline = await request(`/claims/${claimId}`, { token: mfgAToken });
    assert.equal(claimAfterDecline.json.data.claim.status, 'Approved');

    // Reassign to Apex Repair Hub after capacity clears
    const reassignRes = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01', note: 'Reassigned after slot opened.' },
    });
    assert.equal(reassignRes.status, 201);
    const sr2Id = reassignRes.json.data.serviceRequest.id;

    // Accept assignment
    const acceptRes = await request(`/service-requests/${sr2Id}/accept`, {
      method: 'POST',
      token: svcToken,
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.json.data.serviceRequest.assignmentStatus, 'Accepted');

    // Submit inspection form with supporting evidence
    const scEv = await request('/files/claim-evidence', {
      method: 'POST',
      token: svcToken,
      body: makeEvidenceFormData('board-thermal.png'),
    });
    assert.equal(scEv.status, 201);

    const inspectRes = await request(`/service-requests/${sr2Id}/inspection`, {
      method: 'POST',
      token: svcToken,
      body: {
        inspectionDate: recentIsoDate(0),
        diagnosis: 'Shorted PD controller IC U42 on main logic board.',
        productCondition: 'Clean chassis, no impact or liquid marks.',
        findings: 'Thermal camera confirmed controller overcurrent draw during USB-C handshake.',
        supportingEvidenceIds: [scEv.json.data.file.id],
      },
    });
    assert.equal(inspectRes.status, 200);
    assert.equal(inspectRes.json.data.serviceRequest.claim.status, 'Inspection In Progress');

    // Update repair status -> Awaiting Parts -> Replacement Recommended
    const awaitingRes = await request(`/service-requests/${sr2Id}/status`, {
      method: 'PATCH',
      token: svcToken,
      body: {
        repairStatus: 'Awaiting Parts',
        repairDetails: 'Checked stock for rev-B logic board.',
        partsUsed: ['USB-PD IC'],
      },
    });
    assert.equal(awaitingRes.status, 200);
    assert.equal(awaitingRes.json.data.serviceRequest.repairStatus, 'Awaiting Parts');

    const replacementUpdate = await request(`/service-requests/${sr2Id}/status`, {
      method: 'PATCH',
      token: svcToken,
      body: {
        repairStatus: 'Replacement Recommended',
        repairDetails: 'Board trace damage beneath BGA pad requires unit replacement.',
      },
    });
    assert.equal(replacementUpdate.status, 200);
    assert.equal(replacementUpdate.json.data.serviceRequest.repairStatus, 'Replacement Recommended');

    // Service center cannot unilaterally change claim status to Resolved/Closed
    const svcResolveForbidden = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: svcToken,
      body: { status: 'Resolved' },
    });
    assert.equal(svcResolveForbidden.status, 403);

    // Submit final service report (awaiting manufacturer confirmation)
    const reportRes = await request(`/service-requests/${sr2Id}/report`, {
      method: 'POST',
      token: svcToken,
      body: {
        resolutionType: 'Replacement Recommended',
        summary: 'Completed diagnostic testing; recommending full unit replacement under warranty.',
        partsUsed: ['Diagnostic harness'],
        supportingEvidenceIds: [scEv.json.data.file.id],
      },
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.json.data.serviceRequest.resolutionType, 'Replacement Recommended');
    assert.equal(reportRes.json.data.serviceRequest.awaitingManufacturerConfirmation, true);

    // Manufacturer confirms resolution -> Resolved -> Closed
    const resolveRes = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Resolved', note: 'Replacement unit dispatched to customer.' },
    });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.json.data.claim.status, 'Resolved');

    const closeRes = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Closed', note: 'Customer confirmed receipt.' },
    });
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.json.data.claim.status, 'Closed');

    // Timeline check: chronological & records submission, approval, assignment, decline, accept, inspection, repair, report, resolved, closed
    const activitiesRes = await request(`/claims/${claimId}/activities`, { token: custToken });
    assert.equal(activitiesRes.status, 200);
    const types = activitiesRes.json.data.activities.map((a) => a.activityType);
    for (const expectedType of [
      'CLAIM_SUBMITTED',
      'CLAIM_APPROVED',
      'SERVICE_CENTER_ASSIGNED',
      'SERVICE_ASSIGNMENT_DECLINED',
      'SERVICE_ASSIGNMENT_ACCEPTED',
      'INSPECTION_RECORDED',
      'REPAIR_STATUS_UPDATED',
      'SERVICE_REPORT_SUBMITTED',
      'CLAIM_RESOLVED',
      'CLAIM_CLOSED',
    ]) {
      assert.ok(types.includes(expectedType), `Missing timeline activity ${expectedType}`);
    }

    // Notifications verification & user isolation
    const custNotifs = await request('/notifications', { token: custToken });
    assert.equal(custNotifs.status, 200);
    assert.ok(custNotifs.json.data.unreadCount > 0);
    const firstNotifId = custNotifs.json.data.notifications[0].id;

    // Manufacturer cannot mark customer's notification read
    const crossRead = await request(`/notifications/${firstNotifId}/read`, {
      method: 'PATCH',
      token: mfgAToken,
    });
    assert.equal(crossRead.status, 403);

    // Customer marks one read, updates preferences, then marks all read
    const markOne = await request(`/notifications/${firstNotifId}/read`, {
      method: 'PATCH',
      token: custToken,
    });
    assert.equal(markOne.status, 200);
    assert.ok(markOne.json.data.notification.readAt);

    const prefRes = await request('/notifications/preferences', {
      method: 'PATCH',
      token: custToken,
      body: { emailEnabled: true },
    });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.json.data.preferences.emailEnabled, true);

    const markAll = await request('/notifications/read-all', {
      method: 'PATCH',
      token: custToken,
    });
    assert.equal(markAll.status, 200);

    const unreadAfter = await request('/notifications/unread-count', { token: custToken });
    assert.equal(unreadAfter.status, 200);
    assert.equal(unreadAfter.json.data.unreadCount, 0);
  });

  it('blocks generic PATCH bypasses for service statuses, enforces Resolved report prerequisite and retailer restrictions, and preserves Claim/ServiceRequest consistency', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const retailerToken = await login('retailer@circuitlane.demo');
    const svcToken = await login('service@apexrepair.demo');

    // Submit claim on reg_demo_01 (retailerId = biz_circuitlane_01)
    const createRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Display / Screen',
        description: 'Backlight dims intermittently on upper-right edge.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(createRes.status, 201);
    const claimId = createRes.json.data.claim.id;

    // Retailer (CircuitLane, without review_claims permission) cannot use generic PATCH to bypass permissions
    for (const attemptedStatus of [
      'Under Review',
      'More Information Required',
      'On Hold',
      'Approved',
      'Rejected',
      'Service Assigned',
      'Inspection In Progress',
      'Repair In Progress',
      'Resolved',
      'Closed',
    ]) {
      const retailerPatch = await request(`/claims/${claimId}/status`, {
        method: 'PATCH',
        token: retailerToken,
        body: {
          status: attemptedStatus,
          rejectionReason: attemptedStatus === 'Rejected' ? 'Attempted bypass' : '',
        },
      });
      assert.equal(
        retailerPatch.status,
        403,
        `Expected 403 for retailer generic PATCH to ${attemptedStatus}, got ${retailerPatch.status}`
      );
    }

    // Manufacturer approves claim via dedicated review workflow
    const approveRes = await request(`/claims/${claimId}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Approved', note: 'Verified warranty entitlement' },
    });
    assert.equal(approveRes.status, 200);

    // Manufacturer cannot directly set Service Assigned, Inspection In Progress, Repair In Progress, Resolved, or Closed via PATCH
    for (const blockedStatus of [
      'Service Assigned',
      'Inspection In Progress',
      'Repair In Progress',
      'Resolved',
      'Closed',
    ]) {
      const patchRes = await request(`/claims/${claimId}/status`, {
        method: 'PATCH',
        token: mfgAToken,
        body: { status: blockedStatus },
      });
      assert.equal(
        patchRes.status,
        422,
        `Expected 422 when Approved claim tries generic PATCH to ${blockedStatus}, got ${patchRes.status}`
      );
    }

    // Assign authorized service center -> Claim becomes Service Assigned & SR #1 is Assigned
    const assign1 = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    assert.equal(assign1.status, 201);
    const sr1Id = assign1.json.data.serviceRequest.id;

    // Cannot revert Service Assigned -> Approved or jump to Inspection/Repair/Resolved via generic PATCH
    for (const blockedDuringAssigned of [
      'Approved',
      'Inspection In Progress',
      'Repair In Progress',
      'Resolved',
    ]) {
      const patchAssigned = await request(`/claims/${claimId}/status`, {
        method: 'PATCH',
        token: mfgAToken,
        body: { status: blockedDuringAssigned },
      });
      assert.equal(patchAssigned.status, 422);
    }

    // Decline SR #1 -> Claim reverts to Approved (assignedServiceCenterId=null), SR #1 becomes Declined / Assignment Cancelled
    const declineRes = await request(`/service-requests/${sr1Id}/decline`, {
      method: 'POST',
      token: svcToken,
      body: { reason: 'LCD cleanroom bench occupied through Friday.' },
    });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.json.data.serviceRequest.assignmentStatus, 'Declined');
    assert.equal(declineRes.json.data.serviceRequest.repairStatus, 'Assignment Cancelled');

    const claimPostDecline = await request(`/claims/${claimId}`, { token: mfgAToken });
    assert.equal(claimPostDecline.json.data.claim.status, 'Approved');
    assert.equal(claimPostDecline.json.data.claim.assignedServiceCenterId, null);

    // Reassign -> SR #2 -> Accept -> Inspect -> Claim is Inspection In Progress
    const assign2 = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    assert.equal(assign2.status, 201);
    const sr2Id = assign2.json.data.serviceRequest.id;

    await request(`/service-requests/${sr2Id}/accept`, { method: 'POST', token: svcToken });
    const inspectRes = await request(`/service-requests/${sr2Id}/inspection`, {
      method: 'POST',
      token: svcToken,
      body: {
        inspectionDate: recentIsoDate(0),
        diagnosis: 'Degraded eDP backlight inverter stage.',
        productCondition: 'Intact display assembly',
        findings: 'Confirmed backlight dropout under brightness sweep.',
      },
    });
    assert.equal(inspectRes.status, 200);
    assert.equal(inspectRes.json.data.serviceRequest.claim.status, 'Inspection In Progress');

    // Manufacturer STILL cannot mark Resolved before final service report is submitted
    const resolveWithoutReport = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Resolved' },
    });
    assert.equal(resolveWithoutReport.status, 422);

    // Service center updates repair & submits final report
    await request(`/service-requests/${sr2Id}/status`, {
      method: 'PATCH',
      token: svcToken,
      body: { repairStatus: 'Repair In Progress', repairDetails: 'Swapping display assembly.' },
    });
    const reportRes = await request(`/service-requests/${sr2Id}/report`, {
      method: 'POST',
      token: svcToken,
      body: {
        resolutionType: 'Repaired',
        summary: 'Replaced display assembly and verified backlight uniformity across brightness levels.',
      },
    });
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.json.data.serviceRequest.awaitingManufacturerConfirmation, true);

    // Even if retailer had review_claims permission, retailer cannot resolve or close claims
    const store = getStore();
    const circuitMem = store.businessMemberships.find((m) => m.id === 'mem_circuitlane_daniel');
    circuitMem.permissions.push('review_claims');
    const retailerResolve = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: retailerToken,
      body: { status: 'Resolved' },
    });
    assert.equal(retailerResolve.status, 403);

    // Manufacturer confirms submitted final report -> Claim Resolved, SR Completed & confirmation cleared
    const confirmResolve = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Resolved', note: 'Confirmed completed repair report.' },
    });
    assert.equal(confirmResolve.status, 200);
    assert.equal(confirmResolve.json.data.claim.status, 'Resolved');
    assert.equal(confirmResolve.json.data.claim.serviceHistory[0].assignmentStatus, 'Completed');
    assert.equal(confirmResolve.json.data.claim.serviceHistory[0].awaitingManufacturerConfirmation, false);

    // Closed succeeds only after Resolved
    const closeAfterResolve = await request(`/claims/${claimId}/status`, {
      method: 'PATCH',
      token: mfgAToken,
      body: { status: 'Closed', note: 'Case finalized.' },
    });
    assert.equal(closeAfterResolve.status, 200);
    assert.equal(closeAfterResolve.json.data.claim.status, 'Closed');
  });

  it('reports email notification delivery honestly as skipped when unconfigured or provider transport is unavailable, keeping in-app notifications intact', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');

    // Enable email notifications preference on customer
    const prefRes = await request('/notifications/preferences', {
      method: 'PATCH',
      token: custToken,
      body: { inAppEnabled: true, emailEnabled: true },
    });
    assert.equal(prefRes.status, 200);

    const prevEmailProvider = process.env.EMAIL_PROVIDER;
    try {
      // 1) No provider configured
      delete process.env.EMAIL_PROVIDER;
      const c1 = await request('/claims', {
        method: 'POST',
        token: custToken,
        body: {
          registeredProductId: 'reg_demo_01',
          issueCategory: 'Connectivity / Ports',
          description: 'Thunderbolt port disconnects external display intermittently.',
          issueDate: recentIsoDate(1),
        },
      });
      assert.equal(c1.status, 201);

      const custNotifs1 = await request('/notifications', { token: custToken });
      const latest1 = custNotifs1.json.data.notifications[0];
      assert.equal(latest1.deliveryChannels.inApp.status, 'delivered');
      assert.equal(latest1.deliveryChannels.email.status, 'skipped');
      assert.match(latest1.deliveryChannels.email.reason, /not configured/i);

      // 2) Provider env var set, but real transport integration does not exist yet -> must report skipped, NEVER sent
      process.env.EMAIL_PROVIDER = 'sendgrid';
      const approveRes = await request(`/claims/${c1.json.data.claim.id}/review`, {
        method: 'POST',
        token: mfgAToken,
        body: { decision: 'Approved', note: 'Email check approval' },
      });
      assert.equal(approveRes.status, 200);

      const custNotifs2 = await request('/notifications', { token: custToken });
      const latest2 = custNotifs2.json.data.notifications[0];
      assert.equal(latest2.deliveryChannels.inApp.status, 'delivered');
      assert.notEqual(latest2.deliveryChannels.email.status, 'sent');
      assert.equal(latest2.deliveryChannels.email.status, 'skipped');
      assert.match(latest2.deliveryChannels.email.reason, /unavailable|not integrated/i);
    } finally {
      if (prevEmailProvider === undefined) {
        delete process.env.EMAIL_PROVIDER;
      } else {
        process.env.EMAIL_PROVIDER = prevEmailProvider;
      }
    }
  });

  it('rejects service-center decline without mutating ServiceRequest when parent Claim cannot transition back to Approved', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const svcToken = await login('service@apexrepair.demo');

    // Submit and approve claim, then assign service center
    const submitRes = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Hardware Malfunction',
        description: 'Fan controller stays stuck at zero RPM under synthetic load.',
        issueDate: recentIsoDate(2),
      },
    });
    assert.equal(submitRes.status, 201);
    const claimId = submitRes.json.data.claim.id;

    const approveRes = await request(`/claims/${claimId}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Approved', note: 'Approved for decline integrity check' },
    });
    assert.equal(approveRes.status, 200);

    const assignRes = await request(`/claims/${claimId}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    assert.equal(assignRes.status, 201);
    const srId = assignRes.json.data.serviceRequest.id;

    // Move parent claim to a status where reverting to Approved is invalid (e.g., Inspection In Progress)
    const store = getStore();
    const claimRecord = store.claims.find((c) => c.id === claimId);
    claimRecord.status = 'Inspection In Progress';

    // Service center attempts decline -> must fail with 422 BEFORE mutating ServiceRequest or Claim
    const failedDecline = await request(`/service-requests/${srId}/decline`, {
      method: 'POST',
      token: svcToken,
      body: { reason: 'Bench unavailable after status mismatch.' },
    });
    assert.equal(failedDecline.status, 422);

    // ServiceRequest must remain Assigned and Claim must remain in its original state
    const srCheck = await request(`/service-requests/${srId}`, { token: svcToken });
    assert.equal(srCheck.status, 200);
    assert.equal(srCheck.json.data.serviceRequest.assignmentStatus, 'Assigned');
    assert.equal(srCheck.json.data.serviceRequest.repairStatus, 'Assigned');
    assert.equal(srCheck.json.data.serviceRequest.declineReason, '');

    const claimCheck = await request(`/claims/${claimId}`, { token: mfgAToken });
    assert.equal(claimCheck.status, 200);
    assert.equal(claimCheck.json.data.claim.status, 'Inspection In Progress');
    assert.equal(claimCheck.json.data.claim.assignedServiceCenterId, 'biz_apexrepair_01');
  });

  it('blocks cross-claim evidence reuse and prevents service inspection regression on active repairs', async () => {
    const custToken = await login('customer@claimback.demo');
    const mfgAToken = await login('manufacturer@novatech.demo');
    const svcToken = await login('service@apexrepair.demo');

    // Create and verify a fresh second product registration so issueDate is clock-independent
    const newRegRes = await request('/registrations', {
      method: 'POST',
      token: custToken,
      body: {
        productId: 'prd_novaphone_x',
        serialNumber: 'NPX-CROSS-EV-01',
        purchaseDate: recentIsoDate(15),
      },
    });
    assert.equal(newRegRes.status, 201);
    const secondRegId = newRegRes.json.data.registration.id;
    const verifyReg2 = await request(`/registrations/${secondRegId}/verify`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Verified' },
    });
    assert.equal(verifyReg2.status, 200);

    // Submit claim 1 with its own evidence file
    const ev1 = await request('/files/claim-evidence', {
      method: 'POST',
      token: custToken,
      body: makeEvidenceFormData('ev-claim1.png'),
    });
    const ev1Id = ev1.json.data.file.id;

    const clm1 = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: 'reg_demo_01',
        issueCategory: 'Hardware Malfunction',
        description: 'SSD controller disconnects randomly.',
        issueDate: recentIsoDate(3),
        evidenceIds: [ev1Id],
      },
    });
    assert.equal(clm1.status, 201);

    // Reusing evidence already attached to Claim 1 in another claim must be blocked (409)
    const cust2Claim = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: secondRegId,
        issueCategory: 'Display / Screen',
        description: 'Attempting to attach Claim 1 evidence to another claim.',
        issueDate: recentIsoDate(2),
        evidenceIds: [ev1Id],
      },
    });
    assert.equal(cust2Claim.status, 409);

    // Registration invoice cannot be reused directly as claim evidence (422)
    const invAsEvidence = await request('/claims', {
      method: 'POST',
      token: custToken,
      body: {
        registeredProductId: secondRegId,
        issueCategory: 'Display / Screen',
        description: 'Attempting to attach registration invoice as claim evidence.',
        issueDate: recentIsoDate(2),
        evidenceIds: ['inv_demo_01'],
      },
    });
    assert.equal(invAsEvidence.status, 422);

    // Advance Claim 1 through Approval -> Assign -> Accept -> Inspection -> Repair In Progress
    await request(`/claims/${clm1.json.data.claim.id}/review`, {
      method: 'POST',
      token: mfgAToken,
      body: { decision: 'Approved', note: 'Approved for repair check' },
    });
    const assign = await request(`/claims/${clm1.json.data.claim.id}/assign-service-center`, {
      method: 'POST',
      token: mfgAToken,
      body: { serviceCenterId: 'biz_apexrepair_01' },
    });
    const srId = assign.json.data.serviceRequest.id;
    await request(`/service-requests/${srId}/accept`, { method: 'POST', token: svcToken });
    await request(`/service-requests/${srId}/status`, {
      method: 'PATCH',
      token: svcToken,
      body: { repairStatus: 'Repair In Progress', repairDetails: 'Replacing storage module.' },
    });

    // Submitting a new inspection while claim is already in Repair In Progress must be blocked (422)
    const regressInspect = await request(`/service-requests/${srId}/inspection`, {
      method: 'POST',
      token: svcToken,
      body: {
        inspectionDate: recentIsoDate(1),
        diagnosis: 'Late inspection attempt',
        productCondition: 'Open bench',
        findings: 'Should be rejected when repair already started',
      },
    });
    assert.equal(regressInspect.status, 422);
  });
});
