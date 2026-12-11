const { getStore, generateId } = require('./store');

class MemoryNotificationRepository {
  async findById(id) {
    const { notifications } = getStore();
    return notifications.find((n) => n.id === id) || null;
  }

  async listByUserId(userId, { unreadOnly = false, page = 1, limit = 30 } = {}) {
    const { notifications } = getStore();
    let filtered = notifications.filter((n) => n.userId === userId);
    if (unreadOnly) {
      filtered = filtered.filter((n) => !n.readAt);
    }
    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);
    return { items, total, page, limit };
  }

  async countUnreadByUserId(userId) {
    const { notifications } = getStore();
    return notifications.filter((n) => n.userId === userId && !n.readAt).length;
  }

  async create(data) {
    const { notifications } = getStore();
    const record = {
      id: generateId('ntf'),
      userId: data.userId,
      businessId: data.businessId || null,
      type: data.type,
      title: data.title,
      message: data.message,
      relatedEntityType: data.relatedEntityType || 'Claim',
      relatedEntityId: data.relatedEntityId || '',
      readAt: null,
      deliveryChannels: data.deliveryChannels || {
        inApp: { status: 'delivered', deliveredAt: new Date() },
        email: { status: 'skipped', reason: 'Email provider not configured' },
      },
      createdAt: new Date(),
    };
    notifications.push(record);
    return record;
  }

  async markRead(id) {
    const record = await this.findById(id);
    if (!record) return null;
    if (!record.readAt) {
      record.readAt = new Date();
    }
    return record;
  }

  async markAllRead(userId) {
    const { notifications } = getStore();
    const now = new Date();
    let updatedCount = 0;
    for (const n of notifications) {
      if (n.userId === userId && !n.readAt) {
        n.readAt = now;
        updatedCount += 1;
      }
    }
    return updatedCount;
  }

  async getPreferences(userId) {
    const { notificationPreferences } = getStore();
    return (
      notificationPreferences.get(userId) || {
        inAppEnabled: true,
        emailEnabled: true,
      }
    );
  }

  async updatePreferences(userId, prefs) {
    const { notificationPreferences } = getStore();
    const current = await this.getPreferences(userId);
    const updated = { ...current, ...prefs };
    notificationPreferences.set(userId, updated);
    return updated;
  }
}

module.exports = new MemoryNotificationRepository();
