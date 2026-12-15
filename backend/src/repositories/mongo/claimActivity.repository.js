const ClaimActivityModel = require('../../models/ClaimActivity.model');
const { isValidObjectId, serializeDoc } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['claimId', 'actorId', 'businessId'],
};

class MongoClaimActivityRepository {
  async listByClaimId(claimId) {
    if (!isValidObjectId(claimId)) return [];
    const docs = await ClaimActivityModel.find({ claimId }).sort({ createdAt: 1 }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    const created = await ClaimActivityModel.create({
      claimId: data.claimId,
      actorId: data.actorId,
      actorRole: data.actorRole,
      businessId: isValidObjectId(data.businessId) ? data.businessId : null,
      activityType: data.activityType,
      previousStatus: data.previousStatus || null,
      newStatus: data.newStatus || null,
      description: data.description,
      metadata: data.metadata || {},
    });
    return serializeDoc(created, SERIALIZE_OPTS);
  }
}

module.exports = new MongoClaimActivityRepository();
