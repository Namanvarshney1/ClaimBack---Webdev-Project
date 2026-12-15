const BusinessRelationshipModel = require('../../models/BusinessRelationship.model');
const { isValidObjectId, serializeDoc, rethrowMongoError } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['sourceBusinessId', 'targetBusinessId'],
};

class MongoRelationshipRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await BusinessRelationshipModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findExisting(sourceBusinessId, targetBusinessId, relationshipType) {
    if (!isValidObjectId(sourceBusinessId) || !isValidObjectId(targetBusinessId)) return null;
    const doc = await BusinessRelationshipModel.findOne({
      sourceBusinessId,
      targetBusinessId,
      relationshipType,
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByBusinessId(businessId) {
    if (!isValidObjectId(businessId)) return [];
    const docs = await BusinessRelationshipModel.find({
      $or: [{ sourceBusinessId: businessId }, { targetBusinessId: businessId }],
    }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    try {
      const created = await BusinessRelationshipModel.create({
        sourceBusinessId: data.sourceBusinessId,
        targetBusinessId: data.targetBusinessId,
        relationshipType: data.relationshipType,
        status: data.status,
        authorizedAt: data.authorizedAt || null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Business relationship already exists');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await BusinessRelationshipModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update business relationship');
    }
  }
}

module.exports = new MongoRelationshipRepository();
