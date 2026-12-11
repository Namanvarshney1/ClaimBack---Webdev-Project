const { getStore, generateId } = require('./store');
const { normalizeEmail } = require('../../utils/sanitize');

class MemoryInvitationRepository {
  async findById(id) {
    const { businessInvitations } = getStore();
    return businessInvitations.find((inv) => inv.id === id) || null;
  }

  async findByTokenHash(tokenHash) {
    const { businessInvitations } = getStore();
    return businessInvitations.find((inv) => inv.tokenHash === tokenHash) || null;
  }

  async findPendingByBusinessAndEmail(businessId, email) {
    const normalized = normalizeEmail(email);
    const { businessInvitations } = getStore();
    return (
      businessInvitations.find(
        (inv) =>
          inv.businessId === businessId &&
          inv.email === normalized &&
          inv.status === 'Pending'
      ) || null
    );
  }

  async findByBusinessId(businessId) {
    const { businessInvitations } = getStore();
    return businessInvitations.filter((inv) => inv.businessId === businessId);
  }

  async create(data) {
    const { businessInvitations } = getStore();
    const now = new Date();
    const record = {
      id: generateId('inv'),
      businessId: data.businessId,
      email: normalizeEmail(data.email),
      role: data.role,
      permissions: Array.isArray(data.permissions) ? data.permissions : [],
      tokenHash: data.tokenHash,
      status: data.status,
      invitedBy: data.invitedBy,
      expiresAt: data.expiresAt,
      acceptedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    businessInvitations.push(record);
    return record;
  }

  async updateById(id, updates) {
    const invitation = await this.findById(id);
    if (!invitation) return null;
    Object.assign(invitation, updates, { updatedAt: new Date() });
    return invitation;
  }
}

module.exports = new MemoryInvitationRepository();
