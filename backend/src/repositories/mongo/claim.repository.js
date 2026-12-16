const ClaimModel = require('../../models/Claim.model');
const RegisteredProductModel = require('../../models/RegisteredProduct.model');
const ProductModel = require('../../models/Product.model');
const { ACTIVE_CLAIM_STATUSES, CLAIM_STATUSES } = require('../../config/constants');
const { toUtcMonthKey, toUtcDayKey } = require('../../utils/dateRange');
const {
  isValidObjectId,
  toObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
  nextSequence,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: [
    'customerId',
    'registeredProductId',
    'manufacturerId',
    'retailerId',
    'assignedServiceCenterId',
  ],
  objectIdArrayFields: ['evidence'],
};

class MongoClaimRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await ClaimModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByClaimNumber(claimNumber) {
    const normalized = String(claimNumber || '').trim().toUpperCase();
    if (!normalized) return null;
    const doc = await ClaimModel.findOne({ claimNumber: normalized }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findActiveByRegisteredProduct(registeredProductId) {
    if (!isValidObjectId(registeredProductId)) return null;
    const doc = await ClaimModel.findOne({
      registeredProductId,
      status: { $in: ACTIVE_CLAIM_STATUSES },
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async nextClaimNumber() {
    const year = new Date().getUTCFullYear();
    const counterKey = `claim_number_${year}`;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const seq = await nextSequence(counterKey);
      const candidate = `CB-${year}-${String(seq).padStart(6, '0')}`;
      const exists = await ClaimModel.exists({ claimNumber: candidate });
      if (!exists) return candidate;
    }
    for (let suffix = 0; suffix < 10; suffix += 1) {
      const fallback = `CB-${year}-${String((Date.now() + suffix) % 1000000).padStart(6, '0')}`;
      const exists = await ClaimModel.exists({ claimNumber: fallback });
      if (!exists) return fallback;
    }
    return `CB-${year}-${String(Date.now()).slice(-6)}`;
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
    const filter = {};
    if (customerId) {
      if (!isValidObjectId(customerId)) return { items: [], total: 0, page: 1, limit };
      filter.customerId = customerId;
    }
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { items: [], total: 0, page: 1, limit };
      filter.manufacturerId = manufacturerId;
    }
    if (retailerId) {
      if (!isValidObjectId(retailerId)) return { items: [], total: 0, page: 1, limit };
      filter.retailerId = retailerId;
    }
    if (assignedServiceCenterId) {
      if (!isValidObjectId(assignedServiceCenterId)) return { items: [], total: 0, page: 1, limit };
      filter.assignedServiceCenterId = assignedServiceCenterId;
    }
    if (registeredProductId) {
      if (!isValidObjectId(registeredProductId)) return { items: [], total: 0, page: 1, limit };
      filter.registeredProductId = registeredProductId;
    }
    if (status) filter.status = status;
    if (issueCategory) filter.issueCategory = issueCategory;

    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) filter.submittedAt = dateRange;

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ claimNumber: regex }, { issueCategory: regex }, { description: regex }];
    }

    const dir = sortOrder === 'asc' ? 1 : -1;
    let sort = { createdAt: dir };
    if (sortBy === 'claimNumber') sort = { claimNumber: dir };
    else if (sortBy === 'status') sort = { status: dir };

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      ClaimModel.find(filter).sort(sort).skip(skip).limit(safeLimit).lean(),
      ClaimModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => serializeDoc(d, SERIALIZE_OPTS)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async create(data) {
    try {
      const validEvidence = Array.isArray(data.evidence)
        ? data.evidence.map(toObjectId).filter(Boolean)
        : [];
      const created = await ClaimModel.create({
        claimNumber: String(data.claimNumber).toUpperCase(),
        customerId: data.customerId,
        registeredProductId: data.registeredProductId,
        manufacturerId: data.manufacturerId,
        retailerId: isValidObjectId(data.retailerId) ? data.retailerId : null,
        issueCategory: data.issueCategory,
        description: data.description,
        issueDate: data.issueDate,
        preferredServiceMethod: data.preferredServiceMethod || 'Authorized Service Center',
        evidence: validEvidence,
        eligibilityResult: data.eligibilityResult,
        eligibilityReason: Array.isArray(data.eligibilityReason) ? data.eligibilityReason : [],
        eligibilityContext: data.eligibilityContext || {},
        status: data.status,
        reviewDecision: data.reviewDecision || null,
        rejectionReason: data.rejectionReason || '',
        holdReason: data.holdReason || '',
        infoRequests: Array.isArray(data.infoRequests) ? data.infoRequests : [],
        cancellationInfo: data.cancellationInfo || null,
        assignedServiceCenterId: isValidObjectId(data.assignedServiceCenterId)
          ? data.assignedServiceCenterId
          : null,
        submittedAt: data.submittedAt || new Date(),
        resolvedAt: data.resolvedAt || null,
        closedAt: data.closedAt || null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Claim reference already exists');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const payload = { ...updates };
      if (Array.isArray(payload.evidence)) {
        payload.evidence = payload.evidence.map(toObjectId).filter(Boolean);
      }
      const updated = await ClaimModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update claim record');
    }
  }

  async aggregateMetrics({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    assignedServiceCenterId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
  } = {}) {
    const match = {};
    if (customerId) {
      if (!isValidObjectId(customerId)) return this._emptyAggregation();
      match.customerId = customerId;
    }
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return this._emptyAggregation();
      match.manufacturerId = manufacturerId;
    }
    if (retailerId) {
      if (!isValidObjectId(retailerId)) return this._emptyAggregation();
      match.retailerId = retailerId;
    }
    if (assignedServiceCenterId) {
      if (!isValidObjectId(assignedServiceCenterId)) return this._emptyAggregation();
      match.assignedServiceCenterId = assignedServiceCenterId;
    }

    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) {
      match.$or = [
        { submittedAt: dateRange },
        { submittedAt: null, createdAt: dateRange },
      ];
    }

    const matching = await ClaimModel.find(match).sort({ updatedAt: -1, createdAt: -1 }).lean();

    const regIds = Array.from(
      new Set(matching.map((c) => (c.registeredProductId ? String(c.registeredProductId) : null)).filter(Boolean))
    );
    const regs =
      regIds.length > 0
        ? await RegisteredProductModel.find({ _id: { $in: regIds } }).select('_id productId').lean()
        : [];
    const regProductMap = new Map(regs.map((r) => [String(r._id), r.productId ? String(r.productId) : null]));
    const prodIds = Array.from(new Set(Array.from(regProductMap.values()).filter(Boolean)));
    const prods =
      prodIds.length > 0
        ? await ProductModel.find({ _id: { $in: prodIds } }).select('_id category').lean()
        : [];
    const prodCatMap = new Map(prods.map((p) => [String(p._id), p.category]));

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

    for (const c of matching) {
      const eventDate = c.submittedAt || c.createdAt;
      totalClaims += 1;

      statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
      issueCategoryCounts[c.issueCategory] = (issueCategoryCounts[c.issueCategory] || 0) + 1;

      const prodId = regProductMap.get(String(c.registeredProductId));
      const prodCategory = (prodId && prodCatMap.get(prodId)) || c.issueCategory || 'Uncategorized';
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

    const avgResolutionHours =
      resolutionDurationCount > 0
        ? Number((resolutionDurationSumMs / resolutionDurationCount / (1000 * 60 * 60)).toFixed(2))
        : null;
    const avgResolutionDays =
      avgResolutionHours !== null ? Number((avgResolutionHours / 24).toFixed(2)) : null;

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
      trends: Array.from(periodMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
      recentClaims: matching.slice(0, 8).map((d) => serializeDoc(d, SERIALIZE_OPTS)),
    };
  }

  _emptyAggregation() {
    return {
      totalClaims: 0,
      awaitingReview: 0,
      openClaims: 0,
      approvedClaims: 0,
      rejectedClaims: 0,
      resolvedClaims: 0,
      closedClaims: 0,
      cancelledClaims: 0,
      avgResolutionHours: null,
      avgResolutionDays: null,
      resolvedSampleSize: 0,
      statusCounts: {},
      categoryCounts: {},
      issueCategoryCounts: {},
      trends: [],
      recentClaims: [],
    };
  }
}

module.exports = new MongoClaimRepository();
