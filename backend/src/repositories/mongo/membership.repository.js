const BusinessMembershipModel = require('../../models/BusinessMembership.model');
const { isValidObjectId, serializeDoc, rethrowMongoError } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['userId', 'businessId', 'invitedBy'],
};

class MongoMembershipRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await BusinessMembershipModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByUserAndBusiness(userId, businessId) {
    if (!isValidObjectId(userId) || !isValidObjectId(businessId)) return null;
    const doc = await BusinessMembershipModel.findOne({ userId, businessId }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByUserId(userId) {
    if (!isValidObjectId(userId)) return [];
    const docs = await BusinessMembershipModel.find({ userId }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async findByBusinessId(businessId, { membershipStatus = '' } = {}) {
    if (!isValidObjectId(businessId)) return [];
    const filter = { businessId };
    if (membershipStatus) filter.membershipStatus = membershipStatus;
    const docs = await BusinessMembershipModel.find(filter).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    try {
      const created = await BusinessMembershipModel.create({
        userId: data.userId,
        businessId: data.businessId,
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
        membershipStatus: data.membershipStatus,
        invitedBy: isValidObjectId(data.invitedBy) ? data.invitedBy : null,
        joinedAt: data.joinedAt || null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'User already holds a membership for this business');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await BusinessMembershipModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update business membership');
    }
  }
}

module.exports = new MongoMembershipRepository();
