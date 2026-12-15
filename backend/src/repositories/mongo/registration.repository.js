const RegisteredProductModel = require('../../models/RegisteredProduct.model');
const { toUtcDayKey, toUtcMonthKey } = require('../../utils/dateRange');
const {
  isValidObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
  nextSequence,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: [
    'customerId',
    'manufacturerId',
    'productId',
    'retailerId',
    'warrantyPolicyId',
    'invoiceId',
    'verifiedBy',
  ],
};

function serializeRegistrationDoc(doc) {
  const serialized = serializeDoc(doc, SERIALIZE_OPTS);
  if (!serialized) return null;
  if (Array.isArray(serialized.correctionRequests)) {
    serialized.correctionRequests = serialized.correctionRequests.map((req) => ({
      ...req,
      requestedBy: req.requestedBy ? String(req.requestedBy) : null,
    }));
  }
  return serialized;
}

class MongoRegistrationRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await RegisteredProductModel.findById(id).lean();
    return serializeRegistrationDoc(doc);
  }

  async findByQrToken(qrToken) {
    if (!qrToken) return null;
    const doc = await RegisteredProductModel.findOne({ qrVerificationToken: qrToken }).lean();
    return serializeRegistrationDoc(doc);
  }

  async findDuplicates({ serialNumber, productId, manufacturerId, scope }) {
    const trimmed = String(serialNumber || '').trim();
    if (!trimmed) return [];

    const filter = {
      verificationStatus: { $ne: 'Rejected' },
      serialNumber: new RegExp(`^${escapeRegex(trimmed)}$`, 'i'),
    };

    if (scope === 'manufacturer') {
      if (!isValidObjectId(manufacturerId)) return [];
      filter.manufacturerId = manufacturerId;
    } else if (scope !== 'global') {
      if (!isValidObjectId(manufacturerId) || !isValidObjectId(productId)) return [];
      filter.manufacturerId = manufacturerId;
      filter.productId = productId;
    }

    const docs = await RegisteredProductModel.find(filter).lean();
    return docs.map(serializeRegistrationDoc);
  }

  async list({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    verificationStatus = '',
    warrantyStatus = '',
    search = '',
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
    if (verificationStatus) filter.verificationStatus = verificationStatus;
    if (warrantyStatus) filter.warrantyStatus = warrantyStatus;
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ registrationRef: regex }, { serialNumber: regex }];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      RegisteredProductModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      RegisteredProductModel.countDocuments(filter),
    ]);

    return {
      items: docs.map(serializeRegistrationDoc),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async nextRegistrationRef() {
    const year = new Date().getUTCFullYear();
    const counterKey = `registration_ref_${year}`;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const seq = await nextSequence(counterKey);
      const ref = `REG-${year}-${1000 + seq}`;
      const exists = await RegisteredProductModel.exists({ registrationRef: ref });
      if (!exists) return ref;
    }
    return `REG-${year}-${Date.now()}`;
  }

  async create(data) {
    try {
      const created = await RegisteredProductModel.create({
        registrationRef: data.registrationRef,
        customerId: data.customerId,
        manufacturerId: data.manufacturerId,
        productId: data.productId,
        retailerId: isValidObjectId(data.retailerId) ? data.retailerId : null,
        serialNumber: data.serialNumber,
        purchaseDate: data.purchaseDate,
        warrantyStartDate: data.warrantyStartDate,
        warrantyExpiryDate: data.warrantyExpiryDate,
        warrantyPolicyId: data.warrantyPolicyId,
        warrantyPolicySnapshot: data.warrantyPolicySnapshot,
        invoiceId: isValidObjectId(data.invoiceId) ? data.invoiceId : null,
        verificationStatus: data.verificationStatus,
        warrantyStatus: data.warrantyStatus,
        qrVerificationToken: data.qrVerificationToken || undefined,
        verifiedAt: data.verifiedAt || null,
        verifiedBy: isValidObjectId(data.verifiedBy) ? data.verifiedBy : null,
        rejectionReason: data.rejectionReason || '',
        correctionRequests: Array.isArray(data.correctionRequests) ? data.correctionRequests : [],
      });
      return serializeRegistrationDoc(created);
    } catch (err) {
      rethrowMongoError(err, 'Registration reference or QR verification token conflict');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const payload = { ...updates };
      if (payload.qrVerificationToken === null) {
        payload.qrVerificationToken = undefined;
      }
      const updateOp =
        updates.qrVerificationToken === null
          ? { $set: payload, $unset: { qrVerificationToken: '' } }
          : { $set: payload };
      if (updates.qrVerificationToken === null) {
        delete updateOp.$set.qrVerificationToken;
      }

      const updated = await RegisteredProductModel.findByIdAndUpdate(id, updateOp, {
        returnDocument: 'after',
        runValidators: true,
      }).lean();
      return serializeRegistrationDoc(updated);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update registration');
    }
  }

  async aggregateMetrics({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
    now = new Date(),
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
    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) match.createdAt = dateRange;

    const matching = await RegisteredProductModel.find(match)
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();

    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const nowMs = now.getTime();

    let totalRegistrations = 0;
    let verifiedCount = 0;
    let pendingVerificationCount = 0;
    let rejectedCount = 0;
    let activeWarranties = 0;
    let expiringSoonCount = 0;
    let expiredWarranties = 0;

    const verificationCounts = {};
    const warrantyStatusCounts = {};
    const periodMap = new Map();

    for (const r of matching) {
      totalRegistrations += 1;
      verificationCounts[r.verificationStatus] = (verificationCounts[r.verificationStatus] || 0) + 1;
      warrantyStatusCounts[r.warrantyStatus] = (warrantyStatusCounts[r.warrantyStatus] || 0) + 1;

      if (r.verificationStatus === 'Verified') verifiedCount += 1;
      else if (r.verificationStatus === 'Pending Verification') pendingVerificationCount += 1;
      else if (r.verificationStatus === 'Rejected') rejectedCount += 1;

      if (r.warrantyStatus === 'Active') {
        activeWarranties += 1;
        if (r.warrantyExpiryDate) {
          const expMs = new Date(r.warrantyExpiryDate).getTime();
          if (expMs >= nowMs && expMs - nowMs <= thirtyDaysMs) {
            expiringSoonCount += 1;
          }
        }
      } else if (r.warrantyStatus === 'Expired') {
        expiredWarranties += 1;
      }

      const bucketKey = granularity === 'day' ? toUtcDayKey(r.createdAt) : toUtcMonthKey(r.createdAt);
      if (!periodMap.has(bucketKey)) {
        periodMap.set(bucketKey, { period: bucketKey, total: 0, verified: 0, pending: 0, rejected: 0 });
      }
      const bucket = periodMap.get(bucketKey);
      bucket.total += 1;
      if (r.verificationStatus === 'Verified') bucket.verified += 1;
      else if (r.verificationStatus === 'Pending Verification') bucket.pending += 1;
      else if (r.verificationStatus === 'Rejected') bucket.rejected += 1;
    }

    return {
      totalRegistrations,
      verifiedCount,
      pendingVerificationCount,
      rejectedCount,
      activeWarranties,
      expiringSoonCount,
      expiredWarranties,
      verificationCounts,
      warrantyStatusCounts,
      trends: Array.from(periodMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
      recentRegistrations: matching.slice(0, 8).map(serializeRegistrationDoc),
    };
  }

  _emptyAggregation() {
    return {
      totalRegistrations: 0,
      verifiedCount: 0,
      pendingVerificationCount: 0,
      rejectedCount: 0,
      activeWarranties: 0,
      expiringSoonCount: 0,
      expiredWarranties: 0,
      verificationCounts: {},
      warrantyStatusCounts: {},
      trends: [],
      recentRegistrations: [],
    };
  }

  async listBatch({ offset = 0, limit = 50 } = {}) {
    const safeOffset = Math.max(0, Number(offset) || 0);
    const safeLimit = Math.max(1, Number(limit) || 50);

    const [docs, total] = await Promise.all([
      RegisteredProductModel.find({}).sort({ _id: 1 }).skip(safeOffset).limit(safeLimit).lean(),
      RegisteredProductModel.countDocuments({}),
    ]);

    return {
      items: docs.map(serializeRegistrationDoc),
      total,
      hasMore: safeOffset + docs.length < total,
    };
  }
}

module.exports = new MongoRegistrationRepository();
