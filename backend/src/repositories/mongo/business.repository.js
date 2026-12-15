const BusinessModel = require('../../models/Business.model');
const { normalizeEmail } = require('../../utils/sanitize');
const {
  isValidObjectId,
  toObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

function serializeBusinessDoc(doc) {
  return serializeDoc(doc);
}

class MongoBusinessRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await BusinessModel.findById(id).lean();
    return serializeBusinessDoc(doc);
  }

  async findByEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    const doc = await BusinessModel.findOne({ email: normalized }).lean();
    return serializeBusinessDoc(doc);
  }

  async list({ ids = null, businessType = '', status = '', search = '', page = 1, limit = 20 } = {}) {
    const filter = {};
    if (Array.isArray(ids)) {
      const validIds = ids.map(toObjectId).filter(Boolean);
      filter._id = { $in: validIds };
    }
    if (businessType) filter.businessType = businessType;
    if (status) filter.status = status;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { country: regex }];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      BusinessModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      BusinessModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeBusinessDoc),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async create(data) {
    try {
      const created = await BusinessModel.create({
        name: data.name,
        businessType: data.businessType,
        email: normalizeEmail(data.email),
        phone: data.phone || '',
        address: data.address || {},
        country: data.country || '',
        registrationDetails: data.registrationDetails || '',
        status: data.status,
      });
      return serializeBusinessDoc(created);
    } catch (err) {
      rethrowMongoError(err, 'Unable to create business workspace');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const payload = { ...updates };
      if (payload.email) payload.email = normalizeEmail(payload.email);
      const updated = await BusinessModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeBusinessDoc(updated);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update business workspace');
    }
  }

  async aggregateSummary({ fromDate = null, toDate = null } = {}) {
    const match = {};
    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) match.createdAt = dateRange;

    const [summary] = await BusinessModel.aggregate([
      { $match: match },
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                totalBusinesses: { $sum: 1 },
                activeBusinesses: {
                  $sum: { $cond: [{ $eq: ['$status', 'Active'] }, 1, 0] },
                },
                pendingBusinesses: {
                  $sum: { $cond: [{ $eq: ['$status', 'Pending Verification'] }, 1, 0] },
                },
                suspendedBusinesses: {
                  $sum: { $cond: [{ $eq: ['$status', 'Suspended'] }, 1, 0] },
                },
              },
            },
          ],
          byType: [{ $group: { _id: '$businessType', count: { $sum: 1 } } }],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        },
      },
    ]);

    const totals = summary?.counts?.[0] || {
      totalBusinesses: 0,
      activeBusinesses: 0,
      pendingBusinesses: 0,
      suspendedBusinesses: 0,
    };
    const byType = {};
    for (const item of summary?.byType || []) {
      if (item._id) byType[item._id] = item.count;
    }
    const byStatus = {};
    for (const item of summary?.byStatus || []) {
      if (item._id) byStatus[item._id] = item.count;
    }

    return {
      totalBusinesses: totals.totalBusinesses || 0,
      activeBusinesses: totals.activeBusinesses || 0,
      pendingBusinesses: totals.pendingBusinesses || 0,
      suspendedBusinesses: totals.suspendedBusinesses || 0,
      byType,
      byStatus,
    };
  }
}

module.exports = new MongoBusinessRepository();
