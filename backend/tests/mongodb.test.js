process.env.NODE_ENV = 'test';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const mongoose = require('mongoose');

const BACKEND_ROOT = path.resolve(__dirname, '..');

function runNodeInline(script, envOverrides = {}) {
  return spawnSync(process.execPath, ['-e', script], {
    cwd: BACKEND_ROOT,
    env: { ...process.env, ...envOverrides },
    encoding: 'utf8',
    timeout: 20000,
  });
}

describe('ClaimBack MongoDB Integration & Parity', () => {
  it('exposes identical method signatures across all 17 memory and MongoDB repositories', () => {
    const repoNames = [
      'user.repository.js',
      'business.repository.js',
      'membership.repository.js',
      'relationship.repository.js',
      'invitation.repository.js',
      'token.repository.js',
      'product.repository.js',
      'warrantyPolicy.repository.js',
      'registration.repository.js',
      'invoice.repository.js',
      'claim.repository.js',
      'claimActivity.repository.js',
      'serviceRequest.repository.js',
      'notification.repository.js',
      'auditLog.repository.js',
      'scheduledJob.repository.js',
      'reminderLog.repository.js',
    ];

    assert.equal(repoNames.length, 17);

    for (const file of repoNames) {
      const memRepo = require(path.join(BACKEND_ROOT, 'src/repositories/memory', file));
      const mongoRepo = require(path.join(BACKEND_ROOT, 'src/repositories/mongo', file));

      const memMethods = Object.getOwnPropertyNames(Object.getPrototypeOf(memRepo)).filter(
        (m) => m !== 'constructor' && !m.startsWith('_')
      );
      const mongoMethods = new Set(
        Object.getOwnPropertyNames(Object.getPrototypeOf(mongoRepo)).filter(
          (m) => m !== 'constructor' && !m.startsWith('_')
        )
      );

      for (const method of memMethods) {
        assert.ok(
          mongoMethods.has(method),
          `Mongo repository ${file} is missing method "${method}"`
        );
      }
    }
  });

  it('fails startup cleanly without silent memory fallback when MongoDB is enabled/selected but unavailable or misconfigured', () => {
    // Case 1: DATA_STORE=mongodb with MONGODB_ENABLED=false must throw
    const mismatchA = runNodeInline(
      "require('./src/repositories');",
      {
        NODE_ENV: 'development',
        TEST_USE_MONGODB: 'true',
        DATA_STORE: 'mongodb',
        MONGODB_ENABLED: 'false',
        JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-ok',
        JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-ok',
      }
    );
    assert.notEqual(mismatchA.status, 0);
    assert.match(mismatchA.stderr, /MONGODB_ENABLED=true/);

    // Case 2: MONGODB_ENABLED=true with unreachable MongoDB endpoint must reject startup cleanly
    const unreachable = runNodeInline(
      "const { startServer } = require('./src/server'); startServer().catch((e) => { console.error(e.message); process.exit(1); });",
      {
        NODE_ENV: 'development',
        TEST_USE_MONGODB: 'true',
        DATA_STORE: 'mongodb',
        MONGODB_ENABLED: 'true',
        MONGODB_URI: 'mongodb://127.0.0.1:27999/ClaimBack',
        MONGODB_CONNECT_TIMEOUT_MS: '1000',
        JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-chars-ok',
        JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars-ok',
      }
    );
    assert.notEqual(unreachable.status, 0);
    assert.ok(unreachable.stderr.length > 0);
  });

  it('enforces identical relationshipType enum rules across memory and MongoDB repositories', async () => {
    const memRelRepo = require(path.join(BACKEND_ROOT, 'src/repositories/memory/relationship.repository'));
    const mongoRelRepo = require(path.join(BACKEND_ROOT, 'src/repositories/mongo/relationship.repository'));
    const { RELATIONSHIP_TYPES } = require(path.join(BACKEND_ROOT, 'src/config/constants'));

    assert.deepEqual(
      Object.values(RELATIONSHIP_TYPES).sort(),
      ['Manufacturer-Retailer', 'Manufacturer-ServiceCenter']
    );

    const fakeObjIdA = new mongoose.Types.ObjectId().toString();
    const fakeObjIdB = new mongoose.Types.ObjectId().toString();

    await assert.rejects(
      () =>
        memRelRepo.create({
          sourceBusinessId: fakeObjIdA,
          targetBusinessId: fakeObjIdB,
          relationshipType: 'manufacturer_to_service_center',
          status: 'Active',
        }),
      (err) => err.statusCode === 422
    );

    await assert.rejects(
      () =>
        mongoRelRepo.create({
          sourceBusinessId: fakeObjIdA,
          targetBusinessId: fakeObjIdB,
          relationshipType: 'manufacturer_to_service_center',
          status: 'Active',
        }),
      (err) => err.statusCode === 422
    );
  });

  it('persists full Parts 1-4 workflows in MongoDB and retains data across backend restart when Atlas/MongoDB is configured', async (t) => {
    require('dotenv').config({ path: path.join(BACKEND_ROOT, '.env') });

    const candidateUri = process.env.MONGODB_URI || '';
    if (!candidateUri) {
      if (process.env.REQUIRE_LIVE_MONGODB === 'true') {
        assert.fail('MONGODB_URI is required when REQUIRE_LIVE_MONGODB=true');
      }
      t.skip('MONGODB_URI is not configured in backend/.env; skipping live database suite');
      return;
    }

    // Probe connectivity before mutating process env for full server integration run
    const probeConn = await mongoose
      .createConnection(candidateUri, {
        dbName: process.env.MONGODB_DB_NAME || 'ClaimBack',
        serverSelectionTimeoutMS: 4000,
      })
      .asPromise()
      .catch(() => null);

    if (!probeConn) {
      if (process.env.REQUIRE_LIVE_MONGODB === 'true') {
        assert.fail('MongoDB endpoint configured in backend/.env is unreachable');
      }
      t.skip('Configured MONGODB_URI is not currently reachable (e.g. local/Atlas offline); skipping live suite');
      return;
    }
    await probeConn.close();

    // Run full isolated end-to-end persistence & restart test inside child process with TEST_USE_MONGODB=true
    const runTag = `mg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const childScript = `
      process.env.NODE_ENV = 'test';
      process.env.TEST_USE_MONGODB = 'true';
      process.env.DATA_STORE = 'mongodb';
      process.env.MONGODB_ENABLED = 'true';

      const assert = require('node:assert/strict');
      const http = require('node:http');
      const mongoose = require('mongoose');
      const { connectDatabase, disconnectDatabase } = require('./src/config/database');
      const app = require('./src/app');
      const repos = require('./src/repositories');
      const { hashPassword } = require('./src/utils/password');
      const { RELATIONSHIP_TYPES } = require('./src/config/constants');

      const tag = ${JSON.stringify(runTag)};
      const createdIds = {
        users: [],
        businesses: [],
        products: [],
        policies: [],
        registrations: [],
        invoices: [],
        storageKeys: [],
        claims: [],
        serviceRequests: [],
        auditActions: [],
      };

      async function api(baseUrl, p, { method = 'GET', body, token, headers = {}, cookie } = {}) {
        const reqHeaders = {
          ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        };
        if (token) reqHeaders.Authorization = 'Bearer ' + token;
        if (cookie) reqHeaders.Cookie = cookie;
        const res = await fetch(baseUrl + p, {
          method,
          headers: reqHeaders,
          body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
        });
        const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          return { status: res.status, json: await res.json(), setCookie };
        }
        return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), setCookie };
      }

      (async () => {
        const db = await connectDatabase();
        assert.equal(db.connected, true);
        assert.equal(db.dbName, 'ClaimBack');

        let server = http.createServer(app);
        await new Promise((r) => server.listen(0, '127.0.0.1', r));
        let baseUrl = 'http://127.0.0.1:' + server.address().port + '/api/v1';

        try {
          // Health reports active MongoDB mode
          const health = await api(baseUrl, '/health');
          assert.equal(health.status, 200);
          assert.equal(health.json.data.dataStore, 'mongodb');
          assert.equal(health.json.data.mongodbEnabled, true);
          assert.equal(health.json.data.mongodbConnected, true);
          assert.equal(health.json.data.dbName, 'ClaimBack');

          // 1. Public Customer Registration, 10-digit Phone Validation & Login + Refresh Rotation
          for (const badPhone of ['12345', '123456789', '12345678901', 'abc1234567', '+1-555-0100', ' 9876543210']) {
            const badReg = await api(baseUrl, '/auth/register', {
              method: 'POST',
              body: {
                fullName: 'Invalid Phone Customer',
                email: 'badphone_' + tag + '@claimback.test',
                password: 'ClaimBack@2026',
                phone: badPhone,
              },
            });
            assert.equal(badReg.status, 422, 'Expected 422 for phone "' + badPhone + '"');
          }

          // Mongoose schema also rejects invalid phone directly
          const UserModelCheck = require('./src/models/User.model');
          await assert.rejects(
            () =>
              UserModelCheck.create({
                fullName: 'Direct Invalid Phone',
                email: 'directbad_' + tag + '@claimback.test',
                passwordHash: '$2a$10$abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdef',
                phone: '12345',
              }),
            (err) => err.name === 'ValidationError'
          );

          // Existing account with legacy 6-digit phone inserted directly in MongoDB can fix it via profile update without deletion
          const legacyInserted = await UserModelCheck.collection.insertOne({
            fullName: 'Legacy Phone User ' + tag,
            email: 'legacy_' + tag + '@claimback.test',
            passwordHash: await hashPassword('ClaimBack@2026'),
            phone: '123456',
            role: 'customer',
            accountStatus: 'Active',
            emailVerified: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          createdIds.users.push(String(legacyInserted.insertedId));
          const legacyToken = (
            await api(baseUrl, '/auth/login', {
              method: 'POST',
              body: { email: 'legacy_' + tag + '@claimback.test', password: 'ClaimBack@2026' },
            })
          ).json.data.accessToken;
          const legacyBadFix = await api(baseUrl, '/users/me', {
            method: 'PATCH',
            token: legacyToken,
            body: { phone: '98765' },
          });
          assert.equal(legacyBadFix.status, 422);
          const legacyGoodFix = await api(baseUrl, '/users/me', {
            method: 'PATCH',
            token: legacyToken,
            body: { phone: '9876543210' },
          });
          assert.equal(legacyGoodFix.status, 200);
          assert.equal(legacyGoodFix.json.data.user.phone, '9876543210');

          const custEmail = 'cust_' + tag + '@claimback.test';
          const regRes = await api(baseUrl, '/auth/register', {
            method: 'POST',
            body: {
              fullName: 'Mongo Customer ' + tag,
              email: custEmail,
              password: 'ClaimBack@2026',
              phone: '9876543210',
            },
          });
          assert.equal(regRes.status, 201);
          assert.equal(regRes.json.data.user.phone, '9876543210');
          const custId = regRes.json.data.user.id;
          createdIds.users.push(custId);

          // Duplicate registration triggers 409 Conflict
          const dupReg = await api(baseUrl, '/auth/register', {
            method: 'POST',
            body: { fullName: 'Dup', email: custEmail, password: 'ClaimBack@2026' },
          });
          assert.equal(dupReg.status, 409);

          const loginRes = await api(baseUrl, '/auth/login', {
            method: 'POST',
            body: { email: custEmail, password: 'ClaimBack@2026' },
          });
          assert.equal(loginRes.status, 200);
          const custToken = loginRes.json.data.accessToken;
          const cookieHeader = (loginRes.setCookie || []).map((c) => c.split(';')[0]).join('; ');

          const refreshRes = await api(baseUrl, '/auth/refresh', { method: 'POST', cookie: cookieHeader });
          assert.equal(refreshRes.status, 200);

          // 2. Create scoped Super Admin, Manufacturer, Service Center & Business Relationships directly via repositories
          const pwHash = await hashPassword('ClaimBack@2026');
          const mfgUser = await repos.userRepository.create({
            fullName: 'Mongo Mfg ' + tag,
            email: 'mfg_' + tag + '@claimback.test',
            passwordHash: pwHash,
            role: 'manufacturer',
            accountStatus: 'Active',
            emailVerified: true,
          });
          const scUser = await repos.userRepository.create({
            fullName: 'Mongo SC ' + tag,
            email: 'sc_' + tag + '@claimback.test',
            passwordHash: pwHash,
            role: 'service_center',
            accountStatus: 'Active',
            emailVerified: true,
          });
          const adminUser = await repos.userRepository.create({
            fullName: 'Mongo Admin ' + tag,
            email: 'admin_' + tag + '@claimback.test',
            passwordHash: pwHash,
            role: 'super_admin',
            accountStatus: 'Active',
            emailVerified: true,
          });
          createdIds.users.push(mfgUser.id, scUser.id, adminUser.id);

          const mfgBiz = await repos.businessRepository.create({
            name: 'MongoTech ' + tag,
            businessType: 'Manufacturer',
            email: 'biz_mfg_' + tag + '@claimback.test',
            status: 'Active',
          });
          const scBiz = await repos.businessRepository.create({
            name: 'MongoRepair ' + tag,
            businessType: 'Service Center',
            email: 'biz_sc_' + tag + '@claimback.test',
            status: 'Active',
          });
          const retailerBiz = await repos.businessRepository.create({
            name: 'MongoRetail ' + tag,
            businessType: 'Retailer',
            email: 'biz_ret_' + tag + '@claimback.test',
            status: 'Active',
          });
          createdIds.businesses.push(mfgBiz.id, scBiz.id, retailerBiz.id);

          await repos.membershipRepository.create({
            userId: mfgUser.id,
            businessId: mfgBiz.id,
            role: 'Business Admin',
            membershipStatus: 'Active',
            joinedAt: new Date(),
          });
          await repos.membershipRepository.create({
            userId: scUser.id,
            businessId: scBiz.id,
            role: 'Business Admin',
            membershipStatus: 'Active',
            joinedAt: new Date(),
          });
          const scRel = await repos.relationshipRepository.create({
            sourceBusinessId: mfgBiz.id,
            targetBusinessId: scBiz.id,
            relationshipType: RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER,
            status: 'Active',
            authorizedAt: new Date(),
          });
          const retRel = await repos.relationshipRepository.create({
            sourceBusinessId: mfgBiz.id,
            targetBusinessId: retailerBiz.id,
            relationshipType: RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER,
            status: 'Active',
            authorizedAt: new Date(),
          });
          assert.equal(scRel.relationshipType, RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER);
          assert.equal(retRel.relationshipType, RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER);

          const mfgToken = (await api(baseUrl, '/auth/login', { method: 'POST', body: { email: mfgUser.email, password: 'ClaimBack@2026' } })).json.data.accessToken;
          const scToken = (await api(baseUrl, '/auth/login', { method: 'POST', body: { email: scUser.email, password: 'ClaimBack@2026' } })).json.data.accessToken;
          const adminToken = (await api(baseUrl, '/auth/login', { method: 'POST', body: { email: adminUser.email, password: 'ClaimBack@2026' } })).json.data.accessToken;

          // 3. Product & Warranty Policy Creation
          const prodRes = await api(baseUrl, '/products', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'MongoBook ' + tag,
              brand: 'MongoTech',
              modelNumber: 'MB-' + tag,
              category: 'Laptops',
              description: 'Persistent MongoDB test workstation',
            },
          });
          assert.equal(prodRes.status, 201);
          const productId = prodRes.json.data.product.id;
          createdIds.products.push(productId);

          // Additional active visible product, hidden product, inactive product & discontinued product
          const prod2Res = await api(baseUrl, '/products', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'MongoTab ' + tag,
              brand: 'MongoTech',
              modelNumber: 'MT-' + tag,
              category: 'Laptops',
              description: 'Second active customer-visible device',
              status: 'Active',
              isVisible: true,
            },
          });
          assert.equal(prod2Res.status, 201);
          createdIds.products.push(prod2Res.json.data.product.id);

          const hiddenProdRes = await api(baseUrl, '/products', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'HiddenProto ' + tag,
              brand: 'MongoTech',
              modelNumber: 'HP-' + tag,
              category: 'Laptops',
              description: 'Hidden manufacturer prototype',
              status: 'Active',
              isVisible: false,
            },
          });
          assert.equal(hiddenProdRes.status, 201);
          createdIds.products.push(hiddenProdRes.json.data.product.id);

          const inactiveProdRes = await api(baseUrl, '/products', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'DiscontinuedModel ' + tag,
              brand: 'MongoTech',
              modelNumber: 'DM-' + tag,
              category: 'Laptops',
              description: 'Discontinued device',
              status: 'Discontinued',
              isVisible: true,
            },
          });
          assert.equal(inactiveProdRes.status, 201);
          createdIds.products.push(inactiveProdRes.json.data.product.id);

          // Customer product list returns active+visible products only and strips manufacturer private contact details
          const custCatalog = await api(baseUrl, '/products?limit=100', { token: custToken });
          assert.equal(custCatalog.status, 200);
          const custProdIds = custCatalog.json.data.products.map((p) => p.id);
          assert.ok(custProdIds.includes(productId));
          assert.ok(custProdIds.includes(prod2Res.json.data.product.id));
          assert.ok(!custProdIds.includes(hiddenProdRes.json.data.product.id));
          assert.ok(!custProdIds.includes(inactiveProdRes.json.data.product.id));
          const custSample = custCatalog.json.data.products.find((p) => p.id === productId);
          assert.equal(custSample.manufacturer.email, undefined);

          // Invalid ObjectId in URL returns clean 404 (not 500 CastError)
          const badProdId = await api(baseUrl, '/products/not-a-valid-object-id', { token: mfgToken });
          assert.equal(badProdId.status, 404);

          const polRes = await api(baseUrl, '/warranties/policies', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'Standard 24M ' + tag,
              policyCode: 'POL-' + tag.slice(-6).toUpperCase(),
              productIds: [productId],
              durationMonths: 24,
              startRule: 'purchase_date',
              terms: 'Hardware coverage across authorized service centers.',
              effectiveFrom: '2026-01-01',
              status: 'Active',
            },
          });
          assert.equal(polRes.status, 201);
          const policyId = polRes.json.data.policy.id;
          createdIds.policies.push(policyId);

          // Category-based Active policy, Retired policy & out-of-date policy
          const catPolRes = await api(baseUrl, '/warranties/policies', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'Category Laptops 36M ' + tag,
              policyCode: 'CAT-' + tag.slice(-5).toUpperCase(),
              category: 'Laptops',
              durationMonths: 36,
              startRule: 'purchase_date',
              terms: 'Category-wide active laptop warranty.',
              effectiveFrom: '2025-01-01',
              status: 'Active',
            },
          });
          assert.equal(catPolRes.status, 201);
          createdIds.policies.push(catPolRes.json.data.policy.id);

          const retiredPolRes = await api(baseUrl, '/warranties/policies', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'Retired Laptop Policy ' + tag,
              policyCode: 'RET-' + tag.slice(-5).toUpperCase(),
              productIds: [productId],
              durationMonths: 12,
              terms: 'Retired policy excluded from customer view.',
              effectiveFrom: '2025-01-01',
              status: 'Retired',
            },
          });
          assert.equal(retiredPolRes.status, 201);
          createdIds.policies.push(retiredPolRes.json.data.policy.id);

          const expiredPolRes = await api(baseUrl, '/warranties/policies', {
            method: 'POST',
            token: mfgToken,
            body: {
              name: 'Expired Effective Range ' + tag,
              policyCode: 'EXP-' + tag.slice(-5).toUpperCase(),
              productIds: [productId],
              durationMonths: 12,
              terms: 'Expired effective range excluded from customer view.',
              effectiveFrom: '2020-01-01',
              effectiveUntil: '2020-12-31',
              status: 'Active',
            },
          });
          assert.equal(expiredPolRes.status, 201);
          createdIds.policies.push(expiredPolRes.json.data.policy.id);

          // Applicable policies dropdown API returns BOTH product-specific and category-based active policies for product1, and category-based policy for product2
          const custPolicies1 = await api(baseUrl, '/warranties/policies?productId=' + productId, { token: custToken });
          assert.equal(custPolicies1.status, 200);
          const polIds1 = custPolicies1.json.data.policies.map((p) => p.id);
          assert.ok(polIds1.includes(policyId));
          assert.ok(polIds1.includes(catPolRes.json.data.policy.id));
          assert.ok(!polIds1.includes(retiredPolRes.json.data.policy.id));
          assert.ok(!polIds1.includes(expiredPolRes.json.data.policy.id));

          const custPolicies2 = await api(baseUrl, '/warranties/policies?productId=' + prod2Res.json.data.product.id, { token: custToken });
          assert.equal(custPolicies2.status, 200);
          const polIds2 = custPolicies2.json.data.policies.map((p) => p.id);
          assert.ok(!polIds2.includes(policyId));
          assert.ok(polIds2.includes(catPolRes.json.data.policy.id));

          // 4. Invoice Upload (FileBlob in Mongo) & Customer Product Registration & Verification
          const invForm = new FormData();
          const pdfBytes = Buffer.from('%PDF-1.4\\n%MongoDB Invoice Persistence ' + tag + '\\n');
          invForm.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'mongo-invoice.pdf');
          const invRes = await api(baseUrl, '/files/invoices', { method: 'POST', token: custToken, body: invForm });
          assert.equal(invRes.status, 201);
          const invoiceId = invRes.json.data.invoice.id;
          createdIds.invoices.push(invoiceId);

          const regProdRes = await api(baseUrl, '/registrations', {
            method: 'POST',
            token: custToken,
            body: {
              productId,
              serialNumber: 'SN-' + tag,
              purchaseDate: new Date().toISOString().slice(0, 10),
              invoiceId,
            },
          });
          assert.equal(regProdRes.status, 201);
          const registrationId = regProdRes.json.data.registration.id;
          createdIds.registrations.push(registrationId);

          const verRes = await api(baseUrl, '/registrations/' + registrationId + '/verify', {
            method: 'POST',
            token: mfgToken,
            body: { decision: 'Verified' },
          });
          assert.equal(verRes.status, 200);
          const passRes = await api(baseUrl, '/registrations/' + registrationId + '/warranty-card', { token: custToken });
          assert.equal(passRes.status, 200);
          const qrToken = passRes.json.data.warrantyPass.qrVerificationToken;
          assert.ok(qrToken);

          // 5. Claim Submission + Review + Service Center Assignment + Inspection + Notification + Audit
          const claimRes = await api(baseUrl, '/claims', {
            method: 'POST',
            token: custToken,
            body: {
              registeredProductId: registrationId,
              issueCategory: 'Display / Screen',
              description: 'Display flickering in cold boot persisted in MongoDB ' + tag,
              issueDate: new Date().toISOString().slice(0, 10),
            },
          });
          assert.equal(claimRes.status, 201);
          const claimId = claimRes.json.data.claim.id;
          createdIds.claims.push(claimId);

          const approveRes = await api(baseUrl, '/claims/' + claimId + '/review', {
            method: 'POST',
            token: mfgToken,
            body: { decision: 'Approved', notes: 'Covered under warranty' },
          });
          assert.equal(approveRes.status, 200);

          const assignRes = await api(baseUrl, '/claims/' + claimId + '/assign-service-center', {
            method: 'POST',
            token: mfgToken,
            body: { serviceCenterId: scBiz.id },
          });
          assert.equal(assignRes.status, 201);
          const srId = assignRes.json.data.serviceRequest.id;
          createdIds.serviceRequests.push(srId);

          const acceptRes = await api(baseUrl, '/service-requests/' + srId + '/accept', { method: 'POST', token: scToken });
          assert.equal(acceptRes.status, 200);

          await api(baseUrl, '/notifications/preferences', {
            method: 'PATCH',
            token: custToken,
            body: { inAppEnabled: true, emailEnabled: false },
          });

          // 6. SIMULATE BACKEND RESTART: close server & disconnect Mongoose, reconnect fresh, re-open server!
          await new Promise((r) => server.close(r));
          await disconnectDatabase();

          const db2 = await connectDatabase();
          assert.equal(db2.connected, true);
          server = http.createServer(app);
          await new Promise((r) => server.listen(0, '127.0.0.1', r));
          baseUrl = 'http://127.0.0.1:' + server.address().port + '/api/v1';

          // Verify ALL entities & invoice binary blob survive server restart cleanly
          const reLogin = await api(baseUrl, '/auth/login', {
            method: 'POST',
            body: { email: custEmail, password: 'ClaimBack@2026' },
          });
          assert.equal(reLogin.status, 200);
          const newCustToken = reLogin.json.data.accessToken;

          const persistedClaim = await api(baseUrl, '/claims/' + claimId, { token: newCustToken });
          assert.equal(persistedClaim.status, 200);
          assert.equal(persistedClaim.json.data.claim.status, 'Service Assigned');

          const persistedRels = await repos.relationshipRepository.findByBusinessId(mfgBiz.id);
          const relTypesAfterRestart = persistedRels.map((r) => r.relationshipType).sort();
          assert.deepEqual(relTypesAfterRestart, [
            RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER,
            RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER,
          ]);

          const persistedBlob = await api(baseUrl, '/files/' + invoiceId, { token: newCustToken });
          assert.equal(persistedBlob.status, 200);
          assert.equal(Buffer.compare(persistedBlob.buffer, pdfBytes), 0);

          const persistedPrefs = await api(baseUrl, '/notifications/preferences', { token: newCustToken });
          assert.equal(persistedPrefs.status, 200);
          assert.equal(persistedPrefs.json.data.preferences.emailEnabled, false);

          const qrVerify = await api(baseUrl, '/public/warranty/' + qrToken);
          assert.equal(qrVerify.status, 200);
          assert.equal(qrVerify.json.data.verification.verificationResult, 'Valid');

          const adminAudit = await api(baseUrl, '/audit-logs?limit=20', { token: adminToken });
          assert.equal(adminAudit.status, 200);
          assert.ok(adminAudit.json.data.auditLogs.length > 0);

          // Verify CastError/ObjectId guards & repo parity directly on live Atlas connection
          const parityRepos = require('./src/repositories');
          const actorObjId = createdIds.users[0];
          const backdated = new Date('2025-01-15T10:00:00.000Z');
          const backdatedAudit = await parityRepos.auditLogRepository.append({
            actorId: actorObjId,
            actorRole: 'customer',
            action: 'PARITY_BACKDATE_CHECK',
            entityType: 'AuditLog',
            entityId: 'test',
            description: 'Verify createdAt is preserved on Mongo append',
            createdAt: backdated,
          });
          assert.equal(new Date(backdatedAudit.createdAt).toISOString(), backdated.toISOString());

          await assert.rejects(
            () =>
              parityRepos.serviceRequestRepository.updatePairedClaimState({
                serviceRequestId: 'not-an-object-id',
                serviceRequestUpdates: {},
                claimId: 'not-an-object-id',
                claimUpdates: {},
              }),
            (err) => err && err.statusCode === 422
          );

          await assert.rejects(
            () =>
              parityRepos.claimActivityRepository.create({
                claimId: 'not-an-object-id',
                actorId: actorObjId,
                actorRole: 'customer',
                activityType: 'TEST',
                description: 'Should fail cleanly with 422 ValidationError',
              }),
            (err) => err && err.statusCode === 422
          );

          const updatedJob = await parityRepos.scheduledJobRepository.updateById('warranty_expiry_reminder', {
            lastResult: 'idle',
          });
          assert.ok(updatedJob && updatedJob.jobKey === 'warranty_expiry_reminder');
        } finally {
          // Non-destructive cleanup: delete only records created during this test tag
          try {
            const UserModel = require('./src/models/User.model');
            const BusinessModel = require('./src/models/Business.model');
            const BusinessMembershipModel = require('./src/models/BusinessMembership.model');
            const BusinessRelationshipModel = require('./src/models/BusinessRelationship.model');
            const SessionTokenModel = require('./src/models/SessionToken.model');
            const ProductModel = require('./src/models/Product.model');
            const WarrantyPolicyModel = require('./src/models/WarrantyPolicy.model');
            const RegisteredProductModel = require('./src/models/RegisteredProduct.model');
            const InvoiceModel = require('./src/models/Invoice.model');
            const FileBlobModel = require('./src/models/FileBlob.model');
            const ClaimModel = require('./src/models/Claim.model');
            const ClaimActivityModel = require('./src/models/ClaimActivity.model');
            const ServiceRequestModel = require('./src/models/ServiceRequest.model');
            const NotificationModel = require('./src/models/Notification.model');
            const AuditLogModel = require('./src/models/AuditLog.model');

            const invDocs = createdIds.invoices.length
              ? await InvoiceModel.find({ _id: { $in: createdIds.invoices } }).lean()
              : [];
            const keys = invDocs.map((i) => i.fileStorageKey).filter(Boolean);
            if (keys.length) await FileBlobModel.deleteMany({ storageKey: { $in: keys } });
            if (createdIds.serviceRequests.length) await ServiceRequestModel.deleteMany({ _id: { $in: createdIds.serviceRequests } });
            if (createdIds.claims.length) {
              await ClaimActivityModel.deleteMany({ claimId: { $in: createdIds.claims } });
              await ClaimModel.deleteMany({ _id: { $in: createdIds.claims } });
            }
            if (createdIds.registrations.length) await RegisteredProductModel.deleteMany({ _id: { $in: createdIds.registrations } });
            if (createdIds.invoices.length) await InvoiceModel.deleteMany({ _id: { $in: createdIds.invoices } });
            if (createdIds.policies.length) await WarrantyPolicyModel.deleteMany({ _id: { $in: createdIds.policies } });
            if (createdIds.products.length) await ProductModel.deleteMany({ _id: { $in: createdIds.products } });
            if (createdIds.businesses.length) {
              await BusinessRelationshipModel.deleteMany({ $or: [{ sourceBusinessId: { $in: createdIds.businesses } }, { targetBusinessId: { $in: createdIds.businesses } }] });
              await BusinessMembershipModel.deleteMany({ businessId: { $in: createdIds.businesses } });
              await BusinessModel.deleteMany({ _id: { $in: createdIds.businesses } });
            }
            if (createdIds.users.length) {
              await SessionTokenModel.deleteMany({ userId: { $in: createdIds.users } });
              await NotificationModel.deleteMany({ userId: { $in: createdIds.users } });
              await AuditLogModel.deleteMany({ actorId: { $in: createdIds.users } });
              await UserModel.deleteMany({ _id: { $in: createdIds.users } });
            }
          } catch (cleanupErr) {
            console.error('Cleanup warning:', cleanupErr);
          }
          await new Promise((r) => server.close(r));
          await disconnectDatabase();
        }
      })();
    `;

    const result = spawnSync(process.execPath, ['-e', childScript], {
      cwd: BACKEND_ROOT,
      env: { ...process.env },
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(
      result.status,
      0,
      `Live MongoDB integration child process failed (exit ${result.status}):\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`
    );
  });
});
