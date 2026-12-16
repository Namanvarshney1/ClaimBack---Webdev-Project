const NotificationModel = require('../../models/Notification.model');
const UserModel = require('../../models/User.model');
const {
  isValidObjectId,
  assertValidObjectId,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['userId', 'businessId'],
};

class MongoNotificationRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await NotificationModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async listByUserId(userId, { unreadOnly = false, page = 1, limit = 30 } = {}) {
    if (!isValidObjectId(userId)) {
      return { items: [], total: 0, page: 1, limit };
    }
    const filter = { userId };
    if (unreadOnly) filter.readAt = null;

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 30);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      NotificationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      NotificationModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => serializeDoc(d, SERIALIZE_OPTS)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async countUnreadByUserId(userId) {
    if (!isValidObjectId(userId)) return 0;
    return NotificationModel.countDocuments({ userId, readAt: null });
  }

  async create(data) {
    assertValidObjectId(data.userId, 'userId');
    try {
      const created = await NotificationModel.create({
        userId: data.userId,
        businessId: isValidObjectId(data.businessId) ? data.businessId : null,
        type: data.type,
        title: data.title,
        message: data.message,
        relatedEntityType: data.relatedEntityType || 'Claim',
        relatedEntityId: data.relatedEntityId ? String(data.relatedEntityId) : '',
        readAt: null,
        deliveryChannels: data.deliveryChannels || {
          inApp: { status: 'delivered', deliveredAt: new Date() },
          email: { status: 'skipped', reason: 'Email provider not configured' },
        },
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to create notification');
    }
  }

  async markRead(id) {
    if (!isValidObjectId(id)) return null;
    const existing = await NotificationModel.findById(id).lean();
    if (!existing) return null;
    if (existing.readAt) return serializeDoc(existing, SERIALIZE_OPTS);

    const updated = await NotificationModel.findByIdAndUpdate(
      id,
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    return serializeDoc(updated, SERIALIZE_OPTS);
  }

  async markAllRead(userId) {
    if (!isValidObjectId(userId)) return 0;
    const res = await NotificationModel.updateMany(
      { userId, readAt: null },
      { $set: { readAt: new Date() } }
    );
    return res.modifiedCount || 0;
  }

  async getPreferences(userId) {
    if (!isValidObjectId(userId)) {
      return { inAppEnabled: true, emailEnabled: true };
    }
    const user = await UserModel.findById(userId).select('notificationPreferences').lean();
    const prefs = user?.notificationPreferences || {};
    return {
      inAppEnabled: prefs.inAppEnabled !== undefined ? Boolean(prefs.inAppEnabled) : true,
      emailEnabled: prefs.emailEnabled !== undefined ? Boolean(prefs.emailEnabled) : true,
    };
  }

  async updatePreferences(userId, prefs) {
    if (!isValidObjectId(userId)) {
      return { inAppEnabled: true, emailEnabled: true };
    }
    const current = await this.getPreferences(userId);
    const next = {
      inAppEnabled: prefs.inAppEnabled !== undefined ? Boolean(prefs.inAppEnabled) : current.inAppEnabled,
      emailEnabled: prefs.emailEnabled !== undefined ? Boolean(prefs.emailEnabled) : current.emailEnabled,
    };
    try {
      await UserModel.findByIdAndUpdate(userId, {
        $set: { notificationPreferences: next },
      });
    } catch (err) {
      rethrowMongoError(err, 'Unable to update notification preferences');
    }
    return next;
  }
}

module.exports = new MongoNotificationRepository();
