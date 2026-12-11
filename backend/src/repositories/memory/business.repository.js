const { getStore, generateId } = require('./store');
const { normalizeEmail } = require('../../utils/sanitize');
const { isWithinRange } = require('../../utils/dateRange');

class MemoryBusinessRepository {
  async findById(id) {
    const { businesses } = getStore();
    return businesses.find((b) => b.id === id) || null;
  }

  async findByEmail(email) {
    const normalized = normalizeEmail(email);
    const { businesses } = getStore();
    return businesses.find((b) => b.email === normalized) || null;
  }

  async list({ ids = null, businessType = '', status = '', search = '', page = 1, limit = 20 } = {}) {
    const { businesses } = getStore();
    let filtered = [...businesses];

    if (Array.isArray(ids)) {
      const idSet = new Set(ids);
      filtered = filtered.filter((b) => idSet.has(b.id));
    }
    if (businessType) {
      filtered = filtered.filter((b) => b.businessType === businessType);
    }
    if (status) {
      filtered = filtered.filter((b) => b.status === status);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.email.toLowerCase().includes(q) ||
          (b.country && b.country.toLowerCase().includes(q))
      );
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return { items, total, page, limit };
  }

  async create(data) {
    const { businesses } = getStore();
    const now = new Date();
    const record = {
      id: generateId('biz'),
      name: data.name,
      businessType: data.businessType,
      email: normalizeEmail(data.email),
      phone: data.phone || '',
      address: data.address || {},
      country: data.country || '',
      registrationDetails: data.registrationDetails || '',
      status: data.status,
      createdAt: now,
      updatedAt: now,
    };
    businesses.push(record);
    return record;
  }

  async updateById(id, updates) {
    const business = await this.findById(id);
    if (!business) return null;
    Object.assign(business, updates, { updatedAt: new Date() });
    return business;
  }

  async aggregateSummary({ fromDate = null, toDate = null } = {}) {
    const { businesses } = getStore();
    let totalBusinesses = 0;
    let activeBusinesses = 0;
    let pendingBusinesses = 0;
    let suspendedBusinesses = 0;
    const byType = {};
    const byStatus = {};

    for (const b of businesses) {
      if (!isWithinRange(b.createdAt, fromDate, toDate)) continue;
      totalBusinesses += 1;
      byType[b.businessType] = (byType[b.businessType] || 0) + 1;
      byStatus[b.status] = (byStatus[b.status] || 0) + 1;
      if (b.status === 'Active') activeBusinesses += 1;
      else if (b.status === 'Pending Verification') pendingBusinesses += 1;
      else if (b.status === 'Suspended') suspendedBusinesses += 1;
    }

    return {
      totalBusinesses,
      activeBusinesses,
      pendingBusinesses,
      suspendedBusinesses,
      byType,
      byStatus,
    };
  }
}

module.exports = new MemoryBusinessRepository();
