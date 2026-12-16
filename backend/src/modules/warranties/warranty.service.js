const {
  ROLES,
  BUSINESS_STATUSES,
  WARRANTY_POLICY_STATUSES,
  REGISTRATION_STATUSES,
  WARRANTY_STATUSES,
  PRODUCT_STATUSES,
  ELIGIBILITY_RESULTS,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
} = require('../../config/constants');
const {
  warrantyPolicyRepository,
  productRepository,
  businessRepository,
  registrationRepository,
  relationshipRepository,
} = require('../../repositories');
const { sanitizeWarrantyPolicy } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  addCalendarMonthsUTC,
  isWarrantyExpired,
  toUtcMidnight,
} = require('../../utils/warrantyDates');
const {
  ConflictError,
  NotFoundError,
  ForbiddenError,
  ValidationError,
} = require('../../utils/AppError');

function isPolicyEffectiveOn(policy, dateInput = new Date()) {
  const target = toUtcMidnight(dateInput).getTime();
  const from = toUtcMidnight(policy.effectiveFrom).getTime();
  if (target < from) return false;
  if (policy.effectiveUntil) {
    const until = toUtcMidnight(policy.effectiveUntil).getTime();
    if (target > until) return false;
  }
  return true;
}

function policyAppliesToProduct(policy, product) {
  if (policy.manufacturerId !== product.manufacturerId) return false;
  if (Array.isArray(policy.productIds) && policy.productIds.length > 0) {
    if (policy.productIds.includes(product.id)) return true;
  }
  const policyCat = String(policy.category || '').trim().toLowerCase();
  const productCat = String(product.category || '').trim().toLowerCase();
  if (policyCat && productCat && policyCat === productCat) {
    return true;
  }
  return false;
}

async function listEligibleActivePoliciesForProduct(product, dateInput = new Date()) {
  const mfg = await businessRepository.findById(product.manufacturerId);
  if (!mfg || mfg.status !== BUSINESS_STATUSES.ACTIVE) {
    return { manufacturer: mfg, policies: [] };
  }

  const allActive = [];
  let page = 1;
  let hasMore = true;
  while (hasMore) {
    const batch = await warrantyPolicyRepository.list({
      manufacturerId: product.manufacturerId,
      status: WARRANTY_POLICY_STATUSES.ACTIVE,
      page,
      limit: 100,
    });
    allActive.push(...batch.items);
    const totalPages = Math.max(1, Math.ceil((batch.total || 0) / (batch.limit || 100)));
    hasMore = page < totalPages;
    page += 1;
  }

  const eligible = allActive.filter(
    (p) => policyAppliesToProduct(p, product) && isPolicyEffectiveOn(p, dateInput)
  );
  return { manufacturer: mfg, policies: eligible };
}

async function validateOwnedProducts(manufacturerId, productIds) {
  for (const pid of productIds) {
    const product = await productRepository.findById(pid);
    if (!product) {
      throw new ValidationError(`Product ${pid} was not found`, [
        { field: 'productIds', message: `Product ${pid} does not exist` },
      ], 422);
    }
    if (product.manufacturerId !== manufacturerId) {
      throw new ForbiddenError('Cannot associate another manufacturer’s product with your policy');
    }
  }
}

async function createPolicy(manufacturerId, payload, actor = null) {
  const existing = await warrantyPolicyRepository.findByManufacturerAndCode(
    manufacturerId,
    payload.policyCode
  );
  if (existing) {
    throw new ConflictError('A policy with this policy code already exists', [
      { field: 'policyCode', message: 'Policy code must be unique within your workspace' },
    ]);
  }

  if (payload.effectiveUntil && new Date(payload.effectiveUntil) < new Date(payload.effectiveFrom)) {
    throw new ValidationError('Effective until date must be after effective from date', [
      { field: 'effectiveUntil', message: 'Expiration date must be on or after effective date' },
    ], 422);
  }

  if (payload.productIds.length === 0 && !payload.category) {
    throw new ValidationError('Policy must target at least one product or a product category', [
      { field: 'productIds', message: 'Select products or specify a product category' },
    ], 422);
  }

  await validateOwnedProducts(manufacturerId, payload.productIds);

  const policy = await warrantyPolicyRepository.create({
    ...payload,
    manufacturerId,
  });

  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'WARRANTY_POLICY_CREATED',
    entityType: 'WarrantyPolicy',
    entityId: policy.id,
    description: `Created warranty policy ${policy.name} (${policy.policyCode})`,
    after: { policyCode: policy.policyCode, durationMonths: policy.durationMonths, policyVersion: policy.policyVersion, status: policy.status },
  });
  return sanitizeWarrantyPolicy(policy, mfg);
}

async function listPolicies(actor, tenant, query) {
  if (actor.role === ROLES.MANUFACTURER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active manufacturer workspace membership is required');
    }
    const result = await warrantyPolicyRepository.list({
      ...query,
      manufacturerId: tenant.businessId,
    });
    const mfg = await businessRepository.findById(tenant.businessId);
    return {
      policies: result.items.map((p) => sanitizeWarrantyPolicy(p, mfg)),
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
      },
    };
  }

  // Customers, Retailers, and Super Admins can fetch active policies for an eligible product
  if ([ROLES.CUSTOMER, ROLES.RETAILER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    if (actor.role !== ROLES.SUPER_ADMIN && !query.productId) {
      throw new ValidationError('productId query parameter is required to look up eligible policies', [
        { field: 'productId', message: 'Product ID is required' },
      ], 422);
    }

    if (query.productId) {
      const product = await productRepository.findById(query.productId);
      if (!product) {
        throw new NotFoundError('Product not found');
      }
      if (
        actor.role === ROLES.CUSTOMER &&
        (product.status !== PRODUCT_STATUSES.ACTIVE || product.isVisible === false)
      ) {
        throw new ForbiddenError('This product is currently unavailable');
      }

      if (actor.role === ROLES.RETAILER) {
        if (!tenant?.businessId || tenant.business?.status !== BUSINESS_STATUSES.ACTIVE) {
          throw new ForbiddenError('Active retailer workspace membership is required');
        }
        if (product.status !== PRODUCT_STATUSES.ACTIVE || product.isVisible === false) {
          throw new ForbiddenError('This product is currently unavailable');
        }
        const rel = await relationshipRepository.findExisting(
          product.manufacturerId,
          tenant.businessId,
          RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
        );
        if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
          throw new ForbiddenError('Product manufacturer is not authorized for your retailer workspace');
        }
      }

      const { manufacturer: mfg, policies: eligible } =
        await listEligibleActivePoliciesForProduct(product);

      return {
        policies: eligible.map((p) => sanitizeWarrantyPolicy(p, mfg)),
        pagination: { total: eligible.length, page: 1, limit: Math.max(100, eligible.length), totalPages: 1 },
      };
    }

    const result = await warrantyPolicyRepository.list(query);
    return {
      policies: result.items.map((p) => sanitizeWarrantyPolicy(p)),
      pagination: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
      },
    };
  }

  throw new ForbiddenError('Insufficient permissions to view warranty policies');
}

async function getPolicyById(actor, tenant, policyId) {
  const policy = await warrantyPolicyRepository.findById(policyId);
  if (!policy) {
    throw new NotFoundError('Warranty policy not found');
  }

  const mfg = await businessRepository.findById(policy.manufacturerId);

  if (actor.role === ROLES.MANUFACTURER) {
    if (policy.manufacturerId !== tenant?.businessId) {
      throw new ForbiddenError('You cannot access another manufacturer’s warranty policy');
    }
  } else if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId || tenant.business?.status !== BUSINESS_STATUSES.ACTIVE) {
      throw new ForbiddenError('Active retailer workspace membership is required');
    }
    const rel = await relationshipRepository.findExisting(
      policy.manufacturerId,
      tenant.businessId,
      RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
    );
    if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
      throw new ForbiddenError('Warranty policy is not authorized for your retailer workspace');
    }
    if (policy.status !== WARRANTY_POLICY_STATUSES.ACTIVE) {
      throw new ForbiddenError('Policy is not active');
    }
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    if (!mfg || mfg.status !== BUSINESS_STATUSES.ACTIVE) {
      throw new ForbiddenError('Manufacturer workspace is not currently active');
    }
    if (policy.status !== WARRANTY_POLICY_STATUSES.ACTIVE) {
      throw new ForbiddenError('Policy is not active');
    }
  }

  return sanitizeWarrantyPolicy(policy, mfg);
}

async function updatePolicy(manufacturerId, policyId, payload, actor = null) {
  const policy = await warrantyPolicyRepository.findById(policyId);
  if (!policy) {
    throw new NotFoundError('Warranty policy not found');
  }
  if (policy.manufacturerId !== manufacturerId) {
    throw new ForbiddenError('You cannot modify another manufacturer’s warranty policy');
  }

  if (payload.productIds) {
    await validateOwnedProducts(manufacturerId, payload.productIds);
  }

  const nextProductIds = payload.productIds !== undefined ? payload.productIds : (policy.productIds || []);
  const nextCategory = payload.category !== undefined ? String(payload.category || '').trim() : String(policy.category || '').trim();
  if (nextProductIds.length === 0 && !nextCategory) {
    throw new ValidationError('Policy must target at least one product or a product category', [
      { field: 'productIds', message: 'Select products or specify a product category' },
    ], 422);
  }

  const nextEffectiveFrom = payload.effectiveFrom || policy.effectiveFrom;
  const nextEffectiveUntil =
    payload.effectiveUntil !== undefined ? payload.effectiveUntil : policy.effectiveUntil;

  if (nextEffectiveUntil && new Date(nextEffectiveUntil) < new Date(nextEffectiveFrom)) {
    throw new ValidationError('Effective until date must be after effective from date', [
      { field: 'effectiveUntil', message: 'Expiration date must be on or after effective date' },
    ], 422);
  }

  const beforeSnapshot = {
    policyVersion: policy.policyVersion,
    durationMonths: policy.durationMonths,
  };
  // FR-WAR-03: Increment policyVersion on updates; historical snapshots remain untouched
  const updated = await warrantyPolicyRepository.updateById(policyId, {
    ...payload,
    policyVersion: (policy.policyVersion || 1) + 1,
  });

  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'WARRANTY_POLICY_UPDATED',
    entityType: 'WarrantyPolicy',
    entityId: updated.id,
    description: `Updated policy ${updated.policyCode} to version ${updated.policyVersion}`,
    before: beforeSnapshot,
    after: { policyVersion: updated.policyVersion, durationMonths: updated.durationMonths },
  });
  return sanitizeWarrantyPolicy(updated, mfg);
}

async function updatePolicyStatus(manufacturerId, policyId, { status }, actor = null) {
  const policy = await warrantyPolicyRepository.findById(policyId);
  if (!policy) {
    throw new NotFoundError('Warranty policy not found');
  }
  if (policy.manufacturerId !== manufacturerId) {
    throw new ForbiddenError('You cannot update another manufacturer’s warranty policy');
  }

  const beforeSnapshot = { status: policy.status };
  const updated = await warrantyPolicyRepository.updateById(policyId, { status });
  const mfg = await businessRepository.findById(manufacturerId);
  await auditLogService.recordAudit({
    actor,
    businessId: manufacturerId,
    actorRole: actor?.role || ROLES.MANUFACTURER,
    action: 'WARRANTY_POLICY_STATUS_UPDATED',
    entityType: 'WarrantyPolicy',
    entityId: updated.id,
    description: `Policy ${updated.policyCode} status changed to ${status}`,
    before: beforeSnapshot,
    after: { status },
  });
  return sanitizeWarrantyPolicy(updated, mfg);
}

/**
 * Warranty Eligibility Engine (SRS 5.8 / FR-ELIG-01..05)
 * Evaluates eligibility strictly on the backend using registration status,
 * calendar dates, product status, and historical policy snapshot.
 */
async function checkEligibility(actor, tenant, { registeredProductId, componentName, issueDescription }) {
  const reg = await registrationRepository.findById(registeredProductId);
  if (!reg) {
    throw new NotFoundError('Registered product not found');
  }

  if (actor.role === ROLES.CUSTOMER && reg.customerId !== actor.id) {
    throw new ForbiddenError('You can only check eligibility for your own registered products');
  }
  if (actor.role === ROLES.MANUFACTURER && reg.manufacturerId !== tenant?.businessId) {
    throw new ForbiddenError('You do not have access to this product registration');
  }
  if (actor.role === ROLES.RETAILER && reg.retailerId !== tenant?.businessId) {
    throw new ForbiddenError('You do not have access to this product registration');
  }

  const product = await productRepository.findById(reg.productId);
  const snapshot = reg.warrantyPolicySnapshot || {};
  const reasons = [];

  if (reg.verificationStatus === REGISTRATION_STATUSES.REJECTED) {
    return {
      result: ELIGIBILITY_RESULTS.NOT_ELIGIBLE,
      reasons: ['Purchase registration was rejected.'],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
        warrantyStartDate: reg.warrantyStartDate,
        warrantyExpiryDate: reg.warrantyExpiryDate,
      },
    };
  }

  if (reg.verificationStatus === REGISTRATION_STATUSES.SUSPENDED) {
    return {
      result: ELIGIBILITY_RESULTS.NOT_ELIGIBLE,
      reasons: ['Registration has been suspended.'],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
        warrantyStartDate: reg.warrantyStartDate,
        warrantyExpiryDate: reg.warrantyExpiryDate,
      },
    };
  }

  if (reg.verificationStatus === REGISTRATION_STATUSES.PENDING_VERIFICATION) {
    return {
      result: ELIGIBILITY_RESULTS.REQUIRES_MANUAL_REVIEW,
      reasons: ['Purchase verification is pending.'],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
        warrantyStartDate: reg.warrantyStartDate,
        warrantyExpiryDate: reg.warrantyExpiryDate,
      },
    };
  }

  if (reg.warrantyStatus === WARRANTY_STATUSES.VOIDED || reg.warrantyStatus === WARRANTY_STATUSES.SUSPENDED) {
    return {
      result: ELIGIBILITY_RESULTS.NOT_ELIGIBLE,
      reasons: [`Warranty status is ${reg.warrantyStatus}.`],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
        warrantyStartDate: reg.warrantyStartDate,
        warrantyExpiryDate: reg.warrantyExpiryDate,
      },
    };
  }

  if (reg.warrantyStatus === WARRANTY_STATUSES.EXPIRED || isWarrantyExpired(reg.warrantyExpiryDate)) {
    return {
      result: ELIGIBILITY_RESULTS.NOT_ELIGIBLE,
      reasons: ['Warranty is expired.'],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
        warrantyStartDate: reg.warrantyStartDate,
        warrantyExpiryDate: reg.warrantyExpiryDate,
      },
    };
  }

  if (componentName && Array.isArray(snapshot.coverage)) {
    const matchedComp = snapshot.coverage.find(
      (c) => c.component.toLowerCase() === componentName.toLowerCase()
    );
    if (matchedComp) {
      const compExpiry = addCalendarMonthsUTC(reg.warrantyStartDate, matchedComp.durationMonths);
      if (isWarrantyExpired(compExpiry)) {
        return {
          result: ELIGIBILITY_RESULTS.NOT_ELIGIBLE,
          reasons: [`Coverage for ${matchedComp.component} (${matchedComp.durationMonths} months) is expired.`],
          policyContext: {
            policyCode: snapshot.policyCode,
            policyVersion: snapshot.policyVersion,
            componentExpiryDate: compExpiry,
          },
        };
      }
      reasons.push(`Component "${matchedComp.component}" is within its ${matchedComp.durationMonths}-month coverage period.`);
    }
  }

  if (issueDescription && Array.isArray(snapshot.exclusions)) {
    const lowerDesc = issueDescription.toLowerCase();
    const exclusionKeywords = ['liquid', 'water', 'spill', 'crack', 'impact', 'unauthorized', 'misuse'];
    const flagged = exclusionKeywords.some(
      (kw) =>
        lowerDesc.includes(kw) &&
        snapshot.exclusions.some((ex) => ex.toLowerCase().includes(kw))
    );
    if (flagged) {
      return {
        result: ELIGIBILITY_RESULTS.REQUIRES_MANUAL_REVIEW,
        reasons: ['The reported issue may involve a policy exclusion and requires manual review.'],
        policyContext: {
          policyCode: snapshot.policyCode,
          policyVersion: snapshot.policyVersion,
          exclusions: snapshot.exclusions,
        },
      };
    }
  }

  if (product && product.status === PRODUCT_STATUSES.INACTIVE) {
    return {
      result: ELIGIBILITY_RESULTS.REQUIRES_MANUAL_REVIEW,
      reasons: ['Product model is currently marked inactive and requires manual verification.'],
      policyContext: {
        policyCode: snapshot.policyCode,
        policyVersion: snapshot.policyVersion,
      },
    };
  }

  reasons.push('Product registration is verified and within active warranty coverage.');
  return {
    result: ELIGIBILITY_RESULTS.ELIGIBLE,
    reasons,
    policyContext: {
      policyCode: snapshot.policyCode,
      policyVersion: snapshot.policyVersion,
      warrantyStartDate: reg.warrantyStartDate,
      warrantyExpiryDate: reg.warrantyExpiryDate,
      coverage: snapshot.coverage || [],
    },
  };
}

module.exports = {
  isPolicyEffectiveOn,
  policyAppliesToProduct,
  listEligibleActivePoliciesForProduct,
  createPolicy,
  listPolicies,
  getPolicyById,
  updatePolicy,
  updatePolicyStatus,
  checkEligibility,
};
