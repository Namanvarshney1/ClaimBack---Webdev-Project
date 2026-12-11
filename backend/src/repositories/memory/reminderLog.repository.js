const { getStore, generateId } = require('./store');

class MemoryReminderLogRepository {
  async findByDeduplicationKey(deduplicationKey) {
    const { reminderLogs } = getStore();
    return reminderLogs.find((r) => r.deduplicationKey === deduplicationKey) || null;
  }

  async listByRegisteredProductId(registeredProductId) {
    const { reminderLogs } = getStore();
    return reminderLogs.filter((r) => r.registeredProductId === registeredProductId);
  }

  async listAll() {
    const { reminderLogs } = getStore();
    return [...reminderLogs];
  }

  async create(data) {
    const { reminderLogs } = getStore();
    const existing = await this.findByDeduplicationKey(data.deduplicationKey);
    if (existing) {
      return existing;
    }
    const record = {
      id: generateId('rem'),
      deduplicationKey: data.deduplicationKey,
      registeredProductId: data.registeredProductId,
      customerId: data.customerId,
      windowDays: data.windowDays,
      expiryDate: data.expiryDate,
      notificationId: data.notificationId || null,
      deliveryStatus: data.deliveryStatus,
      emailStatus: data.emailStatus || 'skipped',
      errorSummary: data.errorSummary || null,
      createdAt: new Date(),
    };
    reminderLogs.push(record);
    return record;
  }
}

module.exports = new MemoryReminderLogRepository();
