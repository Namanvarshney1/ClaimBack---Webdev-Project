const { getStore, generateId } = require('./store');
const { normalizeEmail } = require('../../utils/sanitize');
const { isWithinRange } = require('../../utils/dateRange');

class MemoryUserRepository {
  async findById(id) {
    const { users } = getStore();
    return users.find((u) => u.id === id) || null;
  }

  async findByEmail(email) {
    const normalized = normalizeEmail(email);
    const { users } = getStore();
    return users.find((u) => u.email === normalized) || null;
  }

  async list({ search = '', role = '', accountStatus = '', page = 1, limit = 20 } = {}) {
    const { users } = getStore();
    let filtered = [...users];

    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      );
    }
    if (role) {
      filtered = filtered.filter((u) => u.role === role);
    }
    if (accountStatus) {
      filtered = filtered.filter((u) => u.accountStatus === accountStatus);
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return { items, total, page, limit };
  }

  async create(data) {
    const { users } = getStore();
    const now = new Date();
    const record = {
      id: generateId('usr'),
      fullName: data.fullName,
      email: normalizeEmail(data.email),
      passwordHash: data.passwordHash,
      phone: data.phone || '',
      role: data.role,
      accountStatus: data.accountStatus,
      emailVerified: Boolean(data.emailVerified),
      lastLoginAt: data.lastLoginAt || null,
      createdAt: now,
      updatedAt: now,
    };
    users.push(record);
    return record;
  }

  async updateById(id, updates) {
    const user = await this.findById(id);
    if (!user) return null;
    Object.assign(user, updates, { updatedAt: new Date() });
    return user;
  }

  async aggregateSummary({ fromDate = null, toDate = null } = {}) {
    const { users } = getStore();
    let totalUsers = 0;
    let activeUsers = 0;
    let suspendedUsers = 0;
    const byRole = {};

    for (const u of users) {
      if (!isWithinRange(u.createdAt, fromDate, toDate)) continue;
      totalUsers += 1;
      byRole[u.role] = (byRole[u.role] || 0) + 1;
      if (u.accountStatus === 'Active') activeUsers += 1;
      else if (u.accountStatus === 'Suspended') suspendedUsers += 1;
    }

    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      byRole,
    };
  }
}

module.exports = new MemoryUserRepository();
