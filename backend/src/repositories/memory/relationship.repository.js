const { getStore, generateId } = require('./store');
const { RELATIONSHIP_TYPE_LIST, RELATIONSHIP_STATUS_LIST } = require('../../config/constants');
const { ValidationError } = require('../../utils/AppError');

function assertValidRelationshipFields(data, { partial = false } = {}) {
  if ((!partial || data.relationshipType !== undefined) && !RELATIONSHIP_TYPE_LIST.includes(data.relationshipType)) {
    throw new ValidationError('Invalid business relationship type', [
      {
        field: 'relationshipType',
        message: `relationshipType must be one of: ${RELATIONSHIP_TYPE_LIST.join(', ')}`,
      },
    ], 422);
  }
  if ((!partial || data.status !== undefined) && !RELATIONSHIP_STATUS_LIST.includes(data.status)) {
    throw new ValidationError('Invalid business relationship status', [
      {
        field: 'status',
        message: `status must be one of: ${RELATIONSHIP_STATUS_LIST.join(', ')}`,
      },
    ], 422);
  }
}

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
    assertValidRelationshipFields(data, { partial: false });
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
    assertValidRelationshipFields(updates, { partial: true });
    const rel = await this.findById(id);
    if (!rel) return null;
    Object.assign(rel, updates, { updatedAt: new Date() });
    return rel;
  }
}

module.exports = new MemoryRelationshipRepository();
