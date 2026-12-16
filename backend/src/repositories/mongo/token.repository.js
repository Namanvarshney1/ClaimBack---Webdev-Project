const SessionTokenModel = require('../../models/SessionToken.model');
const {
  isValidObjectId,
  assertValidObjectId,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['userId'],
};

class MongoTokenRepository {
  async create(data) {
    assertValidObjectId(data.userId, 'userId');
    try {
      const created = await SessionTokenModel.create({
        userId: data.userId,
        tokenType: data.tokenType,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        revokedAt: null,
        usedAt: null,
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Session token already exists');
    }
  }

  async findActiveByHash(tokenHash, tokenType) {
    if (!tokenHash) return null;
    const doc = await SessionTokenModel.findOne({
      tokenHash,
      tokenType,
      revokedAt: null,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async revokeByHash(tokenHash) {
    if (!tokenHash) return null;
    const updated = await SessionTokenModel.findOneAndUpdate(
      { tokenHash },
      { $set: { revokedAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    return serializeDoc(updated, SERIALIZE_OPTS);
  }

  async markUsedByHash(tokenHash) {
    if (!tokenHash) return null;
    const updated = await SessionTokenModel.findOneAndUpdate(
      { tokenHash },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    return serializeDoc(updated, SERIALIZE_OPTS);
  }

  async revokeAllForUser(userId, tokenType = null) {
    if (!isValidObjectId(userId)) return;
    const filter = { userId, revokedAt: null };
    if (tokenType) filter.tokenType = tokenType;
    await SessionTokenModel.updateMany(filter, { $set: { revokedAt: new Date() } });
  }
}

module.exports = new MongoTokenRepository();
