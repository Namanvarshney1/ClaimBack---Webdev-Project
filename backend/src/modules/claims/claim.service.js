const crypto = require('crypto');
const {
  ROLES,
  CLAIM_STATUSES,
  SERVICE_ASSIGNMENT_STATUSES,
  REGISTRATION_STATUSES,
  ELIGIBILITY_RESULTS,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
  NOTIFICATION_TYPES,
} = require('../../config/constants');
const {
  claimRepository,
  registrationRepository,
  productRepository,
  businessRepository,
  userRepository,
  invoiceRepository,
  relationshipRepository,
  serviceRequestRepository,
} = require('../../repositories');
const { checkEligibility } = require('../warranties/warranty.service');
const claimActivityService = require('../claimActivities/claimActivity.service');
const notificationService = require('../notifications/notification.service');
const { validateClaimTransition } = require('./claimTransition.service');
const { toUtcMidnight } = require('../../utils/warrantyDates');
const { sanitizeBusiness, sanitizeInvoice, sanitizeProduct } = require('../../utils/sanitize');
const {
  ValidationError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} = require('../../utils/AppError');

async function enrichClaim(claim) {
  if (!claim) return null;

  const [reg, product, manufacturer, retailer, serviceCenter, customer, evidenceDocs, serviceReqs] =
    await Promise.all([
      registrationRepository.findById(claim.registeredProductId),
      registrationRepository
        .findById(claim.registeredProductId)
        .then((r) => (r ? productRepository.findById(r.productId) : null)),
      businessRepository.findById(claim.manufacturerId),
      claim.retailerId ? businessRepository.findById(claim.retailerId) : null,
      claim.assignedServiceCenterId
        ? businessRepository.findById(claim.assignedServiceCenterId)
        : null,
      userRepository.findById(claim.customerId),
      claim.evidence?.length ? invoiceRepository.findByIds(claim.evidence) : [],
      serviceRequestRepository.findByClaimId(claim.id),
    ]);

  const invoiceDoc = reg?.invoiceId ? await invoiceRepository.findById(reg.invoiceId) : null;

  return {
    id: claim.id,
    claimNumber: claim.claimNumber,
    customerId: claim.customerId,
    registeredProductId: claim.registeredProductId,
    manufacturerId: claim.manufacturerId,
    retailerId: claim.retailerId,
    issueCategory: claim.issueCategory,
    description: claim.description,
    issueDate: claim.issueDate,
    preferredServiceMethod: claim.preferredServiceMethod,
    evidence: evidenceDocs.map(sanitizeInvoice),
    eligibilityResult: claim.eligibilityResult,
    eligibilityReason: claim.eligibilityReason,
    eligibilityContext: claim.eligibilityContext,
    status: claim.status,
    reviewDecision: claim.reviewDecision,
    rejectionReason: claim.rejectionReason,
    holdReason: claim.holdReason,
    infoRequests: claim.infoRequests || [],
    cancellationInfo: claim.cancellationInfo || null,
    assignedServiceCenterId: claim.assignedServiceCenterId,
    submittedAt: claim.submittedAt,
    resolvedAt: claim.resolvedAt,
    closedAt: claim.closedAt,
    createdAt: claim.createdAt,
    updatedAt: claim.updatedAt,
    customer: customer
      ? { id: customer.id, fullName: customer.fullName, email: customer.email }
      : null,
    product: product ? sanitizeProduct(product) : null,
    registration: reg
      ? {
          id: reg.id,
          registrationRef: reg.registrationRef,
          serialNumber: reg.serialNumber,
          purchaseDate: reg.purchaseDate,
          warrantyStartDate: reg.warrantyStartDate,
          warrantyExpiryDate: reg.warrantyExpiryDate,
          verificationStatus: reg.verificationStatus,
          warrantyStatus: reg.warrantyStatus,
          warrantyPolicySnapshot: reg.warrantyPolicySnapshot,
          invoice: invoiceDoc ? sanitizeInvoice(invoiceDoc) : null,
        }
      : null,
    manufacturer: manufacturer ? sanitizeBusiness(manufacturer) : null,
    retailer: retailer ? sanitizeBusiness(retailer) : null,
    assignedServiceCenter: serviceCenter ? sanitizeBusiness(serviceCenter) : null,
    activeServiceRequest: serviceReqs.find((s) => s.assignmentStatus !== 'Declined' && s.assignmentStatus !== 'Cancelled') || null,
    serviceHistory: serviceReqs,
  };
}

async function assertClaimAccess(actor, tenant, claim) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (actor.role === ROLES.CUSTOMER && claim.customerId === actor.id) return;
  if (actor.role === ROLES.MANUFACTURER && claim.manufacturerId === tenant?.businessId) return;
  if (actor.role === ROLES.RETAILER && claim.retailerId === tenant?.businessId) return;
  if (
    actor.role === ROLES.SERVICE_CENTER &&
    claim.assignedServiceCenterId === tenant?.businessId
  ) {
    return;
  }
  throw new ForbiddenError('You do not have permission to access this claim');
}

async function validateAndLinkEvidence(actorId, evidenceIds = [], claimId = null) {
  if (!Array.isArray(evidenceIds) || evidenceIds.length === 0) return [];
  const validIds = [];
  for (const fileId of evidenceIds) {
    const fileDoc = await invoiceRepository.findById(fileId);
    if (!fileDoc) {
      throw new ValidationError(`Evidence document ${fileId} not found`, [
        { field: 'evidenceIds', message: `Evidence file ${fileId} does not exist` },
      ], 422);
    }
    if (fileDoc.uploadedBy !== actorId && fileDoc.customerId !== actorId) {
      throw new ForbiddenError('Cannot attach evidence uploaded by another user');
    }
    if (fileDoc.registeredProductId) {
      throw new ValidationError('Registration invoices cannot be attached directly as claim evidence', [
        { field: 'evidenceIds', message: 'Upload dedicated claim evidence documents instead' },
      ], 422);
    }
    if (fileDoc.claimId && (!claimId || fileDoc.claimId !== claimId)) {
      throw new ConflictError('Evidence document is already attached to another claim');
    }
    if (claimId && !fileDoc.claimId) {
      await invoiceRepository.updateById(fileDoc.id, { claimId });
    }
    validIds.push(fileDoc.id);
  }
  return validIds;
}

async function submitClaim(actor, tenant, payload) {
  const reg = await registrationRepository.findById(payload.registeredProductId);
  if (!reg) {
    throw new NotFoundError('Registered product was not found');
  }

  let effectiveActorForEligibility = actor;
  if (actor.role === ROLES.CUSTOMER) {
    if (payload.customerId && payload.customerId !== actor.id) {
      throw new ForbiddenError('Customers cannot submit claims on behalf of another customer');
    }
    if (reg.customerId !== actor.id) {
      throw new ForbiddenError('You can only submit claims for your own registered products');
    }
  } else if (actor.role === ROLES.RETAILER) {
    if (!tenant?.businessId || reg.retailerId !== tenant.businessId) {
      throw new ForbiddenError('Retailer can only submit claims for purchases linked to its workspace');
    }
    const rel = await relationshipRepository.findExisting(
      reg.manufacturerId,
      tenant.businessId,
      RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
    );
    if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
      throw new ForbiddenError('Retailer authorization with this manufacturer is not active');
    }
    effectiveActorForEligibility = actor;
  } else {
    throw new ForbiddenError('Only customers or authorized retailers can submit claims');
  }

  if (reg.verificationStatus !== REGISTRATION_STATUSES.VERIFIED) {
    throw new ValidationError('Product registration must be verified before submitting a claim', [
      {
        field: 'registeredProductId',
        message: `Registration status is ${reg.verificationStatus}. Purchase verification is required.`,
      },
    ], 422);
  }

  const issueUtc = toUtcMidnight(payload.issueDate);
  const todayUtc = toUtcMidnight(new Date());
  if (issueUtc.getTime() > todayUtc.getTime()) {
    throw new ValidationError('Issue date cannot be in the future', [
      { field: 'issueDate', message: 'Issue date cannot be in the future' },
    ], 422);
  }
  if (issueUtc.getTime() < toUtcMidnight(reg.purchaseDate).getTime()) {
    throw new ValidationError('Issue date cannot precede the product purchase date', [
      { field: 'issueDate', message: 'Issue date cannot be earlier than the purchase date' },
    ], 422);
  }

  const existingActive = await claimRepository.findActiveByRegisteredProduct(reg.id);
  if (existingActive) {
    throw new ConflictError(
      `An active claim (${existingActive.claimNumber}) already exists for this registered product`,
      [
        {
          field: 'registeredProductId',
          message: `Duplicate active claim (${existingActive.claimNumber}) is currently ${existingActive.status}`,
        },
      ]
    );
  }

  // Run existing backend Warranty Eligibility Engine (SRS 5.8 / FR-ELIG-01)
  const eligibility = await checkEligibility(effectiveActorForEligibility, tenant, {
    registeredProductId: reg.id,
    issueDescription: payload.description,
  });

  if (eligibility.result === ELIGIBILITY_RESULTS.NOT_ELIGIBLE) {
    throw new ValidationError(
      eligibility.reasons[0] || 'Product is not eligible for warranty claim submission',
      [
        {
          field: 'registeredProductId',
          message: eligibility.reasons.join(' ') || 'Not eligible for warranty claim',
        },
      ],
      422
    );
  }

  const validEvidenceIds = await validateAndLinkEvidence(actor.id, payload.evidenceIds);
  const claimNumber = await claimRepository.nextClaimNumber();

  const claim = await claimRepository.create({
    claimNumber,
    customerId: reg.customerId,
    registeredProductId: reg.id,
    manufacturerId: reg.manufacturerId,
    retailerId: reg.retailerId || null,
    issueCategory: payload.issueCategory,
    description: payload.description,
    issueDate: issueUtc,
    preferredServiceMethod: payload.preferredServiceMethod,
    evidence: validEvidenceIds,
    eligibilityResult: eligibility.result,
    eligibilityReason: eligibility.reasons,
    eligibilityContext: eligibility.policyContext,
    status: CLAIM_STATUSES.SUBMITTED,
    submittedAt: new Date(),
  });

  for (const fileId of validEvidenceIds) {
    await invoiceRepository.updateById(fileId, { claimId: claim.id });
  }

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant?.businessId || null,
    activityType: 'CLAIM_SUBMITTED',
    previousStatus: null,
    newStatus: CLAIM_STATUSES.SUBMITTED,
    description: `Claim ${claim.claimNumber} submitted (${eligibility.result}).`,
    metadata: {
      claimNumber: claim.claimNumber,
      issueCategory: claim.issueCategory,
      eligibilityResult: eligibility.result,
    },
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.CLAIM_SUBMITTED,
    title: `Claim ${claim.claimNumber} submitted`,
    message: `Your warranty claim ${claim.claimNumber} has been received and is queued for review.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  await notificationService.notifyBusinessMembers({
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.CLAIM_SUBMITTED,
    title: `New claim ${claim.claimNumber}`,
    message: `A new ${claim.issueCategory} claim (${eligibility.result}) requires review.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(claim);
}

async function listClaims(actor, tenant, query) {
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
  } else if (actor.role === ROLES.SERVICE_CENTER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active service center workspace is required');
    }
    filters.assignedServiceCenterId = tenant.businessId;
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Insufficient permissions to list claims');
  }

  const result = await claimRepository.list(filters);
  const claims = [];
  for (const c of result.items) {
    claims.push(await enrichClaim(c));
  }

  return {
    claims,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getClaimById(actor, tenant, claimId) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }
  await assertClaimAccess(actor, tenant, claim);
  return enrichClaim(claim);
}

async function assertCanReviewClaim(actor, tenant, claim) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (actor.role === ROLES.MANUFACTURER && claim.manufacturerId === tenant?.businessId) return;
  if (actor.role === ROLES.RETAILER && claim.retailerId === tenant?.businessId) {
    const perms = tenant?.membership?.permissions || [];
    if (perms.includes('review_claims')) {
      const rel = await relationshipRepository.findExisting(
        claim.manufacturerId,
        tenant.businessId,
        RELATIONSHIP_TYPES.MANUFACTURER_TO_RETAILER
      );
      if (rel && rel.status === RELATIONSHIP_STATUSES.ACTIVE) {
        return;
      }
    }
  }
  throw new ForbiddenError('You are not authorized to review or decide this claim');
}

async function updateClaimStatus(actor, tenant, claimId, { status, note, rejectionReason }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }

  await assertClaimAccess(actor, tenant, claim);

  if ([ROLES.CUSTOMER, ROLES.SERVICE_CENTER].includes(actor.role)) {
    throw new ForbiddenError('Your role is not permitted to perform direct claim status updates');
  }

  // Retailers can never bypass manufacturer resolution/closure confirmation or act without explicit permission
  await assertCanReviewClaim(actor, tenant, claim);

  if (
    [CLAIM_STATUSES.RESOLVED, CLAIM_STATUSES.CLOSED].includes(status) &&
    ![ROLES.MANUFACTURER, ROLES.SUPER_ADMIN].includes(actor.role)
  ) {
    throw new ForbiddenError('Only the manufacturer or super admin can resolve or close claims');
  }

  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: status,
    actorRole: actor.role,
    reason: rejectionReason,
    isServiceWorkflow: false,
  });

  let activeServiceToConfirm = null;
  if (status === CLAIM_STATUSES.RESOLVED) {
    activeServiceToConfirm = await serviceRequestRepository.findActiveByClaimId(claim.id);
    if (
      !activeServiceToConfirm ||
      activeServiceToConfirm.claimId !== claim.id ||
      activeServiceToConfirm.manufacturerId !== claim.manufacturerId ||
      !activeServiceToConfirm.serviceReport ||
      !activeServiceToConfirm.awaitingManufacturerConfirmation
    ) {
      throw new ValidationError(
        'Cannot mark claim Resolved without a submitted final service report awaiting manufacturer confirmation',
        [
          {
            field: 'status',
            message: 'A service center must submit a final service report before confirmation',
          },
        ],
        422
      );
    }
  }

  const updates = { status };
  if (status === CLAIM_STATUSES.REJECTED) {
    updates.rejectionReason = rejectionReason;
  }
  if (status === CLAIM_STATUSES.CANCELLED) {
    if (!String(note || rejectionReason || '').trim()) {
      throw new ValidationError('A cancellation reason or note is required', [
        { field: 'note', message: 'Provide a note or reason when cancelling a claim' },
      ], 422);
    }
    updates.cancellationInfo = {
      cancelledBy: actor.id,
      reason: String(note || rejectionReason).trim(),
      cancelledAt: new Date(),
    };
  }
  if (status === CLAIM_STATUSES.ON_HOLD) {
    updates.holdReason = note || 'Placed on hold for verification';
  }
  // If an On-Hold claim already has an active service assignment and is rejected/cancelled, cancel that assignment
  if (
    claim.status === CLAIM_STATUSES.ON_HOLD &&
    [CLAIM_STATUSES.REJECTED, CLAIM_STATUSES.CANCELLED].includes(status)
  ) {
    const orphanedSr = await serviceRequestRepository.findActiveByClaimId(claim.id);
    if (orphanedSr) {
      await serviceRequestRepository.updateById(orphanedSr.id, {
        assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.CANCELLED,
        repairStatus: SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED,
        declineReason: note || rejectionReason || `Parent claim moved to ${status}`,
      });
      updates.assignedServiceCenterId = null;
    }
  }
  if (status === CLAIM_STATUSES.RESOLVED) {
    updates.resolvedAt = new Date();
    await serviceRequestRepository.updateById(activeServiceToConfirm.id, {
      awaitingManufacturerConfirmation: false,
      assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.COMPLETED,
    });
  }
  if (status === CLAIM_STATUSES.CLOSED) {
    updates.closedAt = new Date();
  }

  const previousStatus = claim.status;
  const updated = await claimRepository.updateById(claim.id, updates);

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant?.businessId || null,
    activityType:
      status === CLAIM_STATUSES.RESOLVED
        ? 'CLAIM_RESOLVED'
        : status === CLAIM_STATUSES.CLOSED
          ? 'CLAIM_CLOSED'
          : 'CLAIM_STATUS_CHANGED',
    previousStatus,
    newStatus: status,
    description: note
      ? `Status changed from ${previousStatus} to ${status}: ${note}`
      : `Status changed from ${previousStatus} to ${status}.`,
    metadata: { note },
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: claim.manufacturerId,
    type:
      status === CLAIM_STATUSES.RESOLVED
        ? NOTIFICATION_TYPES.CLAIM_RESOLVED
        : NOTIFICATION_TYPES.CLAIM_STATUS_CHANGED,
    title: `Claim ${claim.claimNumber} is now ${status}`,
    message: note
      ? `Your claim ${claim.claimNumber} moved to ${status}. Note: ${note}`
      : `Your claim ${claim.claimNumber} status updated to ${status}.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(updated);
}

async function reviewClaim(actor, tenant, claimId, { decision, note, rejectionReason }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }

  await assertCanReviewClaim(actor, tenant, claim);

  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: decision,
    actorRole: actor.role,
    reason: rejectionReason,
  });

  let assignedServiceCenterIdUpdate;
  if (claim.status === CLAIM_STATUSES.ON_HOLD && decision === CLAIM_STATUSES.REJECTED) {
    const orphanedSr = await serviceRequestRepository.findActiveByClaimId(claim.id);
    if (orphanedSr) {
      await serviceRequestRepository.updateById(orphanedSr.id, {
        assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.CANCELLED,
        repairStatus: SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED,
        declineReason: rejectionReason,
      });
      assignedServiceCenterIdUpdate = null;
    }
  }

  const previousStatus = claim.status;
  const reviewDecision = {
    decision,
    decidedBy: actor.id,
    decidedByName: actor.fullName,
    decidedAt: new Date(),
    note: note || '',
  };

  const claimPatch = {
    status: decision,
    reviewDecision,
    rejectionReason: decision === CLAIM_STATUSES.REJECTED ? rejectionReason : '',
  };
  if (assignedServiceCenterIdUpdate !== undefined) {
    claimPatch.assignedServiceCenterId = assignedServiceCenterIdUpdate;
  }
  const updated = await claimRepository.updateById(claim.id, claimPatch);

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant?.businessId || null,
    activityType: decision === CLAIM_STATUSES.APPROVED ? 'CLAIM_APPROVED' : 'CLAIM_REJECTED',
    previousStatus,
    newStatus: decision,
    description:
      decision === CLAIM_STATUSES.APPROVED
        ? `Claim ${claim.claimNumber} approved.${note ? ` Note: ${note}` : ''}`
        : `Claim ${claim.claimNumber} rejected. Reason: ${rejectionReason}`,
    metadata: { decision, note, rejectionReason },
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: claim.manufacturerId,
    type:
      decision === CLAIM_STATUSES.APPROVED
        ? NOTIFICATION_TYPES.CLAIM_APPROVED
        : NOTIFICATION_TYPES.CLAIM_REJECTED,
    title: `Claim ${claim.claimNumber} ${decision.toLowerCase()}`,
    message:
      decision === CLAIM_STATUSES.APPROVED
        ? `Your claim ${claim.claimNumber} has been approved.`
        : `Your claim ${claim.claimNumber} was rejected: ${rejectionReason}`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(updated);
}

async function requestInformation(actor, tenant, claimId, { message, requiredItems }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }

  await assertCanReviewClaim(actor, tenant, claim);

  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: CLAIM_STATUSES.MORE_INFO_REQUIRED,
    actorRole: actor.role,
  });

  const previousStatus = claim.status;
  const entry = {
    id: `req_${crypto.randomBytes(6).toString('hex')}`,
    requestedBy: actor.id,
    requestedByName: actor.fullName,
    message,
    requiredItems,
    requestedAt: new Date(),
    response: null,
  };

  const updated = await claimRepository.updateById(claim.id, {
    status: CLAIM_STATUSES.MORE_INFO_REQUIRED,
    infoRequests: [...(claim.infoRequests || []), entry],
  });

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant?.businessId || null,
    activityType: 'ADDITIONAL_INFO_REQUESTED',
    previousStatus,
    newStatus: CLAIM_STATUSES.MORE_INFO_REQUIRED,
    description: `Additional information requested: ${message}`,
    metadata: { requiredItems },
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.INFO_REQUESTED,
    title: `Action needed on claim ${claim.claimNumber}`,
    message,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(updated);
}

async function respondToInformationRequest(actor, claimId, { message, evidenceIds }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }
  if (claim.customerId !== actor.id) {
    throw new ForbiddenError('Only the owning customer can respond to information requests');
  }
  if (claim.status !== CLAIM_STATUSES.MORE_INFO_REQUIRED) {
    throw new ValidationError('Claim is not currently awaiting additional information', [
      { field: 'status', message: `Current claim status is ${claim.status}` },
    ], 422);
  }

  const newEvidenceIds = await validateAndLinkEvidence(actor.id, evidenceIds, claim.id);

  // Preserve all previous requests; attach response to the latest unanswered request
  const nextRequests = (claim.infoRequests || []).map((r) => ({ ...r }));
  const targetReq = [...nextRequests].reverse().find((r) => !r.response);
  const responseRecord = {
    respondedBy: actor.id,
    respondedByName: actor.fullName,
    message,
    evidenceIds: newEvidenceIds,
    respondedAt: new Date(),
  };

  if (targetReq) {
    targetReq.response = responseRecord;
  } else {
    nextRequests.push({
      id: `resp_${crypto.randomBytes(6).toString('hex')}`,
      message: 'Customer submitted supplemental details',
      requiredItems: [],
      requestedAt: new Date(),
      response: responseRecord,
    });
  }

  const combinedEvidence = Array.from(new Set([...(claim.evidence || []), ...newEvidenceIds]));
  const previousStatus = claim.status;

  const updated = await claimRepository.updateById(claim.id, {
    status: CLAIM_STATUSES.UNDER_REVIEW,
    infoRequests: nextRequests,
    evidence: combinedEvidence,
  });

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    activityType: 'CUSTOMER_RESPONDED',
    previousStatus,
    newStatus: CLAIM_STATUSES.UNDER_REVIEW,
    description: `Customer responded to information request: ${message}`,
    metadata: { addedEvidenceCount: newEvidenceIds.length },
  });

  await notificationService.notifyBusinessMembers({
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.CUSTOMER_RESPONDED,
    title: `Customer responded on ${claim.claimNumber}`,
    message: `Additional information has been submitted and claim ${claim.claimNumber} returned to Under Review.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(updated);
}

async function cancelClaim(actor, claimId, { reason }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }
  if (claim.customerId !== actor.id) {
    throw new ForbiddenError('You can only cancel your own claims');
  }

  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: CLAIM_STATUSES.CANCELLED,
    actorRole: actor.role,
    reason,
  });

  const previousStatus = claim.status;
  const orphanedSr =
    previousStatus === CLAIM_STATUSES.ON_HOLD
      ? await serviceRequestRepository.findActiveByClaimId(claim.id)
      : null;
  if (orphanedSr) {
    throw new ValidationError('Claims with an active service center assignment cannot be cancelled directly', [
      { field: 'status', message: 'An active service assignment already exists for this claim' },
    ], 422);
  }
  const updated = await claimRepository.updateById(claim.id, {
    status: CLAIM_STATUSES.CANCELLED,
    cancellationInfo: {
      cancelledBy: actor.id,
      reason,
      cancelledAt: new Date(),
    },
  });

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    activityType: 'CLAIM_CANCELLED',
    previousStatus,
    newStatus: CLAIM_STATUSES.CANCELLED,
    description: `Claim cancelled by customer. Reason: ${reason}`,
    metadata: { reason },
  });

  await notificationService.notifyBusinessMembers({
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.CLAIM_STATUS_CHANGED,
    title: `Claim ${claim.claimNumber} cancelled`,
    message: `Customer cancelled claim ${claim.claimNumber}. Reason: ${reason}`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichClaim(updated);
}

async function getClaimActivities(actor, tenant, claimId) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }
  await assertClaimAccess(actor, tenant, claim);
  return claimActivityService.listClaimTimeline(claim.id);
}

module.exports = {
  submitClaim,
  listClaims,
  getClaimById,
  updateClaimStatus,
  reviewClaim,
  requestInformation,
  respondToInformationRequest,
  cancelClaim,
  getClaimActivities,
  enrichClaim,
  assertClaimAccess,
  validateAndLinkEvidence,
};
