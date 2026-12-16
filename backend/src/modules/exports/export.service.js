const { ROLES } = require('../../config/constants');
const productService = require('../products/product.service');
const warrantyService = require('../warranties/warranty.service');
const registrationService = require('../registrations/registration.service');
const claimService = require('../claims/claim.service');
const serviceRequestService = require('../serviceRequests/serviceRequest.service');
const auditLogService = require('../auditLogs/auditLog.service');
const analyticsService = require('../analytics/analytics.service');
const { resolveAnalyticsDateRange, isWithinRange } = require('../../utils/dateRange');
const { formatCsvRow, makeSafeCsvFilename } = require('../../utils/csv');
const { ForbiddenError, ValidationError } = require('../../utils/AppError');

const MAX_EXPORT_ROWS = 5000;
const BATCH_SIZE = 100;

const RESOURCE_COLUMNS = Object.freeze({
  products: [
    { key: 'id', label: 'Product ID', get: (r) => r.id },
    { key: 'name', label: 'Product Name', get: (r) => r.name },
    { key: 'brand', label: 'Brand', get: (r) => r.brand },
    { key: 'modelNumber', label: 'Model Number', get: (r) => r.modelNumber },
    { key: 'category', label: 'Category', get: (r) => r.category },
    { key: 'manufacturer', label: 'Manufacturer', get: (r) => r.manufacturer?.name || r.manufacturerId },
    { key: 'status', label: 'Status', get: (r) => r.status },
    { key: 'createdAt', label: 'Created Date (UTC)', get: (r) => r.createdAt },
  ],
  policies: [
    { key: 'id', label: 'Policy ID', get: (r) => r.id },
    { key: 'policyCode', label: 'Policy Code', get: (r) => r.policyCode },
    { key: 'name', label: 'Policy Name', get: (r) => r.name },
    { key: 'category', label: 'Category', get: (r) => r.category },
    { key: 'durationMonths', label: 'Duration (Months)', get: (r) => r.durationMonths },
    { key: 'policyVersion', label: 'Version', get: (r) => r.policyVersion },
    { key: 'status', label: 'Status', get: (r) => r.status },
    { key: 'effectiveFrom', label: 'Effective From (UTC)', get: (r) => r.effectiveFrom },
  ],
  registrations: [
    { key: 'registrationRef', label: 'Registration Ref', get: (r) => r.registrationRef },
    { key: 'product', label: 'Product Name', get: (r) => r.product?.name || r.productId },
    { key: 'modelNumber', label: 'Model Number', get: (r) => r.product?.modelNumber || '' },
    { key: 'manufacturer', label: 'Manufacturer', get: (r) => r.manufacturer?.name || r.manufacturerId },
    { key: 'serialNumber', label: 'Serial Number', get: (r) => r.serialNumber },
    { key: 'purchaseDate', label: 'Purchase Date (UTC)', get: (r) => r.purchaseDate },
    { key: 'warrantyStartDate', label: 'Warranty Start (UTC)', get: (r) => r.warrantyStartDate },
    { key: 'warrantyExpiryDate', label: 'Warranty Expiry (UTC)', get: (r) => r.warrantyExpiryDate },
    { key: 'verificationStatus', label: 'Verification Status', get: (r) => r.verificationStatus },
    { key: 'warrantyStatus', label: 'Warranty Status', get: (r) => r.warrantyStatus },
  ],
  verifications: [
    { key: 'registrationRef', label: 'Registration Ref', get: (r) => r.registrationRef },
    { key: 'product', label: 'Product Name', get: (r) => r.product?.name || r.productId },
    { key: 'serialNumber', label: 'Serial Number', get: (r) => r.serialNumber },
    { key: 'purchaseDate', label: 'Purchase Date (UTC)', get: (r) => r.purchaseDate },
    { key: 'verificationStatus', label: 'Verification Status', get: (r) => r.verificationStatus },
    { key: 'verifiedAt', label: 'Verified Date (UTC)', get: (r) => r.verifiedAt || '' },
    { key: 'createdAt', label: 'Submitted Date (UTC)', get: (r) => r.createdAt },
  ],
  claims: [
    { key: 'claimNumber', label: 'Claim Number', get: (r) => r.claimNumber },
    { key: 'product', label: 'Product Name', get: (r) => r.product?.name || '' },
    { key: 'serialNumber', label: 'Serial Number', get: (r) => r.registration?.serialNumber || '' },
    { key: 'manufacturer', label: 'Manufacturer', get: (r) => r.manufacturer?.name || r.manufacturerId },
    { key: 'issueCategory', label: 'Issue Category', get: (r) => r.issueCategory },
    { key: 'eligibilityResult', label: 'Eligibility Result', get: (r) => r.eligibilityResult },
    { key: 'status', label: 'Claim Status', get: (r) => r.status },
    { key: 'assignedServiceCenter', label: 'Service Center', get: (r) => r.assignedServiceCenter?.name || 'Unassigned' },
    { key: 'submittedAt', label: 'Submitted Date (UTC)', get: (r) => r.submittedAt || r.createdAt },
    { key: 'resolvedAt', label: 'Resolved Date (UTC)', get: (r) => r.resolvedAt || '' },
  ],
  'service-requests': [
    { key: 'id', label: 'Service Request ID', get: (r) => r.id },
    { key: 'claimNumber', label: 'Claim Number', get: (r) => r.claim?.claimNumber || r.claimId },
    { key: 'product', label: 'Product Name', get: (r) => r.product?.name || '' },
    { key: 'serialNumber', label: 'Serial Number', get: (r) => r.serialNumber || '' },
    { key: 'serviceCenter', label: 'Service Center', get: (r) => r.serviceCenter?.name || r.serviceCenterId },
    { key: 'assignmentStatus', label: 'Assignment Status', get: (r) => r.assignmentStatus },
    { key: 'repairStatus', label: 'Repair Status', get: (r) => r.repairStatus },
    { key: 'resolutionType', label: 'Resolution Outcome', get: (r) => r.resolutionType || '' },
    { key: 'createdAt', label: 'Assigned Date (UTC)', get: (r) => r.createdAt },
    { key: 'completedAt', label: 'Completed Date (UTC)', get: (r) => r.completedAt || '' },
  ],
  'audit-logs': [
    { key: 'id', label: 'Audit ID', get: (r) => r.id },
    { key: 'timestamp', label: 'Timestamp (UTC)', get: (r) => r.timestamp || r.createdAt },
    { key: 'action', label: 'Action', get: (r) => r.action },
    { key: 'entityType', label: 'Entity Type', get: (r) => r.entityType },
    { key: 'entityId', label: 'Entity ID', get: (r) => r.entityId || '' },
    { key: 'actorName', label: 'Actor', get: (r) => r.actorName || '' },
    { key: 'actorRole', label: 'Actor Role', get: (r) => r.actorRole || '' },
    { key: 'businessName', label: 'Business Scope', get: (r) => r.businessName || 'Platform' },
    { key: 'description', label: 'Description', get: (r) => r.description || '' },
    { key: 'requestId', label: 'Request ID', get: (r) => r.requestId || '' },
  ],
  analytics: [
    { key: 'section', label: 'Section', get: (r) => r.section },
    { key: 'metric', label: 'Metric / Period', get: (r) => r.metric },
    { key: 'value', label: 'Value', get: (r) => r.value },
    { key: 'detail', label: 'Details', get: (r) => r.detail || '' },
  ],
});

function selectColumns(resource, fieldsParam) {
  const allCols = RESOURCE_COLUMNS[resource];
  if (!fieldsParam) return allCols;

  const requested = fieldsParam
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  if (requested.length === 0) return allCols;

  const colMap = new Map(allCols.map((c) => [c.key, c]));
  const selected = [];
  for (const f of requested) {
    if (!colMap.has(f)) {
      throw new ValidationError(`Field "${f}" is not allowed for ${resource} CSV export`, [
        { field: 'fields', message: `Unsupported export field: ${f}` },
      ], 422);
    }
    selected.push(colMap.get(f));
  }
  return selected;
}

function assertResourceExportAccess(actor, resource) {
  if (resource === 'policies' && ![ROLES.MANUFACTURER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    throw new ForbiddenError('Warranty policy export is restricted to Manufacturers and Super Admins');
  }
  if (resource === 'verifications' && ![ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    throw new ForbiddenError('Purchase verification export requires Manufacturer, Retailer, or Super Admin role');
  }
  if (resource === 'service-requests' && ![ROLES.MANUFACTURER, ROLES.SERVICE_CENTER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    throw new ForbiddenError('Service request export requires Manufacturer, Service Center, or Super Admin role');
  }
  if (resource === 'registrations' && actor.role === ROLES.SERVICE_CENTER) {
    throw new ForbiddenError('Service centers cannot export general registration records');
  }
  if (resource === 'products' && ![ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN].includes(actor.role)) {
    throw new ForbiddenError('Product catalog export requires Manufacturer, Retailer, or Super Admin role');
  }
  if (resource === 'audit-logs' && actor.role === ROLES.CUSTOMER) {
    throw new ForbiddenError('Customers cannot export audit logs');
  }
}

async function fetchPaginatedBatch(resource, actor, tenant, query, page, range) {
  const common = { page, limit: BATCH_SIZE };
  if (resource === 'products') {
    const res = await productService.listProducts(actor, tenant, {
      ...common,
      search: query.search,
      category: query.category,
      status: query.status,
    });
    const items = range.fromDate || range.toDate
      ? res.products.filter((p) => isWithinRange(p.createdAt, range.fromDate, range.toDate))
      : res.products;
    return { items, totalPages: res.pagination.totalPages };
  }

  if (resource === 'policies') {
    const res = await warrantyService.listPolicies(actor, tenant, {
      ...common,
      search: query.search,
      status: query.status,
    });
    const items = range.fromDate || range.toDate
      ? res.policies.filter((p) => isWithinRange(p.createdAt, range.fromDate, range.toDate))
      : res.policies;
    return { items, totalPages: res.pagination.totalPages };
  }

  if (resource === 'registrations' || resource === 'verifications') {
    const res = await registrationService.listRegistrations(actor, tenant, {
      ...common,
      search: query.search,
      verificationStatus: query.verificationStatus || query.status,
      warrantyStatus: query.warrantyStatus,
    });
    const items = range.fromDate || range.toDate
      ? res.registrations.filter((r) => isWithinRange(r.createdAt, range.fromDate, range.toDate))
      : res.registrations;
    return { items, totalPages: res.pagination.totalPages };
  }

  if (resource === 'claims') {
    const res = await claimService.listClaims(actor, tenant, {
      ...common,
      search: query.search,
      status: query.status,
      issueCategory: query.issueCategory,
      fromDate: query.fromDate,
      toDate: query.toDate,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    return { items: res.claims, totalPages: res.pagination.totalPages };
  }

  if (resource === 'service-requests') {
    const res = await serviceRequestService.listServiceRequests(actor, tenant, {
      ...common,
      search: query.search,
      assignmentStatus: query.assignmentStatus,
      repairStatus: query.repairStatus,
    });
    const items = range.fromDate || range.toDate
      ? res.serviceRequests.filter((s) => isWithinRange(s.createdAt, range.fromDate, range.toDate))
      : res.serviceRequests;
    return { items, totalPages: res.pagination.totalPages };
  }

  if (resource === 'audit-logs') {
    const res = await auditLogService.listAuditLogs(actor, tenant, {
      ...common,
      search: query.search,
      action: query.action,
      entityType: query.entityType,
      fromDate: query.fromDate,
      toDate: query.toDate,
      sortOrder: 'desc',
    });
    return { items: res.auditLogs, totalPages: res.pagination.totalPages };
  }

  if (resource === 'analytics') {
    const report = await analyticsService.getRoleScopedAnalytics(actor, tenant, query);
    const rows = [];
    for (const [k, v] of Object.entries(report.summary || {})) {
      rows.push({
        section: 'Summary KPI',
        metric: k,
        value: typeof v === 'object' ? JSON.stringify(v) : v,
        detail: `${report.scope.scopeType} (${report.dateFilter.preset})`,
      });
    }
    for (const [k, v] of Object.entries(report.charts?.claimsByStatus || {})) {
      rows.push({ section: 'Claims By Status', metric: k, value: v, detail: '' });
    }
    for (const t of report.charts?.claimTrends || []) {
      rows.push({
        section: 'Claim Trend',
        metric: t.period,
        value: t.total,
        detail: `Approved=${t.approved}, Rejected=${t.rejected}, Resolved=${t.resolved}`,
      });
    }
    return { items: rows, totalPages: 1 };
  }

  return { items: [], totalPages: 1 };
}

/**
 * Streams an authorized CSV report to the Express response in bounded batches.
 */
async function streamAuthorizedCsvExport(actor, tenant, resource, query, res) {
  assertResourceExportAccess(actor, resource);
  const columns = selectColumns(resource, query.fields);
  const range =
    query.preset || query.fromDate || query.toDate
      ? resolveAnalyticsDateRange({
          preset: query.preset || '',
          fromDate: query.fromDate,
          toDate: query.toDate,
        })
      : { preset: 'all', fromDate: null, toDate: null };

  // Validate page 1 BEFORE committing headers so auth/validation errors return standard JSON status codes
  const firstBatch = await fetchPaginatedBatch(resource, actor, tenant, query, 1, range);

  const filename = makeSafeCsvFilename(resource);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    res.write(formatCsvRow(columns.map((c) => c.label)));

    let rowCount = 0;
    for (const row of firstBatch.items) {
      if (rowCount >= MAX_EXPORT_ROWS) break;
      res.write(formatCsvRow(columns.map((c) => c.get(row))));
      rowCount += 1;
    }

    for (let p = 2; p <= firstBatch.totalPages && rowCount < MAX_EXPORT_ROWS; p += 1) {
      const batch = await fetchPaginatedBatch(resource, actor, tenant, query, p, range);
      for (const row of batch.items) {
        if (rowCount >= MAX_EXPORT_ROWS) break;
        res.write(formatCsvRow(columns.map((c) => c.get(row))));
        rowCount += 1;
      }
    }

    res.end();

    await auditLogService.recordAudit({
      actor,
      businessId: tenant?.businessId || null,
      action: 'CSV_EXPORT_GENERATED',
      entityType: 'CsvExport',
      entityId: resource,
      description: `Exported ${rowCount} row(s) of ${resource} CSV (${filename})`,
      metadata: {
        resource,
        rowCount,
        filename,
        preset: range.preset,
      },
    });
  } catch (err) {
    if (!res.headersSent) {
      throw err;
    }
    if (!res.writableEnded) {
      res.end();
    }
  }
}

module.exports = {
  streamAuthorizedCsvExport,
  RESOURCE_COLUMNS,
};
