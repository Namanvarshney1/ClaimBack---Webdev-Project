process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const { resetStore } = require('../src/repositories/memory/store');

let server;
let baseUrl;

async function request(path, { method = 'GET', body, token, cookie, headers = {} } = {}) {
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  if (cookie) reqHeaders.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const json = await res.json().catch(() => null);
  return { status: res.status, json, setCookie };
}

function extractCookieHeader(setCookieArray) {
  if (!Array.isArray(setCookieArray) || setCookieArray.length === 0) return '';
  return setCookieArray.map((c) => c.split(';')[0]).join('; ');
}

describe('ClaimBack Part 1 — Foundation & User Management API', () => {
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

  it('health endpoint reports in-memory mode with MongoDB disabled', async () => {
    const res = await request('/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.success, true);
    assert.equal(res.json.data.dataStore, 'memory');
    assert.equal(res.json.data.mongodbEnabled, false);
  });

  it('registers customer securely, enforces password policy, and blocks role escalation', async () => {
    const weakRes = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Test User',
        email: 'weak@example.com',
        password: 'short',
      },
    });
    assert.equal(weakRes.status, 422);
    assert.equal(weakRes.json.success, false);
    assert.ok(Array.isArray(weakRes.json.errors));

    const escalationRes = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Evil Admin',
        email: 'evil@example.com',
        password: 'ValidPassword@123',
        role: 'super_admin',
      },
    });
    assert.equal(escalationRes.status, 422);

    for (const invalidPhone of ['12345', '123456789', '12345678901', 'abc1234567', '+1-555-0109', ' 5550109000']) {
      const badPhoneRes = await request('/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Bad Phone',
          email: `bad_${invalidPhone.replace(/[^a-z0-9]/gi, '')}@example.com`,
          password: 'ValidPassword@123',
          phone: invalidPhone,
        },
      });
      assert.equal(badPhoneRes.status, 422, `Expected 422 for phone "${invalidPhone}"`);
    }

    const regRes = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Jordan Lee',
        email: 'Jordan.Lee@Example.com',
        password: 'ValidPassword@123',
        phone: '5550109000',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.data.user.phone, '5550109000');

    // Profile-update API also rejects invalid phones and accepts 10 digits
    const badProfilePhone = await request('/users/me', {
      method: 'PATCH',
      token: regRes.json.data.accessToken,
      body: { phone: '12345' },
    });
    assert.equal(badProfilePhone.status, 422);

    const goodProfilePhone = await request('/users/me', {
      method: 'PATCH',
      token: regRes.json.data.accessToken,
      body: { phone: '9876543210' },
    });
    assert.equal(goodProfilePhone.status, 200);
    assert.equal(goodProfilePhone.json.data.user.phone, '9876543210');
    assert.equal(regRes.json.data.user.email, 'jordan.lee@example.com');
    assert.equal(regRes.json.data.user.role, 'customer');
    assert.equal(regRes.json.data.user.passwordHash, undefined);
    assert.ok(regRes.json.data.accessToken);
    assert.ok(regRes.setCookie.some((c) => c.startsWith('cb_refresh_token=') && c.includes('HttpOnly')));

    const dupRes = await request('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Jordan Duplicate',
        email: 'jordan.lee@example.com',
        password: 'ValidPassword@123',
      },
    });
    assert.equal(dupRes.status, 409);
  });

  it('handles login, token validation, refresh rotation, logout, and suspended accounts', async () => {
    const badLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'WrongPassword@1' },
    });
    assert.equal(badLogin.status, 401);

    const suspendedLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'suspended@claimback.demo', password: 'ClaimBack@2026' },
    });
    assert.equal(suspendedLogin.status, 403);

    const loginRes = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'ClaimBack@2026' },
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.json.data.accessToken;
    const cookie = extractCookieHeader(loginRes.setCookie);

    const unauthMe = await request('/auth/me');
    assert.equal(unauthMe.status, 401);

    const badTokenMe = await request('/auth/me', { token: 'invalid.jwt.token' });
    assert.equal(badTokenMe.status, 401);

    const meRes = await request('/auth/me', { token });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.json.data.user.email, 'customer@claimback.demo');

    const refreshRes = await request('/auth/refresh', { method: 'POST', cookie });
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.json.data.accessToken);
    const rotatedCookie = extractCookieHeader(refreshRes.setCookie);

    // Old refresh token was rotated/revoked
    const replayRes = await request('/auth/refresh', { method: 'POST', cookie });
    assert.equal(replayRes.status, 401);

    const logoutRes = await request('/auth/logout', { method: 'POST', cookie: rotatedCookie });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRefresh = await request('/auth/refresh', {
      method: 'POST',
      cookie: rotatedCookie,
    });
    assert.equal(afterLogoutRefresh.status, 401);
  });

  it('supports forgot-password, reset-password, and change-password', async () => {
    const forgotRes = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'customer@claimback.demo' },
    });
    assert.equal(forgotRes.status, 200);
    const resetToken = forgotRes.json.data.resetTokenPreview;
    assert.ok(resetToken);

    const resetRes = await request('/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, newPassword: 'NewStrongPass@2026' },
    });
    assert.equal(resetRes.status, 200);

    const oldLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'ClaimBack@2026' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'NewStrongPass@2026' },
    });
    assert.equal(newLogin.status, 200);

    const changeRes = await request('/auth/change-password', {
      method: 'PATCH',
      token: newLogin.json.data.accessToken,
      body: {
        currentPassword: 'NewStrongPass@2026',
        newPassword: 'EvenNewerPass@2026',
      },
    });
    assert.equal(changeRes.status, 200);
  });

  it('enforces RBAC and tenant isolation across businesses, headers, and invitations', async () => {
    const custLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'ClaimBack@2026' },
    });
    const custToken = custLogin.json.data.accessToken;

    // Customer cannot list users or businesses
    const custUsers = await request('/users', { token: custToken });
    assert.equal(custUsers.status, 403);

    const custBusinesses = await request('/businesses', { token: custToken });
    assert.equal(custBusinesses.status, 403);

    // Manufacturer A logs in
    const mfgALogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'manufacturer@novatech.demo', password: 'ClaimBack@2026' },
    });
    const mfgAToken = mfgALogin.json.data.accessToken;
    assert.equal(mfgALogin.json.data.activeBusiness.id, 'biz_novatech_01');

    // Manufacturer A can list only its own business
    const mfgABizList = await request('/businesses', { token: mfgAToken });
    assert.equal(mfgABizList.status, 200);
    assert.equal(mfgABizList.json.data.businesses.length, 1);
    assert.equal(mfgABizList.json.data.businesses[0].id, 'biz_novatech_01');

    // Manufacturer A cannot access Manufacturer B (Veridian)
    const crossTenantGet = await request('/businesses/biz_veridian_02', { token: mfgAToken });
    assert.equal(crossTenantGet.status, 403);

    const crossTenantPatch = await request('/businesses/biz_veridian_02', {
      method: 'PATCH',
      token: mfgAToken,
      body: { name: 'Hijacked' },
    });
    assert.equal(crossTenantPatch.status, 403);

    // Spoofed X-Business-Id header is rejected
    const spoofedHeader = await request('/auth/me', {
      token: mfgAToken,
      headers: { 'X-Business-Id': 'biz_veridian_02' },
    });
    assert.equal(spoofedHeader.status, 403);

    // Manufacturer A invites a user; invitation does not grant access until accepted
    const inviteRes = await request('/businesses/biz_novatech_01/invitations', {
      method: 'POST',
      token: mfgAToken,
      body: { email: 'customer@claimback.demo', role: 'Claim Reviewer' },
    });
    assert.equal(inviteRes.status, 201);
    const inviteToken = inviteRes.json.data.invitationTokenPreview;
    assert.ok(inviteToken);

    const beforeAccept = await request('/businesses/biz_novatech_01', { token: custToken });
    assert.equal(beforeAccept.status, 403);

    // Customer accepts invitation -> gains access to NovaTech
    const acceptRes = await request('/invitations/accept', {
      method: 'POST',
      token: custToken,
      body: { token: inviteToken },
    });
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.json.data.membership.membershipStatus, 'Active');

    const afterAccept = await request('/businesses/biz_novatech_01', { token: custToken });
    assert.equal(afterAccept.status, 200);

    // Non-admin member ('Claim Reviewer') cannot invite others
    const nonAdminInvite = await request('/businesses/biz_novatech_01/invitations', {
      method: 'POST',
      token: custToken,
      body: { email: 'another@example.com', role: 'Member' },
    });
    assert.equal(nonAdminInvite.status, 403);
  });

  it('allows Super Admin governance and enforces immediate user suspension', async () => {
    const adminLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'admin@claimback.demo', password: 'ClaimBack@2026' },
    });
    const adminToken = adminLogin.json.data.accessToken;

    const createBiz = await request('/businesses', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Horizon Optics',
        businessType: 'Manufacturer',
        email: 'ops@horizon.demo',
        country: 'Canada',
      },
    });
    assert.equal(createBiz.status, 201);
    assert.equal(createBiz.json.data.business.status, 'Active');

    // Customer logs in, then gets suspended by Super Admin
    const custLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'customer@claimback.demo', password: 'ClaimBack@2026' },
    });
    const custToken = custLogin.json.data.accessToken;

    const suspendRes = await request('/users/usr_customer_01/status', {
      method: 'PATCH',
      token: adminToken,
      body: { accountStatus: 'Suspended' },
    });
    assert.equal(suspendRes.status, 200);

    // Existing token is immediately rejected
    const blockedMe = await request('/auth/me', { token: custToken });
    assert.equal(blockedMe.status, 403);
  });

  it('blocks role-mismatched business creation, last-admin self-demotion, and revokes refresh sessions on password change', async () => {
    const retailerLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'retailer@circuitlane.demo', password: 'ClaimBack@2026' },
    });
    assert.equal(retailerLogin.status, 200);
    const retailerToken = retailerLogin.json.data.accessToken;
    const retailerCookie = extractCookieHeader(retailerLogin.setCookie);

    // Retailer cannot create a Manufacturer workspace
    const wrongBiz = await request('/businesses', {
      method: 'POST',
      token: retailerToken,
      body: {
        name: 'Rogue Mfg Workspace',
        businessType: 'Manufacturer',
        email: 'roguemfg@claimback.demo',
        country: 'USA',
      },
    });
    assert.equal(wrongBiz.status, 403);

    // Last active Business Admin cannot demote themselves
    const demoteSelf = await request('/memberships/mem_circuitlane_daniel', {
      method: 'PATCH',
      token: retailerToken,
      body: { role: 'Member' },
    });
    assert.equal(demoteSelf.status, 422);

    // Password change revokes active refresh sessions
    const pwdChange = await request('/auth/change-password', {
      method: 'PATCH',
      token: retailerToken,
      body: { currentPassword: 'ClaimBack@2026', newPassword: 'NewClaimPassword@2026' },
    });
    assert.equal(pwdChange.status, 200);

    const oldRefresh = await request('/auth/refresh', {
      method: 'POST',
      headers: { Cookie: retailerCookie },
    });
    assert.equal(oldRefresh.status, 401);
  });
});
