const { getStore, generateId } = require('./store');
const { ACTIVE_CLAIM_STATUSES, CLAIM_STATUSES } = require('../../config/constants');
const {
  isWithinRange,
  startOfUtcDay,
  endOfUtcDay,
  toUtcMonthKey,
  toUtcDayKey,
} = require('../../utils/dateRange');

class MemoryClaimRepository {
  async findById(id) {
    const { claims } = getStore();
    return claims.find((c) => c.id === id) || null;
  }

  async findByClaimNumber(claimNumber) {
    const normalized = String(claimNumber || '').trim().toUpperCase();
    const { claims } = getStore();
    return claims.find((c) => c.claimNumber.toUpperCase() === normalized) || null;
  }

  async findActiveByRegisteredProduct(registeredProductId) {
    const { claims } = getStore();
    const activeSet = new Set(ACTIVE_CLAIM_STATUSES);
    return (
      claims.find(
        (c) => c.registeredProductId === registeredProductId && activeSet.has(c.status)
      ) || null
    );
  }

  async nextClaimNumber() {
    const { claimSequence, claims } = getStore();
    const year = new Date().getUTCFullYear();
    let candidate;
    do {
      claimSequence.value += 1;
      const padded = String(claimSequence.value).padStart(6, '0');
      candidate = `CB-${year}-${padded}`;
    } while (claims.some((c) => c.claimNumber === candidate));
    return candidate;
  }

  async list({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    assignedServiceCenterId = '',
    registeredProductId = '',
    status = '',
    issueCategory = '',
    fromDate = null,
    toDate = null,
    search = '',
    sortBy = 'createdAt',
    sortOrder = 'desc',
    page = 1,
    limit = 20,
  } = {}) {
    const { claims } = getStore();
    let filtered = [...claims];

    if (customerId) {
      filtered = filtered.filter((c) => c.customerId === customerId);
    }
    if (manufacturerId) {
      filtered = filtered.filter((c) => c.manufacturerId === manufacturerId);
    }
    if (retailerId) {
      filtered = filtered.filter((c) => c.retailerId === retailerId);
    }
    if (assignedServiceCenterId) {
      filtered = filtered.filter(
        (c) => c.assignedServiceCenterId === assignedServiceCenterId
      );
    }
    if (registeredProductId) {
      filtered = filtered.filter((c) => c.registeredProductId === registeredProductId);
    }
    if (status) {
      filtered = filtered.filter((c) => c.status === status);
    }
    if (issueCategory) {
      filtered = filtered.filter((c) => c.issueCategory === issueCategory);
    }
    if (fromDate) {
      const fromMs = startOfUtcDay(new Date(fromDate)).getTime();
      filtered = filtered.filter((c) => new Date(c.submittedAt || c.createdAt).getTime() >= fromMs);
    }
    if (toDate) {
      const toMs = endOfUtcDay(new Date(toDate)).getTime();
      filtered = filtered.filter((c) => new Date(c.submittedAt || c.createdAt).getTime() <= toMs);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.claimNumber.toLowerCase().includes(q) ||
          c.issueCategory.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      );
    }

    const dir = sortOrder === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      if (sortBy === 'claimNumber') {
        return a.claimNumber.localeCompare(b.claimNumber) * dir;
      }
      if (sortBy === 'status') {
        return a.status.localeCompare(b.status) * dir;
      }
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    });

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const total = filtered.length;
    const start = (safePage - 1) * safeLimit;
    const items = filtered.slice(start, start + safeLimit);
    return { items, total, page: safePage, limit: safeLimit };
  }

  async create(data) {
    const { claims } = getStore();
    const now = new Date();
    const record = {
      id: generateId('clm'),
      claimNumber: data.claimNumber,
      customerId: data.customerId,
      registeredProductId: data.registeredProductId,
      manufacturerId: data.manufacturerId,
      retailerId: data.retailerId || null,
      issueCategory: data.issueCategory,
      description: data.description,
      issueDate: data.issueDate,
      preferredServiceMethod: data.preferredServiceMethod || 'Authorized Service Center',
      evidence: Array.isArray(data.evidence) ? data.evidence : [],
      eligibilityResult: data.eligibilityResult,
      eligibilityReason: Array.isArray(data.eligibilityReason) ? data.eligibilityReason : [],
      eligibilityContext: data.eligibilityContext || {},
      status: data.status,
      reviewDecision: data.reviewDecision || null,
      rejectionReason: data.rejectionReason || '',
      holdReason: data.holdReason || '',
      infoRequests: Array.isArray(data.infoRequests) ? data.infoRequests : [],
      cancellationInfo: data.cancellationInfo || null,
      assignedServiceCenterId: data.assignedServiceCenterId || null,
      submittedAt: data.submittedAt || now,
      resolvedAt: data.resolvedAt || null,
      closedAt: data.closedAt || null,
      createdAt: now,
      updatedAt: now,
    };
    claims.push(record);
    return record;
  }

  async updateById(id, updates) {
    const claim = await this.findById(id);
    if (!claim) return null;
    Object.assign(claim, updates, { updatedAt: new Date() });
    return claim;
  }

  /**
   * Repository-level aggregation for claims within an authorized scope and UTC date range.
   * Filters by claim submission timestamp (submittedAt || createdAt).
   */
  async aggregateMetrics({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    assignedServiceCenterId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
    productLookup = null,
  } = {}) {
    const { claims, registeredProducts, products } = getStore();
    const regById = new Map(registeredProducts.map((r) => [r.id, r]));
    const prodById = new Map(products.map((p) => [p.id, p]));
    const awaitingStatuses = new Set([
      CLAIM_STATUSES.SUBMITTED,
      CLAIM_STATUSES.UNDER_REVIEW,
      CLAIM_STATUSES.MORE_INFO_REQUIRED,
    ]);
    const activeSet = new Set(ACTIVE_CLAIM_STATUSES);

    let totalClaims = 0;
    let awaitingReview = 0;
    let openClaims = 0;
    let approvedClaims = 0;
    let rejectedClaims = 0;
    let resolvedClaims = 0;
    let closedClaims = 0;
    let cancelledClaims = 0;
    let resolutionDurationSumMs = 0;
    let resolutionDurationCount = 0;

    const statusCounts = {};
    const categoryCounts = {};
    const issueCategoryCounts = {};
    const periodMap = new Map();
    const matching = [];

    for (const c of claims) {
      if (customerId && c.customerId !== customerId) continue;
      if (manufacturerId && c.manufacturerId !== manufacturerId) continue;
      if (retailerId && c.retailerId !== retailerId) continue;
      if (assignedServiceCenterId && c.assignedServiceCenterId !== assignedServiceCenterId) continue;

      const eventDate = c.submittedAt || c.createdAt;
      if (!isWithinRange(eventDate, fromDate, toDate)) continue;

      matching.push(c);
      totalClaims += 1;

      statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
      issueCategoryCounts[c.issueCategory] = (issueCategoryCounts[c.issueCategory] || 0) + 1;

      const reg = regById.get(c.registeredProductId);
      const prod = reg ? prodById.get(reg.productId) : null;
      const prodCategory = prod?.category || c.issueCategory || 'Uncategorized';
      categoryCounts[prodCategory] = (categoryCounts[prodCategory] || 0) + 1;

      if (awaitingStatuses.has(c.status)) awaitingReview += 1;
      if (activeSet.has(c.status)) openClaims += 1;

      const wasApproved =
        c.status === CLAIM_STATUSES.APPROVED ||
        c.reviewDecision?.decision === 'Approved' ||
        [
          CLAIM_STATUSES.SERVICE_ASSIGNED,
          CLAIM_STATUSES.INSPECTION_IN_PROGRESS,
          CLAIM_STATUSES.REPAIR_IN_PROGRESS,
          CLAIM_STATUSES.RESOLVED,
          CLAIM_STATUSES.CLOSED,
        ].includes(c.status);
      if (wasApproved) approvedClaims += 1;

      if (c.status === CLAIM_STATUSES.REJECTED) rejectedClaims += 1;
      if (c.status === CLAIM_STATUSES.RESOLVED) resolvedClaims += 1;
      if (c.status === CLAIM_STATUSES.CLOSED) closedClaims += 1;
      if (c.status === CLAIM_STATUSES.CANCELLED) cancelledClaims += 1;

      if (
        (c.status === CLAIM_STATUSES.RESOLVED || c.status === CLAIM_STATUSES.CLOSED) &&
        c.resolvedAt &&
        eventDate
      ) {
        const diffMs = new Date(c.resolvedAt).getTime() - new Date(eventDate).getTime();
        if (diffMs >= 0) {
          resolutionDurationSumMs += diffMs;
          resolutionDurationCount += 1;
        }
      }

      const bucketKey = granularity === 'day' ? toUtcDayKey(eventDate) : toUtcMonthKey(eventDate);
      if (!periodMap.has(bucketKey)) {
        periodMap.set(bucketKey, { period: bucketKey, total: 0, approved: 0, rejected: 0, resolved: 0 });
      }
      const bucket = periodMap.get(bucketKey);
      bucket.total += 1;
      if (wasApproved) bucket.approved += 1;
      if (c.status === CLAIM_STATUSES.REJECTED) bucket.rejected += 1;
      if (c.status === CLAIM_STATUSES.RESOLVED || c.status === CLAIM_STATUSES.CLOSED) {
        bucket.resolved += 1;
      }
    }

    matching.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

    const avgResolutionHours =
      resolutionDurationCount > 0
        ? Number((resolutionDurationSumMs / resolutionDurationCount / (1000 * 60 * 60)).toFixed(2))
        : null;
    const avgResolutionDays =
      avgResolutionHours !== null ? Number((avgResolutionHours / 24).toFixed(2)) : null;

    const trends = Array.from(periodMap.values()).sort((a, b) => a.period.localeCompare(b.period));

    return {
      totalClaims,
      awaitingReview,
      openClaims,
      approvedClaims,
      rejectedClaims,
      resolvedClaims: resolvedClaims + closedClaims,
      closedClaims,
      cancelledClaims,
      avgResolutionHours,
      avgResolutionDays,
      resolvedSampleSize: resolutionDurationCount,
      statusCounts,
      categoryCounts,
      issueCategoryCounts,
      trends,
      recentClaims: matching.slice(0, 8),
    };
  }
}

module.exports = new MemoryClaimRepository();
