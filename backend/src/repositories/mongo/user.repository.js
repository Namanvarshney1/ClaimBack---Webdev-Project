const UserModel = require('../../models/User.model');
const { normalizeEmail } = require('../../utils/sanitize');
const {
  isValidObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

function serializeUserDoc(doc) {
  return serializeDoc(doc);
}

class MongoUserRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id).select('+passwordHash').lean();
    return serializeUserDoc(doc);
  }

  async findByEmail(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    const doc = await UserModel.findOne({ email: normalized }).select('+passwordHash').lean();
    return serializeUserDoc(doc);
  }

  async list({ search = '', role = '', accountStatus = '', page = 1, limit = 20 } = {}) {
    const filter = {};
    if (role) filter.role = role;
    if (accountStatus) filter.accountStatus = accountStatus;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ fullName: regex }, { email: regex }];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      UserModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      UserModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeUserDoc),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async create(data) {
    try {
      const created = await UserModel.create({
        fullName: data.fullName,
        email: normalizeEmail(data.email),
        passwordHash: data.passwordHash,
        phone: data.phone || '',
        role: data.role,
        accountStatus: data.accountStatus,
        emailVerified: Boolean(data.emailVerified),
        lastLoginAt: data.lastLoginAt || null,
        notificationPreferences: data.notificationPreferences || {
          inAppEnabled: true,
          emailEnabled: true,
        },
      });
      return serializeUserDoc(created);
    } catch (err) {
      rethrowMongoError(err, 'An account with this email already exists');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const payload = { ...updates };
      if (payload.email) payload.email = normalizeEmail(payload.email);
      const updated = await UserModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { returnDocument: 'after', runValidators: true }
      )
        .select('+passwordHash')
        .lean();
      return serializeUserDoc(updated);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update user due to duplicate email');
    }
  }

  async aggregateSummary({ fromDate = null, toDate = null } = {}) {
    const match = {};
    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) match.createdAt = dateRange;

    const [summary] = await UserModel.aggregate([
      { $match: match },
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                totalUsers: { $sum: 1 },
                activeUsers: {
                  $sum: { $cond: [{ $eq: ['$accountStatus', 'Active'] }, 1, 0] },
                },
                suspendedUsers: {
                  $sum: { $cond: [{ $eq: ['$accountStatus', 'Suspended'] }, 1, 0] },
                },
              },
            },
          ],
          roles: [
            {
              $group: {
                _id: '$role',
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]);

    const totals = summary?.counts?.[0] || { totalUsers: 0, activeUsers: 0, suspendedUsers: 0 };
    const byRole = {};
    for (const r of summary?.roles || []) {
      if (r._id) byRole[r._id] = r.count;
    }

    return {
      totalUsers: totals.totalUsers || 0,
      activeUsers: totals.activeUsers || 0,
      suspendedUsers: totals.suspendedUsers || 0,
      byRole,
    };
  }
}

module.exports = new MongoUserRepository();
