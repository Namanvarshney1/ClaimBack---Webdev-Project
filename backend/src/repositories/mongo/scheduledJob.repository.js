const env = require('../../config/env');
const ScheduledJobModel = require('../../models/ScheduledJob.model');
const { isValidObjectId, serializeDoc, rethrowMongoError } = require('./helpers');

class MongoScheduledJobRepository {
  async ensureSystemJobs() {
    await ScheduledJobModel.findOneAndUpdate(
      { jobKey: 'warranty_expiry_reminder' },
      {
        $setOnInsert: {
          jobKey: 'warranty_expiry_reminder',
          name: 'Warranty Expiry Reminder Job',
          description:
            'Scans verified active warranties and dispatches deduplicated expiry notifications at configured day windows.',
          enabled: true,
          intervalMs: env.SCHEDULER_INTERVAL_MS,
          reminderWindows: env.WARRANTY_REMINDER_WINDOWS,
          batchSize: env.SCHEDULER_BATCH_SIZE,
          isRunning: false,
          lastRunAt: null,
          nextRunAt: null,
          lastResult: 'idle',
          lastProcessedCount: 0,
          lastSentCount: 0,
          lastSkippedCount: 0,
          lastFailureCount: 0,
          lastErrorSummary: null,
        },
      },
      { upsert: true, returnDocument: 'after' }
    ).lean();
  }

  async list() {
    await this.ensureSystemJobs();
    const docs = await ScheduledJobModel.find({}).sort({ createdAt: 1 }).lean();
    return docs.map((d) => serializeDoc(d));
  }

  async findById(id) {
    if (!id) return null;
    await this.ensureSystemJobs();
    const query = isValidObjectId(id) ? { $or: [{ _id: id }, { jobKey: id }] } : { jobKey: String(id) };
    const doc = await ScheduledJobModel.findOne(query).lean();
    return serializeDoc(doc);
  }

  async updateById(id, updates) {
    if (!id) return null;
    await this.ensureSystemJobs();
    const query = isValidObjectId(id) ? { $or: [{ _id: id }, { jobKey: id }] } : { jobKey: String(id) };
    try {
      const updated = await ScheduledJobModel.findOneAndUpdate(
        query,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update scheduled job');
    }
  }
}

module.exports = new MongoScheduledJobRepository();
