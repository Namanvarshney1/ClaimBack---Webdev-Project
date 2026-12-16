const { auditLogRepository, userRepository, businessRepository } = require('../../repositories');
const { ROLES } = require('../../config/constants');
const { resolveAnalyticsDateRange } = require('../../utils/dateRange');
const { getRequestContext } = require('../../utils/requestContext');
const { ForbiddenError, NotFoundError } = require('../../utils/AppError');

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|authorization|cookie|hash|buffer|filecontent|contentbytes|privateurl/i;

function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) return null;
  if (depth > 3) return '[truncated]';
  if (typeof value === 'string') {
    return value.length > 300 ? `${value.slice(0, 297)}...` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    const keys = Object.keys(value).slice(0, 25);
    for (const key of keys) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[redacted]';
      } else {
        out[key] = sanitizeValue(value[key], depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

async function recordAudit({
  actor = null,
  actorId = null,
  actorRole = '',
  businessId = null,
  action,
  entityType,
  entityId = null,
  description = '',
  before = null,
  after = null,
  metadata = {},
} = {}) {
  try {
    const reqCtx = getRequestContext();
    const resolvedActorId = actor?.id || actorId || null;
    const resolvedRole = actor?.role || actorRole || 'system';

    return await auditLogRepository.append({
      actorId: resolvedActorId,
      actorRole: resolvedRole,
      businessId: businessId || null,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      description: String(description || '').slice(0, 500),
      previousValues: before !== null ? sanitizeValue(before) : null,
      newValues: after !== null ? sanitizeValue(after) : null,
      metadata: sanitizeValue(metadata) || {},
      ipAddress: reqCtx.ipAddress || null,
      userAgent: reqCtx.userAgent || null,
      requestId: reqCtx.requestId || null,
    });
  } catch {
    // Audit helper must never crash primary API operations if called asynchronously
    return null;
  }
}

async function enrichEntry(entry, viewerRole = ROLES.SUPER_ADMIN) {
  if (!entry) return null;
  const [actorUser, business] = await Promise.all([
    entry.actorId ? userRepository.findById(entry.actorId) : null,
    entry.businessId ? businessRepository.findById(entry.businessId) : null,
  ]);
  const isSuperAdmin = viewerRole === ROLES.SUPER_ADMIN;
  const hideCustomerPii = !isSuperAdmin && entry.actorRole === ROLES.CUSTOMER;
  return {
    ...entry,
    ipAddress: isSuperAdmin ? entry.ipAddress : null,
    userAgent: isSuperAdmin ? entry.userAgent : null,
    before: entry.previousValues ?? null,
    after: entry.newValues ?? null,
    actorName: actorUser?.fullName || (entry.actorRole === 'system' ? 'System' : 'Unknown'),
    actorEmail: hideCustomerPii ? null : (actorUser?.email || null),
    businessName: business?.name || null,
  };
}

function resolveAuditScope(actor, tenant, requestedBusinessId = '') {
  if (actor.role === ROLES.SUPER_ADMIN) {
    return requestedBusinessId || '';
  }
  if ([ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SERVICE_CENTER].includes(actor.role)) {
    if (!tenant?.businessId) {
      throw new ForbiddenError('Active business workspace is required to view workspace audit logs');
    }
    if (tenant.business?.status && tenant.business.status !== 'Active') {
      throw new ForbiddenError(`Business workspace is currently ${tenant.business.status}`);
    }
    if (requestedBusinessId && requestedBusinessId !== tenant.businessId) {
      throw new ForbiddenError('You cannot access audit logs for another business workspace');
    }
    return tenant.businessId;
  }
  throw new ForbiddenError('Customers do not have access to platform audit logs');
}

async function listAuditLogs(actor, tenant, query = {}) {
  const scopedBusinessId = resolveAuditScope(actor, tenant, query.businessId);
  const range =
    query.fromDate || query.toDate
      ? resolveAnalyticsDateRange({
          preset: 'custom',
          fromDate: query.fromDate,
          toDate: query.toDate,
        })
      : { fromDate: null, toDate: null };

  const result = await auditLogRepository.list({
    businessId: scopedBusinessId,
    actorId: query.actorId || '',
    action: query.action || '',
    entityType: query.entityType || '',
    search: query.search || '',
    fromDate: range.fromDate,
    toDate: range.toDate,
    sortOrder: query.sortOrder || 'desc',
    page: query.page || 1,
    limit: query.limit || 25,
  });

  const auditLogs = [];
  for (const item of result.items) {
    auditLogs.push(await enrichEntry(item, actor.role));
  }

  return {
    auditLogs,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  };
}

async function getAuditLogById(actor, tenant, id) {
  const entry = await auditLogRepository.findById(id);
  if (!entry) {
    throw new NotFoundError('Audit log entry not found');
  }

  if (actor.role !== ROLES.SUPER_ADMIN) {
    if (![ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SERVICE_CENTER].includes(actor.role)) {
      throw new ForbiddenError('Customers do not have access to platform audit logs');
    }
    if (!tenant?.businessId || entry.businessId !== tenant.businessId) {
      throw new ForbiddenError('You do not have permission to view this audit record');
    }
  }

  return enrichEntry(entry, actor.role);
}

module.exports = {
  recordAudit,
  listAuditLogs,
  getAuditLogById,
  sanitizeValue,
};
