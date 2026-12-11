const { getStore, generateId } = require('./store');

class MemoryWarrantyPolicyRepository {
  async findById(id) {
    const { warrantyPolicies } = getStore();
    return warrantyPolicies.find((p) => p.id === id) || null;
  }

  async findByManufacturerAndCode(manufacturerId, policyCode) {
    const code = String(policyCode || '').trim().toUpperCase();
    const { warrantyPolicies } = getStore();
    return (
      warrantyPolicies.find(
        (p) => p.manufacturerId === manufacturerId && p.policyCode.toUpperCase() === code
      ) || null
    );
  }

  async list({
    manufacturerId = '',
    productId = '',
    category = '',
    status = '',
    search = '',
    page = 1,
    limit = 20,
  } = {}) {
    const { warrantyPolicies } = getStore();
    let filtered = [...warrantyPolicies];

    if (manufacturerId) {
      filtered = filtered.filter((p) => p.manufacturerId === manufacturerId);
    }
    if (productId) {
      filtered = filtered.filter(
        (p) => Array.isArray(p.productIds) && p.productIds.includes(productId)
      );
    }
    if (category) {
      const c = category.toLowerCase();
      filtered = filtered.filter((p) => (p.category || '').toLowerCase() === c);
    }
    if (status) {
      filtered = filtered.filter((p) => p.status === status);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.policyCode.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
      );
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);
    return { items, total, page, limit };
  }

  async create(data) {
    const { warrantyPolicies } = getStore();
    const now = new Date();
    const record = {
      id: generateId('pol'),
      manufacturerId: data.manufacturerId,
      name: data.name,
      policyCode: String(data.policyCode).toUpperCase(),
      productIds: Array.isArray(data.productIds) ? data.productIds : [],
      category: data.category || '',
      durationMonths: data.durationMonths,
      startRule: data.startRule,
      coverage: Array.isArray(data.coverage) ? data.coverage : [],
      exclusions: Array.isArray(data.exclusions) ? data.exclusions : [],
      terms: data.terms,
      effectiveFrom: data.effectiveFrom,
      effectiveUntil: data.effectiveUntil || null,
      policyVersion: 1,
      status: data.status,
      createdAt: now,
      updatedAt: now,
    };
    warrantyPolicies.push(record);
    return record;
  }

  async updateById(id, updates) {
    const policy = await this.findById(id);
    if (!policy) return null;
    Object.assign(policy, updates, { updatedAt: new Date() });
    return policy;
  }

  async countByScope({ manufacturerId = '' } = {}) {
    const { warrantyPolicies } = getStore();
    let total = 0;
    let active = 0;
    for (const pol of warrantyPolicies) {
      if (manufacturerId && pol.manufacturerId !== manufacturerId) continue;
      total += 1;
      if (pol.status === 'Active') active += 1;
    }
    return { total, active };
  }
}

module.exports = new MemoryWarrantyPolicyRepository();
