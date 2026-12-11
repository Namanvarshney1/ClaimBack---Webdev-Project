const { getStore, generateId } = require('./store');

class MemoryProductRepository {
  async findById(id) {
    const { products } = getStore();
    return products.find((p) => p.id === id) || null;
  }

  async findByManufacturerAndModel(manufacturerId, modelNumber) {
    const normalized = String(modelNumber || '').trim().toLowerCase();
    const { products } = getStore();
    return (
      products.find(
        (p) =>
          p.manufacturerId === manufacturerId &&
          p.modelNumber.trim().toLowerCase() === normalized
      ) || null
    );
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
    const { products } = getStore();
    let filtered = [...products];

    if (manufacturerId) {
      filtered = filtered.filter((p) => p.manufacturerId === manufacturerId);
    }
    if (Array.isArray(manufacturerIds)) {
      const idSet = new Set(manufacturerIds);
      filtered = filtered.filter((p) => idSet.has(p.manufacturerId));
    }
    if (category) {
      const c = category.toLowerCase();
      filtered = filtered.filter((p) => p.category.toLowerCase() === c);
    }
    if (status) {
      filtered = filtered.filter((p) => p.status === status);
    }
    if (visibleOnly) {
      filtered = filtered.filter((p) => p.isVisible !== false);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.modelNumber.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);
    return { items, total, page, limit };
  }

  async create(data) {
    const { products } = getStore();
    const now = new Date();
    const record = {
      id: generateId('prd'),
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
      createdAt: now,
      updatedAt: now,
    };
    products.push(record);
    return record;
  }

  async updateById(id, updates) {
    const product = await this.findById(id);
    if (!product) return null;
    Object.assign(product, updates, { updatedAt: new Date() });
    return product;
  }

  async countByScope({ manufacturerId = '' } = {}) {
    const { products } = getStore();
    let total = 0;
    let active = 0;
    for (const p of products) {
      if (manufacturerId && p.manufacturerId !== manufacturerId) continue;
      total += 1;
      if (p.status === 'Active') active += 1;
    }
    return { total, active };
  }
}

module.exports = new MemoryProductRepository();
