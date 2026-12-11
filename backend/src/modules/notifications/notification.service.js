const {
  notificationRepository,
  membershipRepository,
  userRepository,
} = require('../../repositories');
const { MEMBERSHIP_STATUSES } = require('../../config/constants');
const emailProvider = require('./emailProvider.service');
const auditLogService = require('../auditLogs/auditLog.service');
const { NotFoundError, ForbiddenError } = require('../../utils/AppError');

async function notifyUser({
  userId,
  businessId = null,
  type,
  title,
  message,
  relatedEntityType = 'Claim',
  relatedEntityId = '',
}) {
  try {
    const [user, prefs] = await Promise.all([
      userRepository.findById(userId),
      notificationRepository.getPreferences(userId),
    ]);

    if (!user) return null;

    let emailResult = {
      status: 'skipped',
      reason: prefs.emailEnabled ? 'Email provider not configured' : 'Disabled by user preference',
    };

    if (prefs.emailEnabled) {
      emailResult = await emailProvider.sendEmailNotification({
        to: user.email,
        subject: title,
        body: message,
      });
    }

    if (!prefs.inAppEnabled) {
      return null;
    }

    return await notificationRepository.create({
      userId,
      businessId,
      type,
      title,
      message,
      relatedEntityType,
      relatedEntityId,
      deliveryChannels: {
        inApp: { status: 'delivered', deliveredAt: new Date() },
        email: emailResult,
      },
    });
  } catch (err) {
    // FR-NOT-06: Notification delivery failure must never fail the business transaction
    return null;
  }
}

async function notifyBusinessMembers({
  businessId,
  type,
  title,
  message,
  relatedEntityType = 'Claim',
  relatedEntityId = '',
}) {
  if (!businessId) return [];
  const memberships = await membershipRepository.findByBusinessId(businessId, {
    membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
  });

  const sent = [];
  for (const m of memberships) {
    const n = await notifyUser({
      userId: m.userId,
      businessId,
      type,
      title,
      message,
      relatedEntityType,
      relatedEntityId,
    });
    if (n) sent.push(n);
  }
  return sent;
}

async function listUserNotifications(userId, query) {
  const result = await notificationRepository.listByUserId(userId, query);
  const unreadCount = await notificationRepository.countUnreadByUserId(userId);
  return {
    notifications: result.items,
    unreadCount,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getUnreadCount(userId) {
  return notificationRepository.countUnreadByUserId(userId);
}

async function markAsRead(userId, notificationId) {
  const notif = await notificationRepository.findById(notificationId);
  if (!notif) {
    throw new NotFoundError('Notification not found');
  }
  if (notif.userId !== userId) {
    throw new ForbiddenError('You cannot modify another user’s notification');
  }
  return notificationRepository.markRead(notificationId);
}

async function markAllAsRead(userId) {
  const updatedCount = await notificationRepository.markAllRead(userId);
  return { updatedCount };
}

async function getPreferences(userId) {
  return notificationRepository.getPreferences(userId);
}

async function updatePreferences(userId, prefs) {
  const before = await notificationRepository.getPreferences(userId);
  const updated = await notificationRepository.updatePreferences(userId, prefs);
  await auditLogService.recordAudit({
    actorId: userId,
    actorRole: 'user',
    action: 'NOTIFICATION_PREFERENCES_UPDATED',
    entityType: 'NotificationPreference',
    entityId: userId,
    description: 'Updated notification channel preferences',
    before,
    after: updated,
  });
  return updated;
}

module.exports = {
  notifyUser,
  notifyBusinessMembers,
  listUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  getPreferences,
  updatePreferences,
};
