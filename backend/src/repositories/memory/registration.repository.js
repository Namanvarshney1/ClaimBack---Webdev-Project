const { getStore, generateId } = require('./store');
const { isWithinRange, toUtcDayKey, toUtcMonthKey } = require('../../utils/dateRange');

class MemoryRegistrationRepository {
  async findById(id) {
    const { registeredProducts } = getStore();
    return registeredProducts.find((r) => r.id === id) || null;
  }

  async findByQrToken(qrToken) {
    const { registeredProducts } = getStore();
    return registeredProducts.find((r) => r.qrVerificationToken === qrToken) || null;
  }

  async findDuplicates({ serialNumber, productId, manufacturerId, scope }) {
    const normalizedSerial = String(serialNumber || '').trim().toLowerCase();
    const { registeredProducts } = getStore();

    return registeredProducts.filter((r) => {
      if (r.verificationStatus === 'Rejected') return false;
      if (r.serialNumber.trim().toLowerCase() !== normalizedSerial) return false;
      if (scope === 'global') return true;
      if (scope === 'manufacturer') return r.manufacturerId === manufacturerId;
      return r.manufacturerId === manufacturerId && r.productId === productId;
    });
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
    const { registeredProducts } = getStore();
    let filtered = [...registeredProducts];

    if (customerId) {
      filtered = filtered.filter((r) => r.customerId === customerId);
    }
    if (manufacturerId) {
      filtered = filtered.filter((r) => r.manufacturerId === manufacturerId);
    }
    if (retailerId) {
      filtered = filtered.filter((r) => r.retailerId === retailerId);
    }
    if (verificationStatus) {
      filtered = filtered.filter((r) => r.verificationStatus === verificationStatus);
    }
    if (warrantyStatus) {
      filtered = filtered.filter((r) => r.warrantyStatus === warrantyStatus);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.registrationRef.toLowerCase().includes(q) ||
          r.serialNumber.toLowerCase().includes(q)
      );
    }

    // Sort newest first
    filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const total = filtered.length;
    const start = (safePage - 1) * safeLimit;
    const items = filtered.slice(start, start + safeLimit);
    return { items, total, page: safePage, limit: safeLimit };
  }

  async nextRegistrationRef() {
    const { registeredProducts } = getStore();
    const year = new Date().getUTCFullYear();
    const existingRefs = new Set(registeredProducts.map((r) => r.registrationRef));
    let num = 1001 + registeredProducts.length;
    while (existingRefs.has(`REG-${year}-${num}`)) {
      num += 1;
    }
    return `REG-${year}-${num}`;
  }

  async create(data) {
    const { registeredProducts } = getStore();
    const now = new Date();
    const record = {
      id: generateId('reg'),
      registrationRef: data.registrationRef,
      customerId: data.customerId,
      manufacturerId: data.manufacturerId,
      productId: data.productId,
      retailerId: data.retailerId || null,
      serialNumber: data.serialNumber,
      purchaseDate: data.purchaseDate,
      warrantyStartDate: data.warrantyStartDate,
      warrantyExpiryDate: data.warrantyExpiryDate,
      warrantyPolicyId: data.warrantyPolicyId,
      warrantyPolicySnapshot: data.warrantyPolicySnapshot,
      invoiceId: data.invoiceId || null,
      verificationStatus: data.verificationStatus,
      warrantyStatus: data.warrantyStatus,
      qrVerificationToken: data.qrVerificationToken || null,
      verifiedAt: data.verifiedAt || null,
      verifiedBy: data.verifiedBy || null,
      rejectionReason: data.rejectionReason || '',
      correctionRequests: Array.isArray(data.correctionRequests) ? data.correctionRequests : [],
      createdAt: now,
      updatedAt: now,
    };
    registeredProducts.push(record);
    return record;
  }

  async updateById(id, updates) {
    const record = await this.findById(id);
    if (!record) return null;
    Object.assign(record, updates, { updatedAt: new Date() });
    return record;
  }

  /**
   * Repository-level aggregation for product registrations within authorized scope & UTC date range.
   */
  async aggregateMetrics({
    customerId = '',
    manufacturerId = '',
    retailerId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
    now = new Date(),
  } = {}) {
    const { registeredProducts } = getStore();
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
    const matching = [];

    for (const r of registeredProducts) {
      if (customerId && r.customerId !== customerId) continue;
      if (manufacturerId && r.manufacturerId !== manufacturerId) continue;
      if (retailerId && r.retailerId !== retailerId) continue;

      if (!isWithinRange(r.createdAt, fromDate, toDate)) continue;

      matching.push(r);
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

    matching.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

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
      recentRegistrations: matching.slice(0, 8),
    };
  }

  async listBatch({ offset = 0, limit = 50 } = {}) {
    const { registeredProducts } = getStore();
    const total = registeredProducts.length;
    const items = registeredProducts.slice(offset, offset + limit);
    return { items, total, hasMore: offset + items.length < total };
  }
}

module.exports = new MemoryRegistrationRepository();
