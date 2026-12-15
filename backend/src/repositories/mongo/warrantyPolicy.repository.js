const WarrantyPolicyModel = require('../../models/WarrantyPolicy.model');
const {
  isValidObjectId,
  toObjectId,
  escapeRegex,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['manufacturerId'],
  objectIdArrayFields: ['productIds'],
};

class MongoWarrantyPolicyRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await WarrantyPolicyModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByManufacturerAndCode(manufacturerId, policyCode) {
    if (!isValidObjectId(manufacturerId)) return null;
    const code = String(policyCode || '').trim().toUpperCase();
    if (!code) return null;
    const doc = await WarrantyPolicyModel.findOne({
      manufacturerId,
      policyCode: code,
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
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
    const filter = {};
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { items: [], total: 0, page: 1, limit };
      filter.manufacturerId = manufacturerId;
    }
    if (productId) {
      if (!isValidObjectId(productId)) return { items: [], total: 0, page: 1, limit };
      filter.productIds = productId;
    }
    if (category) {
      filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
    }
    if (status) {
      filter.status = status;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { policyCode: regex }, { category: regex }];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      WarrantyPolicyModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      WarrantyPolicyModel.countDocuments(filter),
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
      const validProductIds = Array.isArray(data.productIds)
        ? data.productIds.map(toObjectId).filter(Boolean)
        : [];
      const created = await WarrantyPolicyModel.create({
        manufacturerId: data.manufacturerId,
        name: data.name,
        policyCode: String(data.policyCode).toUpperCase(),
        productIds: validProductIds,
        category: data.category || '',
        durationMonths: data.durationMonths,
        startRule: data.startRule,
        coverage: Array.isArray(data.coverage) ? data.coverage : [],
        exclusions: Array.isArray(data.exclusions) ? data.exclusions : [],
        terms: data.terms,
        effectiveFrom: data.effectiveFrom,
        effectiveUntil: data.effectiveUntil || null,
        policyVersion: data.policyVersion || 1,
        status: data.status,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Policy code already exists in your catalog');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const payload = { ...updates };
      if (Array.isArray(payload.productIds)) {
        payload.productIds = payload.productIds.map(toObjectId).filter(Boolean);
      }
      if (payload.policyCode) {
        payload.policyCode = String(payload.policyCode).toUpperCase();
      }
      const updated = await WarrantyPolicyModel.findByIdAndUpdate(
        id,
        { $set: payload },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Policy code already exists in your catalog');
    }
  }

  async countByScope({ manufacturerId = '' } = {}) {
    const filter = {};
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { total: 0, active: 0 };
      filter.manufacturerId = manufacturerId;
    }

    const [total, active] = await Promise.all([
      WarrantyPolicyModel.countDocuments(filter),
      WarrantyPolicyModel.countDocuments({ ...filter, status: 'Active' }),
    ]);

    return { total, active };
  }
}

module.exports = new MongoWarrantyPolicyRepository();
