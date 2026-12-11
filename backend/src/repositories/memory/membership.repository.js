const { getStore, generateId } = require('./store');

class MemoryMembershipRepository {
  async findById(id) {
    const { businessMemberships } = getStore();
    return businessMemberships.find((m) => m.id === id) || null;
  }

  async findByUserAndBusiness(userId, businessId) {
    const { businessMemberships } = getStore();
    return (
      businessMemberships.find(
        (m) => m.userId === userId && m.businessId === businessId
      ) || null
    );
  }

  async findByUserId(userId) {
    const { businessMemberships } = getStore();
    return businessMemberships.filter((m) => m.userId === userId);
  }

  async findByBusinessId(businessId, { membershipStatus = '' } = {}) {
    const { businessMemberships } = getStore();
    let list = businessMemberships.filter((m) => m.businessId === businessId);
    if (membershipStatus) {
      list = list.filter((m) => m.membershipStatus === membershipStatus);
    }
    return list;
  }

  async create(data) {
    const { businessMemberships } = getStore();
    const now = new Date();
    const record = {
      id: generateId('mem'),
      userId: data.userId,
      businessId: data.businessId,
      role: data.role,
      permissions: Array.isArray(data.permissions) ? data.permissions : [],
      membershipStatus: data.membershipStatus,
      invitedBy: data.invitedBy || null,
      joinedAt: data.joinedAt || null,
      createdAt: now,
      updatedAt: now,
    };
    businessMemberships.push(record);
    return record;
  }

  async updateById(id, updates) {
    const membership = await this.findById(id);
    if (!membership) return null;
    Object.assign(membership, updates, { updatedAt: new Date() });
    return membership;
  }
}

module.exports = new MemoryMembershipRepository();
