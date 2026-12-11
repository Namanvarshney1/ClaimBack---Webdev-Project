const { userRepository, membershipRepository, businessRepository } = require('../../repositories');
const { ROLES, ACCOUNT_STATUSES } = require('../../config/constants');
const { sanitizeUser, sanitizeMembership } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const { NotFoundError, ForbiddenError, ValidationError } = require('../../utils/AppError');

async function getProfile(userId) {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const rawMemberships = await membershipRepository.findByUserId(userId);
  const memberships = [];
  for (const m of rawMemberships) {
    const biz = await businessRepository.findById(m.businessId);
    memberships.push(sanitizeMembership(m, biz));
  }

  return {
    user: sanitizeUser(user),
    memberships,
  };
}

async function updateProfile(userId, payload) {
  const updates = {};
  if (payload.fullName !== undefined) {
    updates.fullName = payload.fullName.trim();
  }
  if (payload.phone !== undefined) {
    updates.phone = payload.phone.trim();
  }

  const updated = await userRepository.updateById(userId, updates);
  if (!updated) {
    throw new NotFoundError('User not found');
  }

  return sanitizeUser(updated);
}

async function listUsers(query) {
  const result = await userRepository.list(query);
  return {
    users: result.items.map(sanitizeUser),
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getUserById(requester, targetUserId) {
  if (requester.role !== ROLES.SUPER_ADMIN && requester.id !== targetUserId) {
    throw new ForbiddenError('Insufficient permissions to view this user');
  }
  return getProfile(targetUserId);
}

async function updateUserStatus(actor, targetUserId, { accountStatus }) {
  if (actor.id === targetUserId && accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
    throw new ValidationError('You cannot suspend or deactivate your own administrator account', [
      { field: 'accountStatus', message: 'Cannot change your own active administrator status' },
    ], 422);
  }

  const target = await userRepository.findById(targetUserId);
  if (!target) {
    throw new NotFoundError('User not found');
  }

  const previousStatus = target.accountStatus;
  const updated = await userRepository.updateById(targetUserId, { accountStatus });
  await auditLogService.recordAudit({
    actor,
    action: 'USER_STATUS_UPDATED',
    entityType: 'User',
    entityId: targetUserId,
    description: `User account status changed from ${previousStatus} to ${accountStatus}`,
    before: { accountStatus: previousStatus },
    after: { accountStatus },
  });
  return sanitizeUser(updated);
}

module.exports = {
  getProfile,
  updateProfile,
  listUsers,
  getUserById,
  updateUserStatus,
};
