/**
 * ClaimBack Presentation Demo Data Seeder (MongoDB Atlas)
 *
 * Idempotent script that populates realistic presentation data across all 5 roles
 * using ClaimBack's existing repositories, validators, and domain services.
 *
 * Usage (from backend/):
 *   node scripts/seed-demo-data.js
 */

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const { connectDatabase, disconnectDatabase } = require('../src/config/database');
const {
  ROLES,
  BUSINESS_TYPES,
  BUSINESS_STATUSES,
  ACCOUNT_STATUSES,
  MEMBERSHIP_ROLES,
  MEMBERSHIP_STATUSES,
  RELATIONSHIP_TYPES,
  PRODUCT_STATUSES,
  SERIAL_UNIQUENESS_SCOPES,
  WARRANTY_POLICY_STATUSES,
  WARRANTY_START_RULES,
  CLAIM_STATUSES,
  SERVICE_REPAIR_STATUSES,
} = require('../src/config/constants');
const {
  userRepository,
  businessRepository,
  membershipRepository,
  relationshipRepository,
  productRepository,
  warrantyPolicyRepository,
  registrationRepository,
  claimRepository,
  serviceRequestRepository,
} = require('../src/repositories');

const businessService = require('../src/modules/businesses/business.service');
const productService = require('../src/modules/products/product.service');
const warrantyService = require('../src/modules/warranties/warranty.service');
const fileService = require('../src/modules/files/file.service');
const registrationService = require('../src/modules/registrations/registration.service');
const claimService = require('../src/modules/claims/claim.service');
const serviceRequestService = require('../src/modules/serviceRequests/serviceRequest.service');
const auditLogService = require('../src/modules/auditLogs/auditLog.service');

const DEMO_PASSWORD = env.DEMO_USER_PASSWORD || 'ClaimBack@2026';

function assertMongoMode() {
  if (env.DATA_STORE !== 'mongodb' || !env.MONGODB_ENABLED) {
    throw new Error(
      `Demo seeder requires live MongoDB mode (DATA_STORE=mongodb, MONGODB_ENABLED=true). Current: DATA_STORE=${env.DATA_STORE}, MONGODB_ENABLED=${env.MONGODB_ENABLED}`
    );
  }
}

function makePdfBuffer(label) {
  return Buffer.from(
    `%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n% ClaimBack Presentation Demo Document: ${label}\n`,
    'utf8'
  );
}

function makePngBuffer(label) {
  // Valid PNG signature + minimal IHDR/text marker bytes matching magic byte checks
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from(`\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01\x08\x02\0\0\0%DemoEvidence:${label}`, 'utf8'),
  ]);
}

function makeMockFile(fileName, mimeType, buffer) {
  return {
    originalname: fileName,
    mimetype: mimeType,
    size: buffer.length,
    buffer,
  };
}

function daysAgoIso(days) {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function ensureUser({ fullName, email, phone, role, passwordHash }) {
  const existing = await userRepository.findByEmail(email);
  if (existing) {
    return { user: existing, created: false };
  }
  const user = await userRepository.create({
    fullName,
    email,
    passwordHash,
    phone,
    role,
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
    emailVerified: true,
    notificationPreferences: { inAppEnabled: true, emailEnabled: true },
  });
  await auditLogService.recordAudit({
    actor: user,
    action: 'DEMO_ACCOUNT_SEEDED',
    entityType: 'User',
    entityId: user.id,
    description: `Seeded demo ${role} account (${email})`,
    metadata: { isDemo: true, role },
  });
  return { user, created: true };
}

async function ensureBusinessWithAdmin({ adminActor, ownerUser, name, businessType, email, phone, address, country, registrationDetails, permissions }) {
  let biz = await businessRepository.findByEmail(email);
  let created = false;
  if (!biz) {
    biz = await businessService.createBusiness(adminActor, {
      name,
      businessType,
      email,
      phone,
      address,
      country,
      registrationDetails,
      status: BUSINESS_STATUSES.ACTIVE,
    });
    created = true;
  }

  const existingMembership = await membershipRepository.findByUserAndBusiness(ownerUser.id, biz.id);
  if (!existingMembership) {
    await membershipRepository.create({
      userId: ownerUser.id,
      businessId: biz.id,
      role: MEMBERSHIP_ROLES.ADMIN,
      permissions,
      membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
      invitedBy: adminActor.id,
      joinedAt: new Date(),
    });
  }

  return { business: biz, created };
}

async function ensureRelationship(sourceBusiness, targetBusiness, relationshipType, actor) {
  const existing = await relationshipRepository.findExisting(
    sourceBusiness.id,
    targetBusiness.id,
    relationshipType
  );
  if (existing) {
    return { relationship: existing, created: false };
  }
  const rel = await businessService.createBusinessRelationship(
    sourceBusiness,
    { targetBusinessId: targetBusiness.id, relationshipType },
    actor
  );
  return { relationship: rel, created: true };
}

async function ensureProduct(manufacturerId, mfgUser, spec) {
  const existing = await productRepository.findByManufacturerAndModel(manufacturerId, spec.modelNumber);
  if (existing) {
    return { product: existing, created: false };
  }
  const product = await productService.createProduct(manufacturerId, spec, mfgUser);
  return { product, created: true };
}

async function ensurePolicy(manufacturerId, mfgUser, policySpec) {
  const existing = await warrantyPolicyRepository.findByManufacturerAndCode(
    manufacturerId,
    policySpec.policyCode
  );
  if (existing) {
    return { policy: existing, created: false };
  }
  const policy = await warrantyService.createPolicy(manufacturerId, policySpec, mfgUser);
  return { policy, created: true };
}

async function ensureRegistration({ customer, mfgUser, mfgTenant, product, retailer, policy, serialNumber, purchaseDate, verifyDecision }) {
  const existingMatches = await registrationRepository.findDuplicates({
    serialNumber,
    productId: product.id,
    manufacturerId: product.manufacturerId,
    scope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
  });
  if (existingMatches.length > 0) {
    return { registration: existingMatches[0], created: false };
  }

  const invoiceFile = makeMockFile(
    `${serialNumber.toLowerCase()}_invoice.pdf`,
    'application/pdf',
    makePdfBuffer(`${product.modelNumber} / ${serialNumber}`)
  );
  const uploadedInvoice = await fileService.uploadInvoice(customer, null, invoiceFile);

  let registration = await registrationService.registerProduct(customer, null, {
    productId: product.id,
    serialNumber,
    purchaseDate,
    retailerId: retailer.id,
    warrantyPolicyId: policy.id,
    invoiceId: uploadedInvoice.id,
  });

  if (verifyDecision) {
    registration = await registrationService.verifyRegistration(mfgUser, mfgTenant, registration.id, {
      decision: verifyDecision,
      rejectionReason: '',
    });
  }

  return { registration, created: true };
}

async function runSeed() {
  assertMongoMode();
  await connectDatabase();

  const summary = {
    usersCreated: 0,
    businessesCreated: 0,
    relationshipsCreated: 0,
    productsCreated: 0,
    policiesCreated: 0,
    registrationsCreated: 0,
    claimsCreated: 0,
    serviceRequestsCreated: 0,
  };

  try {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

    // 1. Super Admin (create only if no Super Admin exists, or reuse existing demo super admin)
    const existingSuperAdmins = await userRepository.list({ role: ROLES.SUPER_ADMIN, limit: 1 });
    let superAdminUser;
    if (existingSuperAdmins.items.length > 0) {
      superAdminUser = existingSuperAdmins.items[0];
    } else {
      const saRes = await ensureUser({
        fullName: 'Marcus Sterling',
        email: 'admin@claimback.demo',
        phone: '4155550100',
        role: ROLES.SUPER_ADMIN,
        passwordHash,
      });
      superAdminUser = saRes.user;
      if (saRes.created) summary.usersCreated += 1;
    }

    // 2. Demo Accounts (1 Manufacturer, 1 Retailer, 1 Service Center, 3 Customers)
    const mfgRes = await ensureUser({
      fullName: 'Elena Vance',
      email: 'manufacturer@novatech.demo',
      phone: '4155550101',
      role: ROLES.MANUFACTURER,
      passwordHash,
    });
    if (mfgRes.created) summary.usersCreated += 1;
    const mfgUser = mfgRes.user;

    const retRes = await ensureUser({
      fullName: 'Daniel Brooks',
      email: 'retailer@circuitlane.demo',
      phone: '4155550102',
      role: ROLES.RETAILER,
      passwordHash,
    });
    if (retRes.created) summary.usersCreated += 1;
    const retailerUser = retRes.user;

    const scRes = await ensureUser({
      fullName: 'Priya Nair',
      email: 'service@apexrepair.demo',
      phone: '4155550103',
      role: ROLES.SERVICE_CENTER,
      passwordHash,
    });
    if (scRes.created) summary.usersCreated += 1;
    const scUser = scRes.user;

    const cust1Res = await ensureUser({
      fullName: 'Aarav Sharma',
      email: 'customer@claimback.demo',
      phone: '9876543210',
      role: ROLES.CUSTOMER,
      passwordHash,
    });
    if (cust1Res.created) summary.usersCreated += 1;
    const customer1 = cust1Res.user;

    const cust2Res = await ensureUser({
      fullName: 'Arjun Mehta',
      email: 'arjun.mehta@claimback.demo',
      phone: '9820112233',
      role: ROLES.CUSTOMER,
      passwordHash,
    });
    if (cust2Res.created) summary.usersCreated += 1;
    const customer2 = cust2Res.user;

    const cust3Res = await ensureUser({
      fullName: 'Sneha Kapoor',
      email: 'sneha.kapoor@claimback.demo',
      phone: '9910445566',
      role: ROLES.CUSTOMER,
      passwordHash,
    });
    if (cust3Res.created) summary.usersCreated += 1;
    const customer3 = cust3Res.user;

    // 3. Businesses & Memberships
    const mfgBizRes = await ensureBusinessWithAdmin({
      adminActor: superAdminUser,
      ownerUser: mfgUser,
      name: 'ClaimBack Consumer Electronics',
      businessType: BUSINESS_TYPES.MANUFACTURER,
      email: 'ops@novatech.demo',
      phone: '4155550201',
      address: { street: '450 Innovation Way', city: 'San Jose', state: 'CA', postalCode: '95110' },
      country: 'United States',
      registrationDetails: 'OEM Hardware Manufacturer — Consumer Electronics Division (Demo)',
      permissions: ['manage_business', 'manage_members', 'manage_relationships', 'review_claims'],
    });
    if (mfgBizRes.created) summary.businessesCreated += 1;
    const mfgBiz = mfgBizRes.business;

    const retBizRes = await ensureBusinessWithAdmin({
      adminActor: superAdminUser,
      ownerUser: retailerUser,
      name: 'CircuitLane Electronics Retail',
      businessType: BUSINESS_TYPES.RETAILER,
      email: 'store@circuitlane.demo',
      phone: '4155550202',
      address: { street: '128 Market Street', city: 'San Francisco', state: 'CA', postalCode: '94105' },
      country: 'United States',
      registrationDetails: 'Authorized Omnichannel Electronics Retailer (Demo)',
      permissions: ['manage_business', 'manage_members', 'verify_purchases'],
    });
    if (retBizRes.created) summary.businessesCreated += 1;
    const retailerBiz = retBizRes.business;

    const scBizRes = await ensureBusinessWithAdmin({
      adminActor: superAdminUser,
      ownerUser: scUser,
      name: 'ApexRepair Authorized Service Center',
      businessType: BUSINESS_TYPES.SERVICE_CENTER,
      email: 'bench@apexrepair.demo',
      phone: '4155550203',
      address: { street: '890 Harbor Blvd', city: 'Seattle', state: 'WA', postalCode: '98101' },
      country: 'United States',
      registrationDetails: 'Certified Level-3 Hardware Repair & Diagnostics Hub (Demo)',
      permissions: ['manage_business', 'manage_members', 'manage_repairs'],
    });
    if (scBizRes.created) summary.businessesCreated += 1;
    const scBiz = scBizRes.business;

    const mfgTenant = { businessId: mfgBiz.id, business: mfgBiz };
    const scTenant = { businessId: scBiz.id, business: scBiz };

    // 4. Active Business Relationships
    const r1 = await ensureRelationship(mfgBiz, retailerBiz, RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER, mfgUser);
    if (r1.created) summary.relationshipsCreated += 1;
    const r2 = await ensureRelationship(mfgBiz, scBiz, RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER, mfgUser);
    if (r2.created) summary.relationshipsCreated += 1;

    // 5. 8 Manufacturer Products
    const productSpecs = [
      {
        name: 'ClaimBack SmartBook Pro 14',
        brand: 'ClaimBack',
        category: 'Laptop',
        modelNumber: 'CB-SB-PRO14',
        description: '14-inch CNC aluminum performance laptop with 120Hz OLED display, 32GB RAM, and dual-fan vapor chamber cooling.',
        image: 'laptop',
        specifications: {
          Processor: '12-Core 4.8GHz',
          Memory: '32GB LPDDR5X',
          Storage: '1TB PCIe 4.0 SSD',
          Display: '14.2" 2.8K OLED 120Hz',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-LAP1401',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack SmartBook Air 15',
        brand: 'ClaimBack',
        category: 'Laptop',
        modelNumber: 'CB-SB-AIR15',
        description: 'Ultra-thin 15.3-inch productivity laptop engineered for 18-hour battery endurance and quiet fanless thermal efficiency.',
        image: 'laptop',
        specifications: {
          Processor: '10-Core 4.2GHz',
          Memory: '16GB Unified LPDDR5',
          Storage: '512GB NVMe SSD',
          Battery: '72Wh Fast Charge USB-C',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-LAP1502',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack SoundPods X2',
        brand: 'ClaimBack',
        category: 'Audio',
        modelNumber: 'CB-SP-X2',
        description: 'Adaptive hybrid ANC wireless earbuds with 11mm titanium drivers, multipoint Bluetooth 5.4, and wireless charging case.',
        image: 'audio',
        specifications: {
          Drivers: '11mm Titanium Dynamic',
          NoiseCancellation: '48dB Adaptive ANC',
          BatteryLife: '36 hours total',
          WaterResistance: 'IP54',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-AUD0201',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack SoundBar 500',
        brand: 'ClaimBack',
        category: 'Audio',
        modelNumber: 'CB-SB-500',
        description: '5.1.2-channel Dolby Atmos home theater soundbar with dedicated wireless subwoofer and eARC passthrough.',
        image: 'audio',
        specifications: {
          Channels: '5.1.2 Dolby Atmos',
          OutputPower: '480W RMS',
          Connectivity: 'HDMI eARC / Optical / Wi-Fi',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-SND5001',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack Vision 55',
        brand: 'ClaimBack',
        category: 'Television',
        modelNumber: 'CB-VIS-55',
        description: '55-inch 4K Mini-LED QLED smart television with 144Hz VRR gaming mode and local full-array dimming.',
        image: 'laptop',
        specifications: {
          Panel: '55" 4K QLED Mini-LED',
          RefreshRate: '144Hz VRR',
          HDR: 'Dolby Vision IQ / HDR10+',
          Ports: '4x HDMI 2.1',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-TV5502',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack Vision 43',
        brand: 'ClaimBack',
        category: 'Television',
        modelNumber: 'CB-VIS-43',
        description: '43-inch 4K HDR smart LED television tailored for living rooms and studio monitoring with low-glare coating.',
        image: 'laptop',
        specifications: {
          Panel: '43" 4K UHD IPS',
          RefreshRate: '60Hz',
          Audio: '24W Dual Stereo',
          Ports: '3x HDMI 2.0 / USB',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-TV4303',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack PowerMax 20000',
        brand: 'ClaimBack',
        category: 'Accessories',
        modelNumber: 'CB-PM-20K',
        description: '20000mAh 100W GaN bi-directional USB-C PD portable power bank with digital wattage telemetry screen.',
        image: 'audio',
        specifications: {
          Capacity: '20000mAh (74Wh)',
          MaxOutput: '100W USB-C PD 3.0',
          Ports: '2x USB-C + 1x USB-A',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-ACC2003',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
      {
        name: 'ClaimBack SmartWatch Active',
        brand: 'ClaimBack',
        category: 'Wearables',
        modelNumber: 'CB-SW-ACT08',
        description: 'AMOLED GPS fitness smartwatch featuring multi-band GNSS, continuous SpO2/HR tracking, and 5ATM swim resistance.',
        image: 'phone',
        specifications: {
          Display: '1.43" AMOLED Always-On',
          Sensors: 'Optical HR, SpO2, Dual-Band GPS',
          WaterRating: '5ATM',
          BatteryLife: '14 Days Typical',
        },
        serialNumberRules: {
          required: true,
          uniquenessScope: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
          pattern: '^[A-Z0-9-]{8,24}$',
          exampleFormat: 'CB-SN-2026-WCH0801',
        },
        status: PRODUCT_STATUSES.ACTIVE,
        isVisible: true,
      },
    ];

    const productsByModel = {};
    for (const spec of productSpecs) {
      const pRes = await ensureProduct(mfgBiz.id, mfgUser, spec);
      if (pRes.created) summary.productsCreated += 1;
      productsByModel[spec.modelNumber] = pRes.product;
    }

    // 6. 5 Active Warranty Policies
    const policySpecs = [
      {
        name: 'Laptop Standard Warranty',
        policyCode: 'CB-LAP-STD24',
        productIds: [productsByModel['CB-SB-PRO14'].id, productsByModel['CB-SB-AIR15'].id],
        category: 'Laptop',
        durationMonths: 24,
        startRule: WARRANTY_START_RULES.PURCHASE_DATE,
        coverage: [
          { component: 'Motherboard, CPU & Thermal Assembly', durationMonths: 24, notes: 'Full parts and depot labor coverage' },
          { component: 'OLED / IPS Display Panel', durationMonths: 24, notes: 'Zero bright-pixel and backlight uniformity warranty' },
          { component: 'Battery Pack & USB-C Charger', durationMonths: 12, notes: 'Cells dropping below 80% design health' },
        ],
        exclusions: [
          'Liquid spill or moisture corrosion',
          'Cracked screen or physical impact fracture',
          'Unauthorized BIOS modification or third-party repair',
        ],
        terms: 'Covers manufacturing defects in materials and workmanship for 24 months from verified retail purchase date.',
        effectiveFrom: '2025-01-01',
        effectiveUntil: null,
        status: WARRANTY_POLICY_STATUSES.ACTIVE,
      },
      {
        name: 'Laptop Extended Warranty',
        policyCode: 'CB-LAP-EXT36',
        productIds: [productsByModel['CB-SB-PRO14'].id, productsByModel['CB-SB-AIR15'].id],
        category: '',
        durationMonths: 36,
        startRule: WARRANTY_START_RULES.PURCHASE_DATE,
        coverage: [
          { component: 'Core Logic Board & Thermal System', durationMonths: 36, notes: 'Priority bench turnaround SLA' },
          { component: 'Display & Hinge Assembly', durationMonths: 36, notes: 'Parts & labor included' },
          { component: 'Battery & Power Delivery Module', durationMonths: 24, notes: 'One complimentary battery replacement' },
        ],
        exclusions: [
          'Intentional damage, fire, or liquid immersion',
          'Cosmetic scratches or normal keycap wear',
          'Loss or theft of device',
        ],
        terms: 'Extended 36-month enterprise protection plan with priority authorized service center dispatch.',
        effectiveFrom: '2025-01-01',
        effectiveUntil: null,
        status: WARRANTY_POLICY_STATUSES.ACTIVE,
      },
      {
        name: 'Audio Device Warranty',
        policyCode: 'CB-AUD-STD12',
        productIds: [productsByModel['CB-SP-X2'].id, productsByModel['CB-SB-500'].id],
        category: 'Audio',
        durationMonths: 12,
        startRule: WARRANTY_START_RULES.PURCHASE_DATE,
        coverage: [
          { component: 'Acoustic Drivers & ANC Electronics', durationMonths: 12, notes: 'Replacement or bench repair' },
          { component: 'Charging Case & Subwoofer Module', durationMonths: 12, notes: 'Electrical charging faults covered' },
        ],
        exclusions: [
          'Moisture ingress beyond rated IP54 protection',
          'Lost single earbud or physical crush damage',
          'Consumable silicone ear tips',
        ],
        terms: '12-month limited hardware coverage on ClaimBack personal and home theater audio equipment.',
        effectiveFrom: '2025-01-01',
        effectiveUntil: null,
        status: WARRANTY_POLICY_STATUSES.ACTIVE,
      },
      {
        name: 'Television Warranty',
        policyCode: 'CB-TV-STD24',
        productIds: [productsByModel['CB-VIS-55'].id, productsByModel['CB-VIS-43'].id],
        category: 'Television',
        durationMonths: 24,
        startRule: WARRANTY_START_RULES.PURCHASE_DATE,
        coverage: [
          { component: 'Display Panel & Mini-LED Backlight', durationMonths: 24, notes: 'On-site inspection supported' },
          { component: 'Main T-Con & HDMI Interface Board', durationMonths: 24, notes: 'Original OEM board replacement' },
        ],
        exclusions: [
          'Static image burn-in from commercial signage',
          'External impact crack on panel glass',
          'Power surge without surge protection',
        ],
        terms: '24-month comprehensive residential television warranty covering panel, backlight zones, and mainboard.',
        effectiveFrom: '2025-01-01',
        effectiveUntil: null,
        status: WARRANTY_POLICY_STATUSES.ACTIVE,
      },
      {
        name: 'Accessories Warranty',
        policyCode: 'CB-ACC-STD12',
        productIds: [productsByModel['CB-PM-20K'].id, productsByModel['CB-SW-ACT08'].id],
        category: 'Accessories',
        durationMonths: 12,
        startRule: WARRANTY_START_RULES.PURCHASE_DATE,
        coverage: [
          { component: 'GaN Power Controller & Cell Pack', durationMonths: 12, notes: 'Thermal protection & output regulation' },
          { component: 'SmartWatch Optical Sensor & Display', durationMonths: 12, notes: 'For registered Wearables covered under Accessories tier' },
        ],
        exclusions: [
          'Physical crack, drop impact, or housing dent',
          'Liquid immersion exceeding device water rating',
          'Use with non-certified high-voltage adapters',
        ],
        terms: '12-month limited replacement warranty for ClaimBack portable power accessories and active wearables.',
        effectiveFrom: '2025-01-01',
        effectiveUntil: null,
        status: WARRANTY_POLICY_STATUSES.ACTIVE,
      },
    ];

    const policiesByCode = {};
    for (const pSpec of policySpecs) {
      const polRes = await ensurePolicy(mfgBiz.id, mfgUser, pSpec);
      if (polRes.created) summary.policiesCreated += 1;
      policiesByCode[pSpec.policyCode] = polRes.policy;
    }

    // 7. 8 Customer Product Registrations across all 3 Customers (all 8 models represented!)
    // SoundPods X2 uses purchaseDate = 358 days ago so its 12M warranty expires in ~7 days (Active + expiring soon!)
    const registrationSpecs = [
      {
        key: 'smartbookPro14',
        customer: customer1,
        product: productsByModel['CB-SB-PRO14'],
        policy: policiesByCode['CB-LAP-STD24'],
        serialNumber: 'CB-SN-2026-LAP1401',
        purchaseDate: daysAgoIso(90),
        verifyDecision: 'Verified',
      },
      {
        key: 'soundPodsX2',
        customer: customer1,
        product: productsByModel['CB-SP-X2'],
        policy: policiesByCode['CB-AUD-STD12'],
        serialNumber: 'CB-SN-2026-AUD0201',
        purchaseDate: daysAgoIso(358),
        verifyDecision: 'Verified',
      },
      {
        key: 'soundBar500',
        customer: customer1,
        product: productsByModel['CB-SB-500'],
        policy: policiesByCode['CB-AUD-STD12'],
        serialNumber: 'CB-SN-2026-SND5001',
        purchaseDate: daysAgoIso(45),
        verifyDecision: 'Verified', // Kept open (no claim) for live demo claim submission!
      },
      {
        key: 'smartWatchActivePending',
        customer: customer1,
        product: productsByModel['CB-SW-ACT08'],
        policy: policiesByCode['CB-ACC-STD12'],
        serialNumber: 'CB-SN-2026-WCH0801',
        purchaseDate: daysAgoIso(7),
        verifyDecision: null, // Remains Pending Verification for Registrations Review demo!
      },
      {
        key: 'smartBookAir15',
        customer: customer2,
        product: productsByModel['CB-SB-AIR15'],
        policy: policiesByCode['CB-LAP-EXT36'],
        serialNumber: 'CB-SN-2026-LAP1502',
        purchaseDate: daysAgoIso(120),
        verifyDecision: 'Verified',
      },
      {
        key: 'vision55',
        customer: customer2,
        product: productsByModel['CB-VIS-55'],
        policy: policiesByCode['CB-TV-STD24'],
        serialNumber: 'CB-SN-2026-TV5502',
        purchaseDate: daysAgoIso(155),
        verifyDecision: 'Verified',
      },
      {
        key: 'powerMax20K',
        customer: customer3,
        product: productsByModel['CB-PM-20K'],
        policy: policiesByCode['CB-ACC-STD12'],
        serialNumber: 'CB-SN-2026-ACC2003',
        purchaseDate: daysAgoIso(75),
        verifyDecision: 'Verified',
      },
      {
        key: 'vision43',
        customer: customer3,
        product: productsByModel['CB-VIS-43'],
        policy: policiesByCode['CB-TV-STD24'],
        serialNumber: 'CB-SN-2026-TV4303',
        purchaseDate: daysAgoIso(180),
        verifyDecision: 'Verified',
      },
      {
        key: 'smartWatchActiveClaimed',
        customer: customer3,
        product: productsByModel['CB-SW-ACT08'],
        policy: policiesByCode['CB-ACC-STD12'],
        serialNumber: 'CB-SN-2026-WCH0802',
        purchaseDate: daysAgoIso(60),
        verifyDecision: 'Verified',
      },
    ];

    const regs = {};
    for (const rSpec of registrationSpecs) {
      const regRes = await ensureRegistration({
        customer: rSpec.customer,
        mfgUser,
        mfgTenant,
        product: rSpec.product,
        retailer: retailerBiz,
        policy: rSpec.policy,
        serialNumber: rSpec.serialNumber,
        purchaseDate: rSpec.purchaseDate,
        verifyDecision: rSpec.verifyDecision,
      });
      if (regRes.created) summary.registrationsCreated += 1;
      regs[rSpec.key] = regRes.registration;
    }

    // Helper for idempotent claim setup per registration
    async function existingClaimForReg(regId) {
      const list = await claimRepository.list({ registeredProductId: regId, limit: 5 });
      return list.items[0] || null;
    }

    // 8. Seed 7 Realistic Claims across statuses + 3 Service Requests

    // Claim 1: Submitted — Laptop overheating (Customer 1)
    if (!(await existingClaimForReg(regs.smartbookPro14.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer1,
        null,
        makeMockFile('thermal-throttle-log.png', 'image/png', makePngBuffer('SmartBookPro14-Thermal'))
      );
      await claimService.submitClaim(customer1, null, {
        registeredProductId: regs.smartbookPro14.id,
        issueCategory: 'Hardware Malfunction',
        description: 'Laptop overheating during regular IDE compilation; exhaust fan runs at max RPM and CPU throttles at 96°C.',
        issueDate: daysAgoIso(3),
        preferredServiceMethod: 'Authorized Service Center',
        evidenceIds: [ev.id],
      });
      summary.claimsCreated += 1;
    }

    // Claim 2: Under Review — Television display issue (Customer 2)
    if (!(await existingClaimForReg(regs.vision55.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer2,
        null,
        makeMockFile('vision55-vertical-band.png', 'image/png', makePngBuffer('Vision55-PanelBand'))
      );
      const claim2 = await claimService.submitClaim(customer2, null, {
        registeredProductId: regs.vision55.id,
        issueCategory: 'Display / Screen',
        description: 'Vertical cyan pixel banding and intermittent backlight flicker appear along the right third of the 55-inch panel after 15 minutes of playback.',
        issueDate: daysAgoIso(5),
        preferredServiceMethod: 'On-Site Inspection',
        evidenceIds: [ev.id],
      });
      await claimService.updateClaimStatus(mfgUser, mfgTenant, claim2.id, {
        status: CLAIM_STATUSES.UNDER_REVIEW,
        note: 'Assigned to display engineering desk for T-Con and panel log assessment.',
      });
      summary.claimsCreated += 1;
    }

    // Claim 3: More Information Required — Missing purchase/battery proof (Customer 2)
    if (!(await existingClaimForReg(regs.smartBookAir15.id))) {
      const claim3 = await claimService.submitClaim(customer2, null, {
        registeredProductId: regs.smartBookAir15.id,
        issueCategory: 'Battery / Power',
        description: 'Battery capacity drops sharply from 60% to 5% and USB-C PD adapter fails to negotiate 65W charging.',
        issueDate: daysAgoIso(6),
        preferredServiceMethod: 'Mail-In Repair',
        evidenceIds: [],
      });
      await claimService.requestInformation(mfgUser, mfgTenant, claim3.id, {
        message: 'Please upload a photo of the bottom chassis serial plate and battery health cycle report, plus clear adapter wattage stamp.',
        requiredItems: ['Chassis serial plate photo', 'Battery health screenshot', 'Original USB-C adapter label'],
      });
      summary.claimsCreated += 1;
    }

    // Claim 4: Approved / Repair In Progress — Audio device not working (Customer 1) -> Service Request #1 (In Progress)
    if (!(await existingClaimForReg(regs.soundPodsX2.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer1,
        null,
        makeMockFile('soundpods-firmware-diag.png', 'image/png', makePngBuffer('SoundPodsX2-ANC'))
      );
      const claim4 = await claimService.submitClaim(customer1, null, {
        registeredProductId: regs.soundPodsX2.id,
        issueCategory: 'Audio / Microphone',
        description: 'Right SoundPods X2 earbud produces loud crackling static whenever Hybrid ANC mode activates and drops voice call audio.',
        issueDate: daysAgoIso(9),
        preferredServiceMethod: 'Authorized Service Center',
        evidenceIds: [ev.id],
      });
      await claimService.reviewClaim(mfgUser, mfgTenant, claim4.id, {
        decision: 'Approved',
        note: 'Verified active warranty coverage (expiring soon); authorized for acoustic bench diagnostics.',
      });
      const sr1 = await serviceRequestService.assignServiceCenter(mfgUser, mfgTenant, claim4.id, {
        serviceCenterId: scBiz.id,
        note: 'Inspect right transducer and ANC feedback microphone array.',
      });
      await serviceRequestService.acceptAssignment(scUser, scTenant, sr1.id);
      const scEv1 = await fileService.uploadClaimEvidence(
        scUser,
        scTenant,
        makeMockFile('soundpods-bench-curve.png', 'image/png', makePngBuffer('SC-Bench-Curve'))
      );
      await serviceRequestService.submitInspection(scUser, scTenant, sr1.id, {
        inspectionDate: daysAgoIso(4),
        diagnosis: 'Degraded right 11mm acoustic transducer coil and failing ANC feedback mic',
        productCondition: 'Clean charging case and earbuds, zero moisture indicator trip',
        findings: 'Frequency sweep shows 14dB distortion spike at 1.2kHz on right channel under ANC load.',
        supportingEvidenceIds: [scEv1.id],
      });
      await serviceRequestService.updateRepairStatus(scUser, scTenant, sr1.id, {
        repairStatus: SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
        repairDetails: 'Replacing matched acoustic driver assembly and recalibrating ANC DSP firmware.',
        partsUsed: ['11mm Titanium Driver Assembly', 'ANC MEMS Microphone'],
        note: 'Component swap underway on audio bench #2.',
      });
      summary.claimsCreated += 1;
      summary.serviceRequestsCreated += 1;
    }

    // Claim 5: Rejected — Physical damage excluded by policy (Customer 3 -> auto Requires Manual Review -> Rejected)
    if (!(await existingClaimForReg(regs.powerMax20K.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer3,
        null,
        makeMockFile('powermax-housing-crack.png', 'image/png', makePngBuffer('PowerMax-Crack'))
      );
      const claim5 = await claimService.submitClaim(customer3, null, {
        registeredProductId: regs.powerMax20K.id,
        issueCategory: 'Hardware Malfunction',
        description: 'Visible casing crack and corner impact fracture after accidental concrete drop; USB-C PD output no longer charges.',
        issueDate: daysAgoIso(8),
        preferredServiceMethod: 'Mail-In Repair',
        evidenceIds: [ev.id],
      });
      await claimService.reviewClaim(mfgUser, mfgTenant, claim5.id, {
        decision: 'Rejected',
        rejectionReason: 'Physical crack and external impact fracture from an accidental drop are explicitly excluded under the Accessories Warranty policy.',
        note: 'Eligibility engine flagged physical impact exclusion; inspected attached photo.',
      });
      summary.claimsCreated += 1;
    }

    // Claim 6: Closed — Successfully repaired product (Customer 3) -> Service Request #2 (Completed)
    if (!(await existingClaimForReg(regs.vision43.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer3,
        null,
        makeMockFile('vision43-dimming-zones.png', 'image/png', makePngBuffer('Vision43-Backlight'))
      );
      const claim6 = await claimService.submitClaim(customer3, null, {
        registeredProductId: regs.vision43.id,
        issueCategory: 'Display / Screen',
        description: 'Lower backlight LED strip flickers and goes dim intermittently across HDMI-1 and HDMI-2 inputs.',
        issueDate: daysAgoIso(20),
        preferredServiceMethod: 'Authorized Service Center',
        evidenceIds: [ev.id],
      });
      await claimService.reviewClaim(mfgUser, mfgTenant, claim6.id, {
        decision: 'Approved',
        note: 'Approved for authorized backlight driver & LED strip replacement.',
      });
      const sr2 = await serviceRequestService.assignServiceCenter(mfgUser, mfgTenant, claim6.id, {
        serviceCenterId: scBiz.id,
        note: 'Replace lower LED array and verify uniform luminance.',
      });
      await serviceRequestService.acceptAssignment(scUser, scTenant, sr2.id);
      const scEv2 = await fileService.uploadClaimEvidence(
        scUser,
        scTenant,
        makeMockFile('vision43-qc-uniformity.png', 'image/png', makePngBuffer('SC-Vision43-QC'))
      );
      await serviceRequestService.submitInspection(scUser, scTenant, sr2.id, {
        inspectionDate: daysAgoIso(16),
        diagnosis: 'Open-circuit LED driver MOSFET on lower backlight channel',
        productCondition: 'Intact panel glass, original seal unbroken',
        findings: 'Bench power rail check confirmed intermittent drop to 0V on BL-CH2.',
        supportingEvidenceIds: [scEv2.id],
      });
      await serviceRequestService.updateRepairStatus(scUser, scTenant, sr2.id, {
        repairStatus: SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
        repairDetails: 'Installed OEM backlight driver board and verified 4-hour thermal soak test.',
        partsUsed: ['OEM LED Backlight Driver PCB v2.1'],
        note: 'Passed luminance uniformity QC.',
      });
      await serviceRequestService.submitFinalReport(scUser, scTenant, sr2.id, {
        resolutionType: 'Repaired',
        summary: 'Replaced defective backlight driver PCB, tested all HDMI inputs at 4K/60Hz for 4 hours with zero flicker.',
        partsUsed: ['OEM LED Backlight Driver PCB v2.1'],
        supportingEvidenceIds: [scEv2.id],
      });
      await claimService.updateClaimStatus(mfgUser, mfgTenant, claim6.id, {
        status: CLAIM_STATUSES.RESOLVED,
        note: 'Verified completed repair report from ApexRepair.',
      });
      await claimService.updateClaimStatus(mfgUser, mfgTenant, claim6.id, {
        status: CLAIM_STATUSES.CLOSED,
        note: 'Unit returned to customer; warranty claim closed cleanly.',
      });
      summary.claimsCreated += 1;
      summary.serviceRequestsCreated += 1;
    }

    // Claim 7: Service Assigned — Pending Service Center acceptance (Customer 3) -> Service Request #3 (Assigned)
    if (!(await existingClaimForReg(regs.smartWatchActiveClaimed.id))) {
      const ev = await fileService.uploadClaimEvidence(
        customer3,
        null,
        makeMockFile('smartwatch-sensor-dropout.png', 'image/png', makePngBuffer('SmartWatch-HR'))
      );
      const claim7 = await claimService.submitClaim(customer3, null, {
        registeredProductId: regs.smartWatchActiveClaimed.id,
        issueCategory: 'Hardware Malfunction',
        description: 'Optical heart-rate sensor LEDs remain dark and workout tracking freezes after 5 minutes of GPS lock.',
        issueDate: daysAgoIso(2),
        preferredServiceMethod: 'Authorized Service Center',
        evidenceIds: [ev.id],
      });
      await claimService.reviewClaim(mfgUser, mfgTenant, claim7.id, {
        decision: 'Approved',
        note: 'Approved for sensor array bench diagnostics.',
      });
      await serviceRequestService.assignServiceCenter(mfgUser, mfgTenant, claim7.id, {
        serviceCenterId: scBiz.id,
        note: 'Awaiting ApexRepair bench slot confirmation.',
      });
      summary.claimsCreated += 1;
      summary.serviceRequestsCreated += 1;
    }

    // 9. Print exact collection counts & verification results
    const db = mongoose.connection.db;
    const collectionNames = [
      'users',
      'businesses',
      'businessMemberships',
      'businessRelationships',
      'products',
      'warrantyPolicies',
      'registeredProducts',
      'invoices',
      'fileBlobs',
      'claims',
      'claimActivities',
      'serviceRequests',
      'notifications',
      'auditLogs',
    ];
    const dbCounts = {};
    for (const col of collectionNames) {
      dbCounts[col] = await db.collection(col).countDocuments();
    }

    const activeServiceRequests = await serviceRequestRepository.list({ limit: 50 });
    const allClaims = await claimRepository.list({ limit: 50 });

    console.log(
      JSON.stringify(
        {
          status: 'SEED_COMPLETE',
          database: db.databaseName,
          newlyCreatedThisRun: summary,
          totalCollectionCounts: dbCounts,
          demoClaimsCount: allClaims.items.length,
          demoServiceRequestsCount: activeServiceRequests.items.length,
        },
        null,
        2
      )
    );
  } finally {
    await disconnectDatabase();
  }
}

runSeed().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
