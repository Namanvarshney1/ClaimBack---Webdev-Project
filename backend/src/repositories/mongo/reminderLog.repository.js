const ReminderLogModel = require('../../models/ReminderLog.model');
const {
  isValidObjectId,
  assertValidObjectId,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['registeredProductId', 'customerId'],
};

class MongoReminderLogRepository {
  async findByDeduplicationKey(deduplicationKey) {
    if (!deduplicationKey) return null;
    const doc = await ReminderLogModel.findOne({ deduplicationKey }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async listByRegisteredProductId(registeredProductId) {
    if (!isValidObjectId(registeredProductId)) return [];
    const docs = await ReminderLogModel.find({ registeredProductId })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async listAll() {
    const docs = await ReminderLogModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    assertValidObjectId(data.registeredProductId, 'registeredProductId');
    assertValidObjectId(data.customerId, 'customerId');
    const existing = await this.findByDeduplicationKey(data.deduplicationKey);
    if (existing) {
      return existing;
    }
    try {
      const created = await ReminderLogModel.create({
        deduplicationKey: data.deduplicationKey,
        registeredProductId: data.registeredProductId,
        customerId: data.customerId,
        windowDays: data.windowDays,
        expiryDate: data.expiryDate,
        notificationId: data.notificationId ? String(data.notificationId) : null,
        deliveryStatus: data.deliveryStatus,
        emailStatus: data.emailStatus || 'skipped',
        errorSummary: data.errorSummary || null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      if (err && err.code === 11000) {
        return this.findByDeduplicationKey(data.deduplicationKey);
      }
      rethrowMongoError(err, 'Unable to record warranty reminder log');
    }
  }
}

module.exports = new MongoReminderLogRepository();
