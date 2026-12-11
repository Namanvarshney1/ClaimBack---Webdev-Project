const { getStore, generateId } = require('./store');

class MemoryClaimActivityRepository {
  async listByClaimId(claimId) {
    const { claimActivities } = getStore();
    return claimActivities
      .filter((a) => a.claimId === claimId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  async create(data) {
    const { claimActivities } = getStore();
    const record = {
      id: generateId('act'),
      claimId: data.claimId,
      actorId: data.actorId,
      actorRole: data.actorRole,
      businessId: data.businessId || null,
      activityType: data.activityType,
      previousStatus: data.previousStatus || null,
      newStatus: data.newStatus || null,
      description: data.description,
      metadata: data.metadata || {},
      createdAt: new Date(),
    };
    claimActivities.push(record);
    return record;
  }
}

module.exports = new MemoryClaimActivityRepository();
