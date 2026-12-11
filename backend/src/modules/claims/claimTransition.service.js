const { CLAIM_STATUSES, ROLES } = require('../../config/constants');
const { ValidationError, ForbiddenError } = require('../../utils/AppError');

const SERVICE_WORKFLOW_ONLY_STATUSES = Object.freeze([
  CLAIM_STATUSES.SERVICE_ASSIGNED,
  CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
  CLAIM_STATUSES.REPAIR_IN_PROGRESS,
]);

const ALLOWED_CLAIM_TRANSITIONS = Object.freeze({
  [CLAIM_STATUSES.SUBMITTED]: [
    CLAIM_STATUSES.UNDER_REVIEW,
    CLAIM_STATUSES.MORE_INFO_REQUIRED,
    CLAIM_STATUSES.APPROVED,
    CLAIM_STATUSES.REJECTED,
    CLAIM_STATUSES.ON_HOLD,
    CLAIM_STATUSES.CANCELLED,
  ],
  [CLAIM_STATUSES.UNDER_REVIEW]: [
    CLAIM_STATUSES.MORE_INFO_REQUIRED,
    CLAIM_STATUSES.APPROVED,
    CLAIM_STATUSES.REJECTED,
    CLAIM_STATUSES.ON_HOLD,
    CLAIM_STATUSES.CANCELLED,
  ],
  [CLAIM_STATUSES.MORE_INFO_REQUIRED]: [
    CLAIM_STATUSES.UNDER_REVIEW,
    CLAIM_STATUSES.REJECTED,
    CLAIM_STATUSES.ON_HOLD,
    CLAIM_STATUSES.CANCELLED,
  ],
  [CLAIM_STATUSES.ON_HOLD]: [
    CLAIM_STATUSES.UNDER_REVIEW,
    CLAIM_STATUSES.MORE_INFO_REQUIRED,
    CLAIM_STATUSES.APPROVED,
    CLAIM_STATUSES.REJECTED,
    CLAIM_STATUSES.CANCELLED,
  ],
  [CLAIM_STATUSES.APPROVED]: [
    CLAIM_STATUSES.SERVICE_ASSIGNED,
    CLAIM_STATUSES.REJECTED,
    CLAIM_STATUSES.ON_HOLD,
  ],
  [CLAIM_STATUSES.SERVICE_ASSIGNED]: [
    CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
    CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    CLAIM_STATUSES.APPROVED, // Only via serviceRequest.declineAssignment (isServiceWorkflow=true)
    CLAIM_STATUSES.ON_HOLD,
  ],
  [CLAIM_STATUSES.INSPECTION_IN_PROGRESS]: [
    CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    CLAIM_STATUSES.RESOLVED,
    CLAIM_STATUSES.ON_HOLD,
  ],
  [CLAIM_STATUSES.REPAIR_IN_PROGRESS]: [
    CLAIM_STATUSES.RESOLVED,
    CLAIM_STATUSES.ON_HOLD,
  ],
  [CLAIM_STATUSES.RESOLVED]: [CLAIM_STATUSES.CLOSED],
  [CLAIM_STATUSES.CLOSED]: [],
  [CLAIM_STATUSES.REJECTED]: [],
  [CLAIM_STATUSES.CANCELLED]: [],
});

const CUSTOMER_CANCELLABLE_STATUSES = Object.freeze([
  CLAIM_STATUSES.SUBMITTED,
  CLAIM_STATUSES.UNDER_REVIEW,
  CLAIM_STATUSES.MORE_INFO_REQUIRED,
  CLAIM_STATUSES.ON_HOLD,
]);

function validateClaimTransition({
  currentStatus,
  nextStatus,
  actorRole,
  reason = '',
  isServiceWorkflow = false,
}) {
  if (currentStatus === nextStatus) {
    throw new ValidationError(
      `Claim is already in status "${currentStatus}"`,
      [{ field: 'status', message: `Claim is already ${currentStatus}` }],
      422
    );
  }

  // Service centers cannot modify claim decisions directly outside service operations
  if (actorRole === ROLES.SERVICE_CENTER && !isServiceWorkflow) {
    throw new ForbiddenError('Service centers cannot modify claim decisions directly');
  }

  if (
    actorRole === ROLES.SERVICE_CENTER &&
    ![
      CLAIM_STATUSES.APPROVED,
      CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
      CLAIM_STATUSES.REPAIR_IN_PROGRESS,
    ].includes(nextStatus)
  ) {
    throw new ForbiddenError('Service centers cannot perform this claim status transition');
  }

  // Service workflow statuses can only be entered through dedicated service-request operations
  if (!isServiceWorkflow && SERVICE_WORKFLOW_ONLY_STATUSES.includes(nextStatus)) {
    throw new ValidationError(
      `Status "${nextStatus}" can only be set through dedicated service assignment, inspection, or repair endpoints`,
      [
        {
          field: 'status',
          message: `Direct generic transition to "${nextStatus}" is not permitted`,
        },
      ],
      422
    );
  }

  // Returning from Service Assigned -> Approved is only allowed when an assigned service center declines
  if (
    !isServiceWorkflow &&
    currentStatus === CLAIM_STATUSES.SERVICE_ASSIGNED &&
    nextStatus === CLAIM_STATUSES.APPROVED
  ) {
    throw new ValidationError(
      'Assigned claims can only return to Approved when the service center declines the assignment',
      [
        {
          field: 'status',
          message: 'Use the service-request decline workflow instead of generic status update',
        },
      ],
      422
    );
  }

  const allowedTargets = ALLOWED_CLAIM_TRANSITIONS[currentStatus] || [];
  if (!allowedTargets.includes(nextStatus)) {
    throw new ValidationError(
      `Invalid claim status transition from "${currentStatus}" to "${nextStatus}"`,
      [
        {
          field: 'status',
          message: `Transition from ${currentStatus} to ${nextStatus} is not permitted`,
        },
      ],
      422
    );
  }

  if (nextStatus === CLAIM_STATUSES.REJECTED && !String(reason || '').trim()) {
    throw new ValidationError(
      'A rejection reason is required',
      [{ field: 'rejectionReason', message: 'Rejection reason is mandatory' }],
      422
    );
  }

  if (nextStatus === CLAIM_STATUSES.CANCELLED) {
    if (actorRole === ROLES.CUSTOMER && !CUSTOMER_CANCELLABLE_STATUSES.includes(currentStatus)) {
      throw new ValidationError(
        `Claims in "${currentStatus}" status cannot be cancelled by the customer`,
        [
          {
            field: 'status',
            message: 'Cancellation is not allowed once claim is approved or in active service',
          },
        ],
        422
      );
    }
  }
}

module.exports = {
  ALLOWED_CLAIM_TRANSITIONS,
  CUSTOMER_CANCELLABLE_STATUSES,
  SERVICE_WORKFLOW_ONLY_STATUSES,
  validateClaimTransition,
};
