const crypto = require('crypto');
const QRCode = require('qrcode');
const env = require('../../config/env');
const {
  ROLES,
  ACCOUNT_STATUSES,
  BUSINESS_TYPES,
  BUSINESS_STATUSES,
  PRODUCT_STATUSES,
  WARRANTY_POLICY_STATUSES,
  REGISTRATION_STATUSES,
  WARRANTY_STATUSES,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
} = require('../../config/constants');
const {
  registrationRepository,
  productRepository,
  warrantyPolicyRepository,
  businessRepository,
  relationshipRepository,
  invoiceRepository,
  claimRepository,
  userRepository,
} = require('../../repositories');
const {
  isPolicyEffectiveOn,
  policyAppliesToProduct,
  listEligibleActivePoliciesForProduct,
} = require('../warranties/warranty.service');
const {
  computeWarrantyDates,
  isWarrantyExpired,
  maskSerialNumber,
  toUtcMidnight,
} = require('../../utils/warrantyDates');
const { sanitizeRegistration } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  ValidationError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} = require('../../utils/AppError');

async function enrichRegistration(reg) {
  const [product, manufacturer, retailer, invoice] = await Promise.all([
    productRepository.findById(reg.productId),
    businessRepository.findById(reg.manufacturerId),
    reg.retailerId ? businessRepository.findById(reg.retailerId) : null,
    reg.invoiceId ? invoiceRepository.findById(reg.invoiceId) : null,
  ]);
  return sanitizeRegistration(reg, { product, manufacturer, retailer, invoice });
}

function buildPolicySnapshot(policy) {
  return {
    policyId: policy.id,
    policyCode: policy.policyCode,
    name: policy.name,
    policyVersion: policy.policyVersion,
    durationMonths: policy.durationMonths,
    startRule: policy.startRule,
    coverage: Array.isArray(policy.coverage) ? policy.coverage : [],
    exclusions: Array.isArray(policy.exclusions) ? policy.exclusions : [],
    terms: policy.terms,
  };
}

async function resolvePolicyForRegistration(product, requestedPolicyId) {
  if (requestedPolicyId) {
    const policy = await warrantyPolicyRepository.findById(requestedPolicyId);
    if (!policy) {
      throw new ValidationError('Selected warranty policy not found', [
        { field: 'warrantyPolicyId', message: 'Selected warranty policy does not exist' },
      ], 422);
    }
    if (policy.status !== WARRANTY_POLICY_STATUSES.ACTIVE) {
      throw new ValidationError('Selected warranty policy is not active', [
        { field: 'warrantyPolicyId', message: 'Only active warranty policies can be used' },
      ], 422);
    }
    const mfg = await businessRepository.findById(policy.manufacturerId);
    if (!mfg || mfg.status !== BUSINESS_STATUSES.ACTIVE) {
      throw new ValidationError('Policy manufacturer workspace is not currently active', [
        { field: 'warrantyPolicyId', message: 'Warranty policy manufacturer is inactive' },
      ], 422);
    }
    if (!policyAppliesToProduct(policy, product)) {
      throw new ValidationError('Selected warranty policy does not apply to this product', [
        { field: 'warrantyPolicyId', message: 'Policy is not linked to the selected product or manufacturer' },
      ], 422);
    }
    if (!isPolicyEffectiveOn(policy)) {
      throw new ValidationError('Selected warranty policy is outside its effective date range', [
        { field: 'warrantyPolicyId', message: 'Warranty policy is not currently effective' },
      ], 422);
    }
    return policy;
  }

  const { policies: matching } = await listEligibleActivePoliciesForProduct(product);
  if (matching.length === 0) {
    throw new ValidationError('No active warranty policy is configured for this product', [
      { field: 'productId', message: 'Product has no active warranty policy available' },
    ], 422);
  }
  return matching[0];
}

function validateSerialAgainstProduct(product, serialNumber) {
  const rules = product.serialNumberRules || {};
  const trimmed = String(serialNumber || '').trim();

  if (rules.required !== false && !trimmed) {
    throw new ValidationError('Serial number is required for this product', [
      { field: 'serialNumber', message: 'Serial number is required' },
    ], 422);
  }

  if (rules.pattern && trimmed) {
    let regex;
    try {
      regex = new RegExp(rules.pattern);
    } catch {
      throw new ValidationError('Product serial number rule is misconfigured', [
        { field: 'serialNumber', message: 'Invalid serial pattern rule on product' },
      ], 422);
    }
    if (!regex.test(trimmed)) {
      const hint = rules.exampleFormat ? ` (example: ${rules.exampleFormat})` : '';
      throw new ValidationError(`Serial number format is invalid${hint}`, [
        { field: 'serialNumber', message: `Serial number does not match expected format${hint}` },
      ], 422);
    }
  }
}

async function validateRetailerRelation(manufacturerId, retailerId) {
  if (!retailerId) return null;
  const retailer = await businessRepository.findById(retailerId);
  if (!retailer || retailer.businessType !== BUSINESS_TYPES.RETAILER) {
    throw new ValidationError('Selected retailer is invalid', [
      { field: 'retailerId', message: 'Retailer business not found' },
    ], 422);
  }
  if (retailer.status !== BUSINESS_STATUSES.ACTIVE) {
    throw new ValidationError('Selected retailer is not active', [
      { field: 'retailerId', message: 'Retailer workspace is not active' },
    ], 422);
  }
  const rel = await relationshipRepository.findExisting(
    manufacturerId,
    retailerId,
    RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
  );
  if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
    throw new ValidationError('Retailer is not authorized by this manufacturer', [
      { field: 'retailerId', message: 'Retailer does not have an active authorization with this manufacturer' },
    ], 422);
  }
  return retailer;
}

async function registerProduct(actor, tenant, payload) {
  let targetCustomerId = actor.id;
  let resolvedRetailerId = payload.retailerId || null;

  if (actor.role === ROLES.CUSTOMER) {
    if (payload.customerId && payload.customerId !== actor.id) {
      throw new ForbiddenError('Customers cannot register products on behalf of another customer');
    }
    targetCustomerId = actor.id;
  } else if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active retailer workspace is required');
    }
    resolvedRetailerId = tenant.businessId;
    if (!payload.customerId) {
      throw new ValidationError('Customer ID is required when registering on behalf of a customer', [
        { field: 'customerId', message: 'Customer ID is required' },
      ], 422);
    }
    const cust = await userRepository.findById(payload.customerId);
    if (!cust || cust.role !== ROLES.CUSTOMER || cust.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
      throw new ValidationError('Customer account is not found or not active', [
        { field: 'customerId', message: 'Target user must be an active customer account' },
      ], 422);
    }
    targetCustomerId = cust.id;
  } else {
    throw new ForbiddenError('Only customers or authorized retailers can register products');
  }

  const product = await productRepository.findById(payload.productId);
  if (!product) {
    throw new NotFoundError('Selected product was not found');
  }
  if (product.status !== PRODUCT_STATUSES.ACTIVE || product.isVisible === false) {
    throw new ValidationError('Selected product is not available for new registration', [
      { field: 'productId', message: `Product status is ${product.status}` },
    ], 422);
  }
  const productMfg = await businessRepository.findById(product.manufacturerId);
  if (!productMfg || productMfg.status !== BUSINESS_STATUSES.ACTIVE) {
    throw new ValidationError('Manufacturer workspace is not currently active', [
      { field: 'productId', message: 'Manufacturer is not accepting registrations' },
    ], 422);
  }

  const purchaseUtc = toUtcMidnight(payload.purchaseDate);
  const todayUtc = toUtcMidnight(new Date());
  if (purchaseUtc.getTime() > todayUtc.getTime()) {
    throw new ValidationError('Purchase date cannot be in the future', [
      { field: 'purchaseDate', message: 'Purchase date cannot be in the future' },
    ], 422);
  }

  const trimmedSerial = payload.serialNumber.trim();
  validateSerialAgainstProduct(product, trimmedSerial);

  const scope = product.serialNumberRules?.uniquenessScope || 'manufacturer_product';
  const duplicates = await registrationRepository.findDuplicates({
    serialNumber: trimmedSerial,
    productId: product.id,
    manufacturerId: product.manufacturerId,
    scope,
  });

  if (duplicates.length > 0) {
    throw new ConflictError('This serial number is already registered', [
      { field: 'serialNumber', message: 'Duplicate serial number registration detected' },
    ]);
  }

  await validateRetailerRelation(product.manufacturerId, resolvedRetailerId);

  const policy = await resolvePolicyForRegistration(product, payload.warrantyPolicyId);
  const policySnapshot = buildPolicySnapshot(policy);
  const { warrantyStartDate, warrantyExpiryDate } = computeWarrantyDates({
    purchaseDate: purchaseUtc,
    registrationDate: todayUtc,
    policy: policySnapshot,
  });

  let invoice = null;
  if (payload.invoiceId) {
    invoice = await invoiceRepository.findById(payload.invoiceId);
    if (!invoice) {
      throw new ValidationError('Uploaded invoice reference not found', [
        { field: 'invoiceId', message: 'Invoice does not exist' },
      ], 422);
    }
    if (invoice.documentType && invoice.documentType !== 'invoice') {
      throw new ValidationError('Only invoice documents can be attached to product registrations', [
        { field: 'invoiceId', message: 'Document type must be invoice' },
      ], 422);
    }
    if (invoice.customerId !== targetCustomerId) {
      throw new ForbiddenError('Cannot attach an invoice belonging to another customer');
    }
    if (invoice.registeredProductId) {
      throw new ConflictError('This invoice is already linked to another registration');
    }
  }

  const registrationRef = await registrationRepository.nextRegistrationRef();

  const created = await registrationRepository.create({
    registrationRef,
    customerId: targetCustomerId,
    manufacturerId: product.manufacturerId,
    productId: product.id,
    retailerId: resolvedRetailerId,
    serialNumber: trimmedSerial,
    purchaseDate: purchaseUtc,
    warrantyStartDate,
    warrantyExpiryDate,
    warrantyPolicyId: policy.id,
    warrantyPolicySnapshot: policySnapshot,
    invoiceId: invoice ? invoice.id : null,
    verificationStatus: REGISTRATION_STATUSES.PENDING_VERIFICATION,
    warrantyStatus: WARRANTY_STATUSES.PENDING_VERIFICATION,
  });

  if (invoice) {
    await invoiceRepository.updateById(invoice.id, {
      registeredProductId: created.id,
      businessId: resolvedRetailerId || invoice.businessId,
    });
  }

  await auditLogService.recordAudit({
    actor,
    businessId: created.manufacturerId,
    action: 'PRODUCT_REGISTERED',
    entityType: 'RegisteredProduct',
    entityId: created.id,
    description: `Registered product ${created.registrationRef} (SN: ${created.serialNumber})`,
    after: {
      registrationRef: created.registrationRef,
      verificationStatus: created.verificationStatus,
      warrantyStatus: created.warrantyStatus,
    },
  });

  return enrichRegistration(created);
}

async function listRegistrations(actor, tenant, query) {
  const filters = { ...query };

  if (actor.role === ROLES.CUSTOMER) {
    filters.customerId = actor.id;
  } else if (actor.role === ROLES.MANUFACTURER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active manufacturer workspace is required');
    }
    filters.manufacturerId = tenant.businessId;
  } else if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active retailer workspace is required');
    }
    filters.retailerId = tenant.businessId;
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Insufficient permissions to view product registrations');
  }

  const result = await registrationRepository.list(filters);
  const registrations = [];
  for (const reg of result.items) {
    registrations.push(await enrichRegistration(reg));
  }

  return {
    registrations,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function assertRegistrationReadAccess(actor, tenant, reg) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (actor.role === ROLES.CUSTOMER && reg.customerId === actor.id) return;
  if (actor.role === ROLES.MANUFACTURER && reg.manufacturerId === tenant?.businessId) return;
  if (actor.role === ROLES.RETAILER && reg.retailerId === tenant?.businessId) return;
  throw new ForbiddenError('You do not have permission to access this registration');
}

async function getRegistrationById(actor, tenant, registrationId) {
  const reg = await registrationRepository.findById(registrationId);
  if (!reg) {
    throw new NotFoundError('Product registration not found');
  }
  await assertRegistrationReadAccess(actor, tenant, reg);
  return enrichRegistration(reg);
}

async function updateRegistration(actor, registrationId, payload) {
  const reg = await registrationRepository.findById(registrationId);
  if (!reg) {
    throw new NotFoundError('Product registration not found');
  }
  if (reg.customerId !== actor.id) {
    throw new ForbiddenError('You can only update your own registrations');
  }
  if (reg.verificationStatus !== REGISTRATION_STATUSES.PENDING_VERIFICATION) {
    throw new ValidationError(
      'Verified or finalized registrations cannot be modified directly. Submit a correction request instead.',
      [{ field: 'verificationStatus', message: `Cannot edit registration in ${reg.verificationStatus} state` }],
      422
    );
  }

  const product = await productRepository.findById(reg.productId);
  const updates = {};

  if (payload.serialNumber !== undefined) {
    const trimmed = payload.serialNumber.trim();
    validateSerialAgainstProduct(product, trimmed);
    if (trimmed.toLowerCase() !== reg.serialNumber.toLowerCase()) {
      const scope = product.serialNumberRules?.uniquenessScope || 'manufacturer_product';
      const dups = await registrationRepository.findDuplicates({
        serialNumber: trimmed,
        productId: reg.productId,
        manufacturerId: reg.manufacturerId,
        scope,
      });
      if (dups.some((d) => d.id !== reg.id)) {
        throw new ConflictError('This serial number is already registered');
      }
    }
    updates.serialNumber = trimmed;
  }

  if (payload.purchaseDate !== undefined) {
    const purchaseUtc = toUtcMidnight(payload.purchaseDate);
    if (purchaseUtc.getTime() > toUtcMidnight(new Date()).getTime()) {
      throw new ValidationError('Purchase date cannot be in the future', [
        { field: 'purchaseDate', message: 'Purchase date cannot be in the future' },
      ], 422);
    }
    const { warrantyStartDate, warrantyExpiryDate } = computeWarrantyDates({
      purchaseDate: purchaseUtc,
      registrationDate: reg.createdAt,
      policy: reg.warrantyPolicySnapshot,
    });
    updates.purchaseDate = purchaseUtc;
    updates.warrantyStartDate = warrantyStartDate;
    updates.warrantyExpiryDate = warrantyExpiryDate;
  }

  if (payload.retailerId !== undefined) {
    await validateRetailerRelation(reg.manufacturerId, payload.retailerId);
    updates.retailerId = payload.retailerId;
  }

  if (payload.invoiceId !== undefined && payload.invoiceId !== reg.invoiceId) {
    if (payload.invoiceId) {
      const invoice = await invoiceRepository.findById(payload.invoiceId);
      if (!invoice || invoice.customerId !== actor.id) {
        throw new ForbiddenError('Invalid invoice reference');
      }
      if (invoice.documentType && invoice.documentType !== 'invoice') {
        throw new ValidationError('Only invoice documents can be attached to product registrations', [
          { field: 'invoiceId', message: 'Document type must be invoice' },
        ], 422);
      }
      if (invoice.registeredProductId && invoice.registeredProductId !== reg.id) {
        throw new ConflictError('This invoice is already linked to another registration');
      }
      await invoiceRepository.updateById(invoice.id, { registeredProductId: reg.id });
    }
    if (reg.invoiceId) {
      await invoiceRepository.updateById(reg.invoiceId, { registeredProductId: null });
    }
    updates.invoiceId = payload.invoiceId;
  }

  const updated = await registrationRepository.updateById(reg.id, updates);
  return enrichRegistration(updated);
}

async function verifyRegistration(actor, tenant, registrationId, { decision, rejectionReason }) {
  const reg = await registrationRepository.findById(registrationId);
  if (!reg) {
    throw new NotFoundError('Product registration not found');
  }

  if (actor.role === ROLES.MANUFACTURER) {
    if (reg.manufacturerId !== tenant?.businessId) {
      throw new ForbiddenError('You cannot verify registrations for another manufacturer’s product');
    }
  } else if (actor.role === ROLES.RETAILER) {
    if (reg.retailerId !== tenant?.businessId) {
      throw new ForbiddenError('You can only verify purchases linked to your retailer workspace');
    }
    const rel = await relationshipRepository.findExisting(
      reg.manufacturerId,
      tenant.businessId,
      RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
    );
    if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
      throw new ForbiddenError('Your retailer authorization with this manufacturer is not active');
    }
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Insufficient permissions to verify registrations');
  }

  if (reg.verificationStatus === REGISTRATION_STATUSES.VERIFIED && decision === 'Verified') {
    return enrichRegistration(reg);
  }
  if (reg.verificationStatus === REGISTRATION_STATUSES.REJECTED && decision === REGISTRATION_STATUSES.VERIFIED) {
    throw new ValidationError('Rejected registrations cannot be re-verified', [
      { field: 'decision', message: 'Customer must submit a new or corrected registration' },
    ], 422);
  }
  if (reg.verificationStatus === REGISTRATION_STATUSES.VERIFIED && decision === REGISTRATION_STATUSES.REJECTED) {
    const activeClaim = await claimRepository.findActiveByRegisteredProduct(reg.id);
    if (activeClaim) {
      throw new ConflictError(
        `Cannot reject a verified registration while active claim ${activeClaim.claimNumber} is open`
      );
    }
  }

  const updates = {
    verificationStatus: decision,
    verifiedAt: new Date(),
    verifiedBy: actor.id,
  };

  if (decision === REGISTRATION_STATUSES.VERIFIED) {
    const expired = isWarrantyExpired(reg.warrantyExpiryDate);
    updates.warrantyStatus = expired ? WARRANTY_STATUSES.EXPIRED : WARRANTY_STATUSES.ACTIVE;
    updates.qrVerificationToken =
      reg.qrVerificationToken || `cbqr_${crypto.randomBytes(24).toString('base64url')}`;
    updates.rejectionReason = '';
  } else {
    updates.warrantyStatus = WARRANTY_STATUSES.VOIDED;
    updates.qrVerificationToken = null;
    updates.rejectionReason = rejectionReason;
  }

  const beforeSnapshot = {
    verificationStatus: reg.verificationStatus,
    warrantyStatus: reg.warrantyStatus,
  };
  const updated = await registrationRepository.updateById(reg.id, updates);

  if (reg.invoiceId) {
    await invoiceRepository.updateById(reg.invoiceId, {
      verificationStatus: decision,
    });
  }

  await auditLogService.recordAudit({
    actor,
    businessId: tenant?.businessId || reg.manufacturerId,
    action: decision === REGISTRATION_STATUSES.VERIFIED ? 'REGISTRATION_VERIFIED' : 'REGISTRATION_REJECTED',
    entityType: 'RegisteredProduct',
    entityId: updated.id,
    description: `Registration ${updated.registrationRef} ${decision.toLowerCase()}`,
    before: beforeSnapshot,
    after: { verificationStatus: updated.verificationStatus, warrantyStatus: updated.warrantyStatus },
    metadata: rejectionReason ? { rejectionReason } : {},
  });

  return enrichRegistration(updated);
}

async function requestCorrection(actor, registrationId, { reason, requestedFields }) {
  const reg = await registrationRepository.findById(registrationId);
  if (!reg) {
    throw new NotFoundError('Product registration not found');
  }
  if (reg.customerId !== actor.id) {
    throw new ForbiddenError('You can only request corrections for your own registrations');
  }
  if (reg.verificationStatus !== REGISTRATION_STATUSES.VERIFIED) {
    throw new ValidationError('Correction requests apply only to verified registrations', [
      { field: 'verificationStatus', message: 'Edit pending registrations directly instead' },
    ], 422);
  }

  const nextRequests = [
    ...(reg.correctionRequests || []),
    {
      id: `cor_${crypto.randomBytes(6).toString('hex')}`,
      requestedBy: actor.id,
      requestedFields,
      reason,
      status: 'Pending',
      requestedAt: new Date(),
    },
  ];

  const updated = await registrationRepository.updateById(reg.id, {
    correctionRequests: nextRequests,
  });
  await auditLogService.recordAudit({
    actor,
    businessId: reg.manufacturerId,
    action: 'REGISTRATION_CORRECTION_REQUESTED',
    entityType: 'RegisteredProduct',
    entityId: reg.id,
    description: `Customer requested registration correction on ${reg.registrationRef}`,
    metadata: { requestedFields, reason },
  });
  return enrichRegistration(updated);
}

async function getDigitalWarrantyCard(actor, tenant, registrationId) {
  const reg = await registrationRepository.findById(registrationId);
  if (!reg) {
    throw new NotFoundError('Product registration not found');
  }
  await assertRegistrationReadAccess(actor, tenant, reg);

  if (reg.verificationStatus !== REGISTRATION_STATUSES.VERIFIED || !reg.qrVerificationToken) {
    throw new ValidationError('Digital warranty pass is available only after purchase verification', [
      { field: 'verificationStatus', message: `Current verification status: ${reg.verificationStatus}` },
    ], 422);
  }

  const [product, manufacturer, retailer] = await Promise.all([
    productRepository.findById(reg.productId),
    businessRepository.findById(reg.manufacturerId),
    reg.retailerId ? businessRepository.findById(reg.retailerId) : null,
  ]);

  const effectiveWarrantyStatus =
    reg.warrantyStatus === WARRANTY_STATUSES.ACTIVE && isWarrantyExpired(reg.warrantyExpiryDate)
      ? WARRANTY_STATUSES.EXPIRED
      : reg.warrantyStatus;

  const verificationPath = `/verify/${reg.qrVerificationToken}`;
  const verificationUrl = `${env.CORS_ORIGIN}${verificationPath}`;

  const qrCodeSvg = await QRCode.toString(verificationUrl, {
    type: 'svg',
    margin: 1,
    width: 180,
    color: {
      dark: '#121613',
      light: '#E8EDE5',
    },
  });

  const snapshot = reg.warrantyPolicySnapshot || {};

  return {
    brandHeader: 'ClaimBack — Digital Warranty Pass',
    registrationRef: reg.registrationRef,
    productName: product?.name || 'Registered Product',
    modelNumber: product?.modelNumber || '',
    brand: product?.brand || '',
    category: product?.category || '',
    manufacturerName: manufacturer?.name || 'Manufacturer',
    retailerName: retailer?.name || null,
    serialNumber: reg.serialNumber,
    maskedSerialNumber: maskSerialNumber(reg.serialNumber),
    purchaseDate: reg.purchaseDate,
    registrationDate: reg.createdAt,
    warrantyStartDate: reg.warrantyStartDate,
    warrantyExpiryDate: reg.warrantyExpiryDate,
    warrantyStatus: effectiveWarrantyStatus,
    verificationStatus: reg.verificationStatus,
    policySummary: {
      policyCode: snapshot.policyCode,
      policyName: snapshot.name,
      policyVersion: snapshot.policyVersion,
      durationMonths: snapshot.durationMonths,
      coverage: snapshot.coverage || [],
      exclusions: snapshot.exclusions || [],
      terms: snapshot.terms || '',
    },
    qrVerificationToken: reg.qrVerificationToken,
    verificationPath,
    verificationUrl,
    qrCodeSvg,
  };
}

/**
 * Public QR Verification (FR-QR-03, FR-QR-04, FR-QR-05).
 * Strictly strips all private customer data, invoice data, and internal database IDs.
 */
async function verifyPublicWarrantyToken(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 10) {
    throw new NotFoundError('Warranty verification token is invalid');
  }

  const reg = await registrationRepository.findByQrToken(cleanToken);
  if (!reg) {
    throw new NotFoundError('No warranty record matches this verification token');
  }

  const [product, manufacturer] = await Promise.all([
    productRepository.findById(reg.productId),
    businessRepository.findById(reg.manufacturerId),
  ]);

  let effectiveStatus = reg.warrantyStatus;
  if (
    effectiveStatus === WARRANTY_STATUSES.ACTIVE &&
    isWarrantyExpired(reg.warrantyExpiryDate)
  ) {
    effectiveStatus = WARRANTY_STATUSES.EXPIRED;
  }

  let verificationResult = 'Valid';
  if (
    reg.verificationStatus === REGISTRATION_STATUSES.REJECTED ||
    reg.verificationStatus === REGISTRATION_STATUSES.SUSPENDED ||
    effectiveStatus === WARRANTY_STATUSES.VOIDED ||
    effectiveStatus === WARRANTY_STATUSES.SUSPENDED
  ) {
    verificationResult = 'Revoked';
  } else if (effectiveStatus === WARRANTY_STATUSES.EXPIRED) {
    verificationResult = 'Expired';
  } else if (reg.verificationStatus !== REGISTRATION_STATUSES.VERIFIED) {
    verificationResult = 'Invalid';
  }

  const snapshot = reg.warrantyPolicySnapshot || {};

  return {
    registrationRef: reg.registrationRef,
    productName: product?.name || 'Consumer Electronics Device',
    modelNumber: product?.modelNumber || '',
    brand: product?.brand || '',
    manufacturerName: manufacturer?.name || 'Authorized Manufacturer',
    maskedSerialNumber: maskSerialNumber(reg.serialNumber),
    warrantyStatus: effectiveStatus,
    warrantyStartDate: reg.warrantyStartDate,
    warrantyExpiryDate: reg.warrantyExpiryDate,
    verificationResult,
    coverageSummary: (snapshot.coverage || []).map((c) => ({
      component: c.component,
      durationMonths: c.durationMonths,
    })),
  };
}

module.exports = {
  registerProduct,
  listRegistrations,
  getRegistrationById,
  updateRegistration,
  verifyRegistration,
  requestCorrection,
  getDigitalWarrantyCard,
  verifyPublicWarrantyToken,
};
