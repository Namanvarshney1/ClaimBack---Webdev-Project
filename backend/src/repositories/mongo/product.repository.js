const ProductModel = require('../../models/Product.model');
const {
  isValidObjectId,
  toObjectId,
  escapeRegex,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['manufacturerId'],
  mapFields: ['specifications'],
};

class MongoProductRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await ProductModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByManufacturerAndModel(manufacturerId, modelNumber) {
    if (!isValidObjectId(manufacturerId)) return null;
    const trimmed = String(modelNumber || '').trim();
    if (!trimmed) return null;
    const doc = await ProductModel.findOne({
      manufacturerId,
      modelNumber: new RegExp(`^${escapeRegex(trimmed)}$`, 'i'),
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async list({
    manufacturerId = '',
    manufacturerIds = null,
    category = '',
    status = '',
    visibleOnly = false,
    search = '',
    page = 1,
    limit = 20,
  } = {}) {
    const filter = {};
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { items: [], total: 0, page: 1, limit };
      filter.manufacturerId = manufacturerId;
    }
    if (Array.isArray(manufacturerIds)) {
      const validIds = manufacturerIds.map(toObjectId).filter(Boolean);
      filter.manufacturerId = { $in: validIds };
    }
    if (category) {
      filter.category = new RegExp(`^${escapeRegex(category)}$`, 'i');
    }
    if (status) {
      filter.status = status;
    }
    if (visibleOnly) {
      filter.isVisible = { $ne: false };
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: regex },
        { modelNumber: regex },
        { brand: regex },
        { category: regex },
      ];
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      ProductModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
      ProductModel.countDocuments(filter),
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
      const created = await ProductModel.create({
        manufacturerId: data.manufacturerId,
        name: data.name,
        brand: data.brand,
        category: data.category,
        modelNumber: data.modelNumber,
        description: data.description,
        specifications: data.specifications || {},
        image: data.image || 'laptop',
        serialNumberRules: data.serialNumberRules || {
          required: true,
          uniquenessScope: 'manufacturer_product',
          pattern: '',
          exampleFormat: '',
        },
        status: data.status,
        isVisible: data.isVisible !== undefined ? Boolean(data.isVisible) : true,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Model number already exists in your catalog');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await ProductModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Model number already exists in your catalog');
    }
  }

  async countByScope({ manufacturerId = '' } = {}) {
    const filter = {};
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { total: 0, active: 0 };
      filter.manufacturerId = manufacturerId;
    }

    const [total, active] = await Promise.all([
      ProductModel.countDocuments(filter),
      ProductModel.countDocuments({ ...filter, status: 'Active' }),
    ]);

    return { total, active };
  }
}

module.exports = new MongoProductRepository();
