const { getStore, generateId } = require('./store');

class MemoryTokenRepository {
  async create(data) {
    const { sessionTokens } = getStore();
    const now = new Date();
    const record = {
      id: generateId('tok'),
      userId: data.userId,
      tokenType: data.tokenType,
      tokenHash: data.tokenHash,
      expiresAt: data.expiresAt,
      revokedAt: null,
      usedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    sessionTokens.push(record);
    return record;
  }

  async findActiveByHash(tokenHash, tokenType) {
    const { sessionTokens } = getStore();
    const now = Date.now();
    return (
      sessionTokens.find(
        (t) =>
          t.tokenHash === tokenHash &&
          t.tokenType === tokenType &&
          !t.revokedAt &&
          !t.usedAt &&
          new Date(t.expiresAt).getTime() > now
      ) || null
    );
  }

  async revokeByHash(tokenHash) {
    const { sessionTokens } = getStore();
    const record = sessionTokens.find((t) => t.tokenHash === tokenHash);
    if (!record) return null;
    record.revokedAt = new Date();
    record.updatedAt = new Date();
    return record;
  }

  async markUsedByHash(tokenHash) {
    const { sessionTokens } = getStore();
    const record = sessionTokens.find((t) => t.tokenHash === tokenHash);
    if (!record) return null;
    record.usedAt = new Date();
    record.updatedAt = new Date();
    return record;
  }

  async revokeAllForUser(userId, tokenType = null) {
    const { sessionTokens } = getStore();
    const now = new Date();
    for (const token of sessionTokens) {
      if (token.userId === userId && (!tokenType || token.tokenType === tokenType) && !token.revokedAt) {
        token.revokedAt = now;
        token.updatedAt = now;
      }
    }
  }
}

module.exports = new MemoryTokenRepository();
