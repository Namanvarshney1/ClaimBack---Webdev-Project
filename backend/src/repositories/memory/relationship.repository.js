const { getStore, generateId } = require('./store');

class MemoryRelationshipRepository {
  async findById(id) {
    const { businessRelationships } = getStore();
    return businessRelationships.find((r) => r.id === id) || null;
  }

  async findExisting(sourceBusinessId, targetBusinessId, relationshipType) {
    const { businessRelationships } = getStore();
    return (
      businessRelationships.find(
        (r) =>
          r.sourceBusinessId === sourceBusinessId &&
          r.targetBusinessId === targetBusinessId &&
          r.relationshipType === relationshipType
      ) || null
    );
  }

  async findByBusinessId(businessId) {
    const { businessRelationships } = getStore();
    return businessRelationships.filter(
      (r) => r.sourceBusinessId === businessId || r.targetBusinessId === businessId
    );
  }

  async create(data) {
    const { businessRelationships } = getStore();
    const now = new Date();
    const record = {
      id: generateId('rel'),
      sourceBusinessId: data.sourceBusinessId,
      targetBusinessId: data.targetBusinessId,
      relationshipType: data.relationshipType,
      status: data.status,
      authorizedAt: data.authorizedAt || null,
      createdAt: now,
      updatedAt: now,
    };
    businessRelationships.push(record);
    return record;
  }

  async updateById(id, updates) {
    const rel = await this.findById(id);
    if (!rel) return null;
    Object.assign(rel, updates, { updatedAt: new Date() });
    return rel;
  }
}

module.exports = new MemoryRelationshipRepository();
