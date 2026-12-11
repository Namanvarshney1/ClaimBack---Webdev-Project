const userRepository = require('./memory/user.repository');
const businessRepository = require('./memory/business.repository');
const membershipRepository = require('./memory/membership.repository');
const relationshipRepository = require('./memory/relationship.repository');
const invitationRepository = require('./memory/invitation.repository');
const tokenRepository = require('./memory/token.repository');
const productRepository = require('./memory/product.repository');
const warrantyPolicyRepository = require('./memory/warrantyPolicy.repository');
const registrationRepository = require('./memory/registration.repository');
const invoiceRepository = require('./memory/invoice.repository');
const claimRepository = require('./memory/claim.repository');
const claimActivityRepository = require('./memory/claimActivity.repository');
const serviceRequestRepository = require('./memory/serviceRequest.repository');
const notificationRepository = require('./memory/notification.repository');
const auditLogRepository = require('./memory/auditLog.repository');
const scheduledJobRepository = require('./memory/scheduledJob.repository');
const reminderLogRepository = require('./memory/reminderLog.repository');

/**
 * Repository registry.
 * Currently bound to the in-memory repository implementations for Parts 1-4.
 * Post-Part 4, swap these exports to Mongoose-backed repositories without
 * changing services or controllers.
 */
module.exports = {
  userRepository,
  businessRepository,
  membershipRepository,
  relationshipRepository,
  invitationRepository,
  tokenRepository,
  productRepository,
  warrantyPolicyRepository,
  registrationRepository,
  invoiceRepository,
  claimRepository,
  claimActivityRepository,
  serviceRequestRepository,
  notificationRepository,
  auditLogRepository,
  scheduledJobRepository,
  reminderLogRepository,
};
