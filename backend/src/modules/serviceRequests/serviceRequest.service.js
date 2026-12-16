const {
  ROLES,
  BUSINESS_TYPES,
  BUSINESS_STATUSES,
  CLAIM_STATUSES,
  RELATIONSHIP_TYPES,
  RELATIONSHIP_STATUSES,
  SERVICE_ASSIGNMENT_STATUSES,
  SERVICE_REPAIR_STATUSES,
  NOTIFICATION_TYPES,
} = require('../../config/constants');
const {
  serviceRequestRepository,
  claimRepository,
  businessRepository,
  relationshipRepository,
  registrationRepository,
  productRepository,
  invoiceRepository,
} = require('../../repositories');
const { validateClaimTransition } = require('../claims/claimTransition.service');
const claimActivityService = require('../claimActivities/claimActivity.service');
const notificationService = require('../notifications/notification.service');
const { sanitizeBusiness, sanitizeInvoice, sanitizeProduct } = require('../../utils/sanitize');
const {
  ValidationError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} = require('../../utils/AppError');

const ALLOWED_SERVICE_TRANSITIONS = Object.freeze({
  [SERVICE_REPAIR_STATUSES.ASSIGNED]: [
    SERVICE_REPAIR_STATUSES.ACCEPTED,
    SERVICE_REPAIR_STATUSES.INSPECTION_PENDING,
    SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED,
  ],
  [SERVICE_REPAIR_STATUSES.ACCEPTED]: [
    SERVICE_REPAIR_STATUSES.INSPECTION_PENDING,
    SERVICE_REPAIR_STATUSES.INSPECTION_IN_PROGRESS,
    SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED,
  ],
  [SERVICE_REPAIR_STATUSES.INSPECTION_PENDING]: [
    SERVICE_REPAIR_STATUSES.INSPECTION_IN_PROGRESS,
    SERVICE_REPAIR_STATUSES.AWAITING_PARTS,
    SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
  ],
  [SERVICE_REPAIR_STATUSES.INSPECTION_IN_PROGRESS]: [
    SERVICE_REPAIR_STATUSES.AWAITING_PARTS,
    SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
    SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
    SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
    SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
  ],
  [SERVICE_REPAIR_STATUSES.AWAITING_PARTS]: [
    SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
    SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
    SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
    SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
  ],
  [SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS]: [
    SERVICE_REPAIR_STATUSES.AWAITING_PARTS,
    SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
    SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
    SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
  ],
  [SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED]: [],
  [SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED]: [],
  [SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR]: [],
  [SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED]: [],
});

async function enrichServiceRequest(sr) {
  if (!sr) return null;
  const [claim, manufacturer, serviceCenter] = await Promise.all([
    claimRepository.findById(sr.claimId),
    businessRepository.findById(sr.manufacturerId),
    businessRepository.findById(sr.serviceCenterId),
  ]);

  let product = null;
  let registration = null;
  let evidenceDocs = [];
  if (claim) {
    registration = await registrationRepository.findById(claim.registeredProductId);
    if (registration) {
      product = await productRepository.findById(registration.productId);
    }
    const allEvIds = Array.from(
      new Set([
        ...(claim.evidence || []),
        ...(sr.inspectionDetails?.supportingEvidenceIds || []),
        ...(sr.serviceReport?.supportingEvidenceIds || []),
      ])
    );
    if (allEvIds.length > 0) {
      evidenceDocs = await invoiceRepository.findByIds(allEvIds);
    }
  }

  return {
    ...sr,
    manufacturer: manufacturer ? sanitizeBusiness(manufacturer) : null,
    serviceCenter: serviceCenter ? sanitizeBusiness(serviceCenter) : null,
    claim: claim
      ? {
          id: claim.id,
          claimNumber: claim.claimNumber,
          issueCategory: claim.issueCategory,
          description: claim.description,
          issueDate: claim.issueDate,
          status: claim.status,
          preferredServiceMethod: claim.preferredServiceMethod,
        }
      : null,
    product: product ? sanitizeProduct(product) : null,
    serialNumber: registration?.serialNumber || null,
    evidence: evidenceDocs.map(sanitizeInvoice),
  };
}

async function linkSupportingEvidence(actorId, claim, evidenceIds = [], serviceRequestId) {
  if (!Array.isArray(evidenceIds) || evidenceIds.length === 0) return [];
  const valid = [];
  for (const fileId of evidenceIds) {
    const doc = await invoiceRepository.findById(fileId);
    if (!doc) {
      throw new ValidationError(`Evidence document ${fileId} not found`, [
        { field: 'supportingEvidenceIds', message: `Evidence ${fileId} does not exist` },
      ], 422);
    }
    if (doc.uploadedBy !== actorId) {
      throw new ForbiddenError('Cannot attach evidence uploaded by another user');
    }
    if (doc.registeredProductId) {
      throw new ValidationError('Registration invoices cannot be linked as service evidence', [
        { field: 'supportingEvidenceIds', message: 'Upload dedicated service evidence files' },
      ], 422);
    }
    if (doc.claimId && doc.claimId !== claim.id) {
      throw new ConflictError('Supporting evidence is already linked to another claim');
    }
    await invoiceRepository.updateById(doc.id, {
      claimId: claim.id,
      serviceRequestId,
    });
    valid.push(doc.id);
  }
  return valid;
}

async function assignServiceCenter(actor, tenant, claimId, { serviceCenterId, note }) {
  const claim = await claimRepository.findById(claimId);
  if (!claim) {
    throw new NotFoundError('Claim not found');
  }
  if (claim.manufacturerId !== tenant?.businessId) {
    throw new ForbiddenError('You can only assign service centers for your own manufacturer claims');
  }

  // BR-08: Only approved claims may be assigned
  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: CLAIM_STATUSES.SERVICE_ASSIGNED,
    actorRole: actor.role,
    isServiceWorkflow: true,
  });

  const existingActive = await serviceRequestRepository.findActiveByClaimId(claim.id);
  if (existingActive) {
    throw new ConflictError('An active service center assignment already exists for this claim');
  }

  const sc = await businessRepository.findById(serviceCenterId);
  if (!sc || sc.businessType !== BUSINESS_TYPES.SERVICE_CENTER) {
    throw new ValidationError('Invalid service center', [
      { field: 'serviceCenterId', message: 'Selected business is not a Service Center' },
    ], 422);
  }
  if (sc.status !== BUSINESS_STATUSES.ACTIVE) {
    throw new ValidationError('Selected service center is not active', [
      { field: 'serviceCenterId', message: `Service center status is ${sc.status}` },
    ], 422);
  }

  const rel = await relationshipRepository.findExisting(
    claim.manufacturerId,
    serviceCenterId,
    RELATIONSHIP_TYPES.MANUFACTURER_TO_SERVICE_CENTER
  );
  if (!rel || rel.status !== RELATIONSHIP_STATUSES.ACTIVE) {
    throw new ForbiddenError(
      'Service center is not authorized under an active Manufacturer-ServiceCenter relationship'
    );
  }

  const sr = await serviceRequestRepository.create({
    claimId: claim.id,
    manufacturerId: claim.manufacturerId,
    serviceCenterId,
    assignedBy: actor.id,
    assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.ASSIGNED,
    repairStatus: SERVICE_REPAIR_STATUSES.ASSIGNED,
  });

  const previousStatus = claim.status;
  await claimRepository.updateById(claim.id, {
    status: CLAIM_STATUSES.SERVICE_ASSIGNED,
    assignedServiceCenterId: serviceCenterId,
  });

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant.businessId,
    activityType: 'SERVICE_CENTER_ASSIGNED',
    previousStatus,
    newStatus: CLAIM_STATUSES.SERVICE_ASSIGNED,
    description: `Assigned to authorized service center ${sc.name}.${note ? ` Note: ${note}` : ''}`,
    metadata: { serviceCenterId, serviceCenterName: sc.name, serviceRequestId: sr.id },
  });

  await notificationService.notifyBusinessMembers({
    businessId: serviceCenterId,
    type: NOTIFICATION_TYPES.SERVICE_ASSIGNED,
    title: `New service assignment: ${claim.claimNumber}`,
    message: `You have been assigned claim ${claim.claimNumber} for inspection and repair.`,
    relatedEntityType: 'ServiceRequest',
    relatedEntityId: sr.id,
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: claim.manufacturerId,
    type: NOTIFICATION_TYPES.SERVICE_ASSIGNED,
    title: `Service center assigned for ${claim.claimNumber}`,
    message: `${sc.name} has been assigned to handle your warranty claim.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(sr);
}

async function listServiceRequests(actor, tenant, query) {
  const filters = { ...query };

  if (actor.role === ROLES.SERVICE_CENTER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active service center workspace is required');
    }
    filters.serviceCenterId = tenant.businessId;
  } else if (actor.role === ROLES.MANUFACTURER) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active manufacturer workspace is required');
    }
    filters.manufacturerId = tenant.businessId;
  } else if (actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Insufficient permissions to view service requests');
  }

  const result = await serviceRequestRepository.list(filters);
  const serviceRequests = [];
  for (const sr of result.items) {
    serviceRequests.push(await enrichServiceRequest(sr));
  }

  return {
    serviceRequests,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function assertServiceRequestAccess(actor, tenant, sr) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (actor.role === ROLES.SERVICE_CENTER && sr.serviceCenterId === tenant?.businessId) return;
  if (actor.role === ROLES.MANUFACTURER && sr.manufacturerId === tenant?.businessId) return;
  throw new ForbiddenError('You do not have access to this service request');
}

async function getServiceRequestById(actor, tenant, id) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  await assertServiceRequestAccess(actor, tenant, sr);
  return enrichServiceRequest(sr);
}

async function acceptAssignment(actor, tenant, id) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  if (sr.serviceCenterId !== tenant?.businessId) {
    throw new ForbiddenError('You can only accept assignments belonging to your service center');
  }
  if (sr.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.ASSIGNED) {
    throw new ValidationError(`Assignment cannot be accepted from status "${sr.assignmentStatus}"`, [
      { field: 'assignmentStatus', message: `Assignment is currently ${sr.assignmentStatus}` },
    ], 422);
  }

  const updated = await serviceRequestRepository.updateById(sr.id, {
    assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.ACCEPTED,
    repairStatus: SERVICE_REPAIR_STATUSES.INSPECTION_PENDING,
    acceptedAt: new Date(),
  });

  const claim = await claimRepository.findById(sr.claimId);
  await claimActivityService.recordActivity({
    claimId: sr.claimId,
    actor,
    businessId: tenant.businessId,
    activityType: 'SERVICE_ASSIGNMENT_ACCEPTED',
    previousStatus: claim.status,
    newStatus: claim.status,
    description: `${tenant.business.name} accepted service assignment.`,
    metadata: { serviceRequestId: sr.id },
  });

  await notificationService.notifyBusinessMembers({
    businessId: sr.manufacturerId,
    type: NOTIFICATION_TYPES.SERVICE_ACCEPTED,
    title: `Assignment accepted for ${claim.claimNumber}`,
    message: `${tenant.business.name} accepted the service assignment and inspection is pending.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: sr.serviceCenterId,
    type: NOTIFICATION_TYPES.SERVICE_ACCEPTED,
    title: `Service center accepted ${claim.claimNumber}`,
    message: `${tenant.business.name} has accepted your claim for inspection.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(updated);
}

async function declineAssignment(actor, tenant, id, { reason }) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  if (sr.serviceCenterId !== tenant?.businessId) {
    throw new ForbiddenError('You can only decline assignments belonging to your service center');
  }
  if (sr.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.ASSIGNED) {
    throw new ValidationError(`Assignment cannot be declined from status "${sr.assignmentStatus}"`, [
      { field: 'assignmentStatus', message: `Assignment is currently ${sr.assignmentStatus}` },
    ], 422);
  }

  const claim = await claimRepository.findById(sr.claimId);
  if (!claim) {
    throw new NotFoundError('Parent claim not found');
  }

  validateClaimTransition({
    currentStatus: claim.status,
    nextStatus: CLAIM_STATUSES.APPROVED,
    actorRole: actor.role,
    isServiceWorkflow: true,
  });

  const previousStatus = claim.status;
  const { serviceRequest: updated } = await serviceRequestRepository.updatePairedClaimState({
    serviceRequestId: sr.id,
    serviceRequestUpdates: {
      assignmentStatus: SERVICE_ASSIGNMENT_STATUSES.DECLINED,
      repairStatus: SERVICE_REPAIR_STATUSES.ASSIGNMENT_CANCELLED,
      declineReason: reason,
    },
    claimId: claim.id,
    claimUpdates: {
      status: CLAIM_STATUSES.APPROVED,
      assignedServiceCenterId: null,
    },
  });

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant.businessId,
    activityType: 'SERVICE_ASSIGNMENT_DECLINED',
    previousStatus,
    newStatus: CLAIM_STATUSES.APPROVED,
    description: `${tenant.business.name} declined service assignment. Reason: ${reason}`,
    metadata: { serviceRequestId: sr.id, reason },
  });

  await notificationService.notifyBusinessMembers({
    businessId: sr.manufacturerId,
    type: NOTIFICATION_TYPES.SERVICE_DECLINED,
    title: `Assignment declined for ${claim.claimNumber}`,
    message: `${tenant.business.name} declined assignment (${reason}). Claim returned to Approved for reassignment.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(updated);
}

async function submitInspection(actor, tenant, id, payload) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  if (sr.serviceCenterId !== tenant?.businessId) {
    throw new ForbiddenError('You can only inspect assignments belonging to your service center');
  }
  if (sr.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.ACCEPTED) {
    throw new ValidationError('Assignment must be accepted before submitting an inspection', [
      { field: 'assignmentStatus', message: `Current assignment status is ${sr.assignmentStatus}` },
    ], 422);
  }

  const claim = await claimRepository.findById(sr.claimId);
  if (!claim) {
    throw new NotFoundError('Parent claim not found');
  }
  if (claim.status === CLAIM_STATUSES.ON_HOLD) {
    throw new ValidationError('Cannot record inspection while claim is On Hold', [
      { field: 'claimStatus', message: 'Wait until the manufacturer resumes claim review' },
    ], 422);
  }
  if (![CLAIM_STATUSES.SERVICE_ASSIGNED, CLAIM_STATUSES.INSPECTION_IN_PROGRESS].includes(claim.status)) {
    throw new ValidationError(`Cannot record inspection while claim is "${claim.status}"`, [
      { field: 'claimStatus', message: `Claim status ${claim.status} does not accept new inspections` },
    ], 422);
  }
  if (claim.status === CLAIM_STATUSES.SERVICE_ASSIGNED) {
    validateClaimTransition({
      currentStatus: claim.status,
      nextStatus: CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
      actorRole: actor.role,
      isServiceWorkflow: true,
    });
  }

  const evidenceIds = await linkSupportingEvidence(
    actor.id,
    claim,
    payload.supportingEvidenceIds,
    sr.id
  );

  const updated = await serviceRequestRepository.updateById(sr.id, {
    inspectionDetails: {
      inspectionDate: payload.inspectionDate,
      productCondition: payload.productCondition,
      findings: payload.findings,
      supportingEvidenceIds: evidenceIds,
      recordedBy: actor.id,
      recordedAt: new Date(),
    },
    diagnosis: payload.diagnosis,
    repairStatus: SERVICE_REPAIR_STATUSES.INSPECTION_IN_PROGRESS,
  });

  const previousStatus = claim.status;
  if (claim.status === CLAIM_STATUSES.SERVICE_ASSIGNED) {
    await claimRepository.updateById(claim.id, {
      status: CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
    });
  }

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant.businessId,
    activityType: 'INSPECTION_RECORDED',
    previousStatus,
    newStatus: CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
    description: `Inspection recorded: ${payload.diagnosis} (${payload.productCondition}).`,
    metadata: { serviceRequestId: sr.id, diagnosis: payload.diagnosis },
  });

  await notificationService.notifyBusinessMembers({
    businessId: sr.manufacturerId,
    type: NOTIFICATION_TYPES.INSPECTION_UPDATED,
    title: `Inspection recorded for ${claim.claimNumber}`,
    message: `${tenant.business.name} recorded diagnosis: ${payload.diagnosis}.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: sr.serviceCenterId,
    type: NOTIFICATION_TYPES.INSPECTION_UPDATED,
    title: `Inspection update for ${claim.claimNumber}`,
    message: `Your product is undergoing inspection at ${tenant.business.name}.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(updated);
}

async function updateRepairStatus(actor, tenant, id, { repairStatus, repairDetails, partsUsed, note }) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  if (sr.serviceCenterId !== tenant?.businessId) {
    throw new ForbiddenError('You can only update repairs belonging to your service center');
  }
  if (sr.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.ACCEPTED) {
    throw new ValidationError('Assignment must be accepted before updating repair status', [
      { field: 'assignmentStatus', message: `Current assignment status is ${sr.assignmentStatus}` },
    ], 422);
  }

  const allowedNext = ALLOWED_SERVICE_TRANSITIONS[sr.repairStatus] || [];
  if (!allowedNext.includes(repairStatus)) {
    throw new ValidationError(
      `Invalid service repair status transition from "${sr.repairStatus}" to "${repairStatus}"`,
      [{ field: 'repairStatus', message: `Cannot transition from ${sr.repairStatus} to ${repairStatus}` }],
      422
    );
  }

  const claim = await claimRepository.findById(sr.claimId);
  if (!claim) {
    throw new NotFoundError('Parent claim not found');
  }
  if (claim.status === CLAIM_STATUSES.ON_HOLD) {
    throw new ValidationError('Cannot update repair status while claim is On Hold', [
      { field: 'claimStatus', message: 'Wait until the manufacturer resumes claim review' },
    ], 422);
  }
  if (
    ![
      CLAIM_STATUSES.SERVICE_ASSIGNED,
      CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
      CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    ].includes(claim.status)
  ) {
    throw new ValidationError(`Cannot update repair status while claim is "${claim.status}"`, [
      { field: 'claimStatus', message: `Claim status ${claim.status} cannot accept repair updates` },
    ], 422);
  }

  const previousStatus = claim.status;
  let nextClaimStatus = claim.status;
  const shouldMoveClaimToRepair =
    [
      SERVICE_REPAIR_STATUSES.AWAITING_PARTS,
      SERVICE_REPAIR_STATUSES.REPAIR_IN_PROGRESS,
      SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
      SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
      SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
    ].includes(repairStatus) &&
    [CLAIM_STATUSES.SERVICE_ASSIGNED, CLAIM_STATUSES.INSPECTION_IN_PROGRESS].includes(claim.status);

  if (shouldMoveClaimToRepair) {
    nextClaimStatus = CLAIM_STATUSES.REPAIR_IN_PROGRESS;
    validateClaimTransition({
      currentStatus: claim.status,
      nextStatus: nextClaimStatus,
      actorRole: actor.role,
      isServiceWorkflow: true,
    });
  }

  const updated = await serviceRequestRepository.updateById(sr.id, {
    repairStatus,
    repairDetails: repairDetails || sr.repairDetails,
    partsUsed: partsUsed && partsUsed.length > 0 ? partsUsed : sr.partsUsed,
  });

  if (shouldMoveClaimToRepair) {
    await claimRepository.updateById(claim.id, { status: nextClaimStatus });
  }

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant.businessId,
    activityType: 'REPAIR_STATUS_UPDATED',
    previousStatus,
    newStatus: nextClaimStatus,
    description: `Repair status updated to ${repairStatus}.${note ? ` ${note}` : ''}`,
    metadata: { repairStatus, partsUsed },
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: sr.serviceCenterId,
    type: NOTIFICATION_TYPES.REPAIR_STATUS_CHANGED,
    title: `Repair progress on ${claim.claimNumber}`,
    message: `Service status is now ${repairStatus}.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  await notificationService.notifyBusinessMembers({
    businessId: sr.manufacturerId,
    type: NOTIFICATION_TYPES.REPAIR_STATUS_CHANGED,
    title: `Repair update: ${claim.claimNumber}`,
    message: `${tenant.business.name} updated repair status to ${repairStatus}.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(updated);
}

async function submitFinalReport(actor, tenant, id, { resolutionType, summary, partsUsed, supportingEvidenceIds }) {
  const sr = await serviceRequestRepository.findById(id);
  if (!sr) {
    throw new NotFoundError('Service request not found');
  }
  if (sr.serviceCenterId !== tenant?.businessId) {
    throw new ForbiddenError('You can only submit reports for your own assigned requests');
  }
  if (sr.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.ACCEPTED) {
    throw new ValidationError('Assignment must be accepted before submitting a final report', [
      { field: 'assignmentStatus', message: `Current assignment status is ${sr.assignmentStatus}` },
    ], 422);
  }
  if (sr.serviceReport) {
    throw new ConflictError('Final service report has already been submitted');
  }

  const claim = await claimRepository.findById(sr.claimId);
  if (!claim) {
    throw new NotFoundError('Parent claim not found');
  }
  if (claim.status === CLAIM_STATUSES.ON_HOLD) {
    throw new ValidationError('Cannot submit final service report while claim is On Hold', [
      { field: 'claimStatus', message: 'Wait until the manufacturer resumes claim review' },
    ], 422);
  }
  if (
    ![
      CLAIM_STATUSES.SERVICE_ASSIGNED,
      CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
      CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    ].includes(claim.status)
  ) {
    throw new ValidationError(`Cannot submit final report while claim is "${claim.status}"`, [
      { field: 'claimStatus', message: `Claim status ${claim.status} does not accept final service reports` },
    ], 422);
  }

  const previousStatus = claim.status;
  const shouldMoveClaimToRepair = [
    CLAIM_STATUSES.SERVICE_ASSIGNED,
    CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
  ].includes(claim.status);

  if (shouldMoveClaimToRepair) {
    validateClaimTransition({
      currentStatus: claim.status,
      nextStatus: CLAIM_STATUSES.REPAIR_IN_PROGRESS,
      actorRole: actor.role,
      isServiceWorkflow: true,
    });
  }

  const evidenceIds = await linkSupportingEvidence(
    actor.id,
    claim,
    supportingEvidenceIds,
    sr.id
  );

  const mappedRepairStatus =
    resolutionType === 'Replacement Recommended'
      ? SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED
      : resolutionType === 'Unable to Repair'
        ? SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR
        : SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED;

  const updated = await serviceRequestRepository.updateById(sr.id, {
    repairStatus: mappedRepairStatus,
    resolutionType,
    partsUsed: partsUsed && partsUsed.length > 0 ? partsUsed : sr.partsUsed,
    serviceReport: {
      summary,
      resolutionType,
      supportingEvidenceIds: evidenceIds,
      submittedBy: actor.id,
      submittedAt: new Date(),
    },
    awaitingManufacturerConfirmation: true,
    completedAt: new Date(),
  });

  if (shouldMoveClaimToRepair) {
    await claimRepository.updateById(claim.id, {
      status: CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    });
  }

  await claimActivityService.recordActivity({
    claimId: claim.id,
    actor,
    businessId: tenant.businessId,
    activityType: 'SERVICE_REPORT_SUBMITTED',
    previousStatus,
    newStatus: shouldMoveClaimToRepair ? CLAIM_STATUSES.REPAIR_IN_PROGRESS : claim.status,
    description: `Final service report submitted (${resolutionType}): ${summary}`,
    metadata: { resolutionType, serviceRequestId: sr.id },
  });

  await notificationService.notifyBusinessMembers({
    businessId: sr.manufacturerId,
    type: NOTIFICATION_TYPES.SERVICE_REPORT_SUBMITTED,
    title: `Final service report ready: ${claim.claimNumber}`,
    message: `${tenant.business.name} submitted final report (${resolutionType}). Confirmation required to mark claim Resolved.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  await notificationService.notifyUser({
    userId: claim.customerId,
    businessId: sr.serviceCenterId,
    type: NOTIFICATION_TYPES.SERVICE_REPORT_SUBMITTED,
    title: `Service report submitted for ${claim.claimNumber}`,
    message: `${tenant.business.name} completed service work (${resolutionType}); awaiting manufacturer confirmation.`,
    relatedEntityType: 'Claim',
    relatedEntityId: claim.id,
  });

  return enrichServiceRequest(updated);
}

module.exports = {
  assignServiceCenter,
  listServiceRequests,
  getServiceRequestById,
  acceptAssignment,
  declineAssignment,
  submitInspection,
  updateRepairStatus,
  submitFinalReport,
};
