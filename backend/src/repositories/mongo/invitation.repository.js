const BusinessInvitationModel = require('../../models/BusinessInvitation.model');
const { normalizeEmail } = require('../../utils/sanitize');
const { isValidObjectId, serializeDoc, rethrowMongoError } = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['businessId', 'invitedBy'],
};

class MongoInvitationRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await BusinessInvitationModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByTokenHash(tokenHash) {
    if (!tokenHash) return null;
    const doc = await BusinessInvitationModel.findOne({ tokenHash }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findPendingByBusinessAndEmail(businessId, email) {
    if (!isValidObjectId(businessId)) return null;
    const normalized = normalizeEmail(email);
    const doc = await BusinessInvitationModel.findOne({
      businessId,
      email: normalized,
      status: 'Pending',
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByBusinessId(businessId) {
    if (!isValidObjectId(businessId)) return [];
    const docs = await BusinessInvitationModel.find({ businessId })
      .sort({ createdAt: -1 })
      .lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async create(data) {
    try {
      const created = await BusinessInvitationModel.create({
        businessId: data.businessId,
        email: normalizeEmail(data.email),
        role: data.role,
        permissions: Array.isArray(data.permissions) ? data.permissions : [],
        tokenHash: data.tokenHash,
        status: data.status,
        invitedBy: data.invitedBy,
        expiresAt: data.expiresAt,
        acceptedAt: null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Business invitation already exists');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await BusinessInvitationModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update business invitation');
    }
  }
}

module.exports = new MongoInvitationRepository();
