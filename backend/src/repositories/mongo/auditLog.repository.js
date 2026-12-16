const AuditLogModel = require('../../models/AuditLog.model');
const { isValidObjectId, escapeRegex, buildUtcDateFilter, serializeDoc } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['actorId', 'businessId'],
};

function serializeAuditDoc(doc) {
  const serialized = serializeDoc(doc, SERIALIZE_OPTS);
  if (!serialized) return null;
  if (!serialized.timestamp && serialized.createdAt) {
    serialized.timestamp = serialized.createdAt;
  }
  return Object.freeze(serialized);
}

/**
 * Append-only immutable MongoDB repository for platform audit logs.
 * Deliberately exposes no update or delete methods (SRS FR-AUDIT-03).
 */
class MongoAuditLogRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await AuditLogModel.findById(id).lean();
    return serializeAuditDoc(doc);
  }

  async append(data) {
    const now = data.createdAt || new Date();
    const created = await AuditLogModel.create({
      actorId: isValidObjectId(data.actorId) ? data.actorId : null,
      actorRole: data.actorRole || 'system',
      businessId: isValidObjectId(data.businessId) ? data.businessId : null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId ? String(data.entityId) : null,
      description: data.description || '',
      previousValues: data.previousValues ?? null,
      newValues: data.newValues ?? null,
      metadata: data.metadata || {},
      ipAddress: data.ipAddress || null,
      userAgent: data.userAgent || null,
      requestId: data.requestId || null,
      timestamp: now,
      createdAt: now,
    });
    return serializeAuditDoc(created);
  }

  async list({
    businessId = '',
    actorId = '',
    action = '',
    entityType = '',
    entityId = '',
    fromDate = null,
    toDate = null,
    search = '',
    sortOrder = 'desc',
    page = 1,
    limit = 25,
  } = {}) {
    const filter = {};
    if (businessId) {
      if (!isValidObjectId(businessId)) return { items: [], total: 0, page: 1, limit };
      filter.businessId = businessId;
    }
    if (actorId) {
      if (!isValidObjectId(actorId)) return { items: [], total: 0, page: 1, limit };
      filter.actorId = actorId;
    }
    if (action) filter.action = action;
    if (entityType) filter.entityType = entityType;
    if (entityId) filter.entityId = String(entityId);

    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) filter.createdAt = dateRange;

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { action: regex },
        { entityType: regex },
        { entityId: regex },
        { description: regex },
        { requestId: regex },
      ];
    }

    const dir = sortOrder === 'asc' ? 1 : -1;
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 25);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      AuditLogModel.find(filter)
        .sort({ createdAt: dir })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      AuditLogModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeAuditDoc),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }
}

module.exports = new MongoAuditLogRepository();
