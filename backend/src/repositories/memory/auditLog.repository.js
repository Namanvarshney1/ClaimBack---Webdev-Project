const { getStore, generateId } = require('./store');
const { isWithinRange } = require('../../utils/dateRange');

/**
 * Append-only immutable repository for platform audit logs.
 * Deliberately exposes no update or delete operations (SRS FR-AUDIT-03).
 */
class MemoryAuditLogRepository {
  async findById(id) {
    const { auditLogs } = getStore();
    const record = auditLogs.find((a) => a.id === id) || null;
    return record ? { ...record } : null;
  }

  async append(data) {
    const { auditLogs } = getStore();
    const now = data.createdAt || new Date();
    const entry = Object.freeze({
      id: generateId('aud'),
      actorId: data.actorId || null,
      actorRole: data.actorRole || 'system',
      businessId: data.businessId || null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId || null,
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
    auditLogs.push(entry);
    return { ...entry };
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
    const { auditLogs } = getStore();
    let filtered = [...auditLogs];

    if (businessId) {
      filtered = filtered.filter((a) => a.businessId === businessId);
    }
    if (actorId) {
      filtered = filtered.filter((a) => a.actorId === actorId);
    }
    if (action) {
      filtered = filtered.filter((a) => a.action === action);
    }
    if (entityType) {
      filtered = filtered.filter((a) => a.entityType === entityType);
    }
    if (entityId) {
      filtered = filtered.filter((a) => a.entityId === entityId);
    }
    if (fromDate || toDate) {
      filtered = filtered.filter((a) => isWithinRange(a.createdAt, fromDate, toDate));
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          (a.action || '').toLowerCase().includes(q) ||
          (a.entityType || '').toLowerCase().includes(q) ||
          (a.entityId || '').toLowerCase().includes(q) ||
          (a.description || '').toLowerCase().includes(q) ||
          (a.requestId || '').toLowerCase().includes(q)
      );
    }

    const dir = sortOrder === 'asc' ? 1 : -1;
    filtered.sort((a, b) => (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir);

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit).map((e) => ({ ...e }));

    return { items, total, page, limit };
  }
}

module.exports = new MemoryAuditLogRepository();
