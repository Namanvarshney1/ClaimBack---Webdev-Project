const env = require('../config/env');

if (!['memory', 'mongodb'].includes(env.DATA_STORE)) {
  throw new Error(
    `Unsupported DATA_STORE="${env.DATA_STORE}". Expected "memory" or "mongodb".`
  );
}

if (env.DATA_STORE === 'mongodb' && !env.MONGODB_ENABLED) {
  throw new Error(
    'Invalid configuration: DATA_STORE=mongodb requires MONGODB_ENABLED=true.'
  );
}

const adapterDir = env.DATA_STORE === 'mongodb' ? 'mongo' : 'memory';

const userRepository = require(`./${adapterDir}/user.repository`);
const businessRepository = require(`./${adapterDir}/business.repository`);
const membershipRepository = require(`./${adapterDir}/membership.repository`);
const relationshipRepository = require(`./${adapterDir}/relationship.repository`);
const invitationRepository = require(`./${adapterDir}/invitation.repository`);
const tokenRepository = require(`./${adapterDir}/token.repository`);
const productRepository = require(`./${adapterDir}/product.repository`);
const warrantyPolicyRepository = require(`./${adapterDir}/warrantyPolicy.repository`);
const registrationRepository = require(`./${adapterDir}/registration.repository`);
const invoiceRepository = require(`./${adapterDir}/invoice.repository`);
const claimRepository = require(`./${adapterDir}/claim.repository`);
const claimActivityRepository = require(`./${adapterDir}/claimActivity.repository`);
const serviceRequestRepository = require(`./${adapterDir}/serviceRequest.repository`);
const notificationRepository = require(`./${adapterDir}/notification.repository`);
const auditLogRepository = require(`./${adapterDir}/auditLog.repository`);
const scheduledJobRepository = require(`./${adapterDir}/scheduledJob.repository`);
const reminderLogRepository = require(`./${adapterDir}/reminderLog.repository`);

/**
 * Repository registry.
 * Dynamically selects MongoDB (Mongoose) or in-memory repository adapters
 * based on DATA_STORE ("mongodb" | "memory") without altering services/controllers.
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
