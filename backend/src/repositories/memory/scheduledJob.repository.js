const { getStore } = require('./store');

class MemoryScheduledJobRepository {
  async list() {
    const { scheduledJobs } = getStore();
    return scheduledJobs.map((j) => ({ ...j }));
  }

  async findById(id) {
    const { scheduledJobs } = getStore();
    const job = scheduledJobs.find((j) => j.id === id || j.jobKey === id) || null;
    return job ? { ...job } : null;
  }

  async updateById(id, updates) {
    const { scheduledJobs } = getStore();
    const job = scheduledJobs.find((j) => j.id === id || j.jobKey === id);
    if (!job) return null;
    Object.assign(job, updates, { updatedAt: new Date() });
    return { ...job };
  }
}

module.exports = new MemoryScheduledJobRepository();
