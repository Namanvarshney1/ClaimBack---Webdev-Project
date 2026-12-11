const { getStore, generateId } = require('./store');
const { SERVICE_ASSIGNMENT_STATUSES, SERVICE_REPAIR_STATUSES } = require('../../config/constants');
const { isWithinRange, toUtcDayKey, toUtcMonthKey } = require('../../utils/dateRange');

class MemoryServiceRequestRepository {
  async findById(id) {
    const { serviceRequests } = getStore();
    return serviceRequests.find((s) => s.id === id) || null;
  }

  async findByClaimId(claimId) {
    const { serviceRequests } = getStore();
    return serviceRequests
      .filter((s) => s.claimId === claimId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async findActiveByClaimId(claimId) {
    const { serviceRequests } = getStore();
    return (
      serviceRequests.find(
        (s) =>
          s.claimId === claimId &&
          s.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.DECLINED &&
          s.assignmentStatus !== SERVICE_ASSIGNMENT_STATUSES.CANCELLED
      ) || null
    );
  }

  async list({
    serviceCenterId = '',
    manufacturerId = '',
    assignmentStatus = '',
    repairStatus = '',
    search = '',
    page = 1,
    limit = 20,
  } = {}) {
    const { serviceRequests } = getStore();
    let filtered = [...serviceRequests];

    if (serviceCenterId) {
      filtered = filtered.filter((s) => s.serviceCenterId === serviceCenterId);
    }
    if (manufacturerId) {
      filtered = filtered.filter((s) => s.manufacturerId === manufacturerId);
    }
    if (assignmentStatus) {
      filtered = filtered.filter((s) => s.assignmentStatus === assignmentStatus);
    }
    if (repairStatus) {
      filtered = filtered.filter((s) => s.repairStatus === repairStatus);
    }
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.id.toLowerCase().includes(q) ||
          s.claimId.toLowerCase().includes(q) ||
          (s.diagnosis && s.diagnosis.toLowerCase().includes(q))
      );
    }

    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);
    return { items, total, page, limit };
  }

  async create(data) {
    const { serviceRequests } = getStore();
    const now = new Date();
    const record = {
      id: generateId('srv'),
      claimId: data.claimId,
      manufacturerId: data.manufacturerId,
      serviceCenterId: data.serviceCenterId,
      assignedBy: data.assignedBy,
      assignmentStatus: data.assignmentStatus,
      declineReason: '',
      inspectionDetails: null,
      diagnosis: '',
      repairStatus: data.repairStatus,
      repairDetails: '',
      partsUsed: [],
      resolutionType: '',
      serviceReport: null,
      awaitingManufacturerConfirmation: false,
      acceptedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    serviceRequests.push(record);
    return record;
  }

  async updateById(id, updates) {
    const req = await this.findById(id);
    if (!req) return null;
    Object.assign(req, updates, { updatedAt: new Date() });
    return req;
  }

  /**
   * Paired ServiceRequest + Claim state update abstraction.
   * In memory mode, applies both updates synchronously and restores pre-mutation
   * field snapshots if an unexpected error occurs (not a real database transaction).
   * When MongoDB is enabled post-Part 4, swap this implementation for a Mongoose ClientSession transaction.
   */
  async updatePairedClaimState({
    serviceRequestId,
    serviceRequestUpdates,
    claimId,
    claimUpdates,
  }) {
    const { serviceRequests, claims } = getStore();
    const sr = serviceRequests.find((s) => s.id === serviceRequestId);
    const claim = claims.find((c) => c.id === claimId);
    if (!sr || !claim) {
      throw new Error('Cannot apply paired update: ServiceRequest or Claim record was not found');
    }

    const srSnapshot = { ...sr };
    const claimSnapshot = { ...claim };
    const now = new Date();

    try {
      Object.assign(sr, serviceRequestUpdates, { updatedAt: now });
      Object.assign(claim, claimUpdates, { updatedAt: now });
      return { serviceRequest: sr, claim };
    } catch (err) {
      Object.assign(sr, srSnapshot);
      Object.assign(claim, claimSnapshot);
      throw err;
    }
  }

  /**
   * Repository-level aggregation for service requests within authorized scope & UTC date range.
   */
  async aggregateMetrics({
    manufacturerId = '',
    serviceCenterId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
  } = {}) {
    const { serviceRequests } = getStore();

    let assignedCases = 0;
    let pendingAcceptance = 0;
    let activeRepairs = 0;
    let completedRepairs = 0;
    let declinedCount = 0;
    let turnaroundSumMs = 0;
    let turnaroundCount = 0;

    const assignmentCounts = {};
    const repairStatusCounts = {};
    const resolutionCounts = {};
    const periodMap = new Map();
    const matching = [];

    for (const sr of serviceRequests) {
      if (manufacturerId && sr.manufacturerId !== manufacturerId) continue;
      if (serviceCenterId && sr.serviceCenterId !== serviceCenterId) continue;
      if (!isWithinRange(sr.createdAt, fromDate, toDate)) continue;

      matching.push(sr);
      assignedCases += 1;

      assignmentCounts[sr.assignmentStatus] = (assignmentCounts[sr.assignmentStatus] || 0) + 1;
      repairStatusCounts[sr.repairStatus] = (repairStatusCounts[sr.repairStatus] || 0) + 1;
      if (sr.resolutionType) {
        resolutionCounts[sr.resolutionType] = (resolutionCounts[sr.resolutionType] || 0) + 1;
      }

      if (sr.assignmentStatus === SERVICE_ASSIGNMENT_STATUSES.ASSIGNED) pendingAcceptance += 1;
      if (sr.assignmentStatus === SERVICE_ASSIGNMENT_STATUSES.DECLINED) declinedCount += 1;

      const isCompleted =
        sr.assignmentStatus === SERVICE_ASSIGNMENT_STATUSES.COMPLETED ||
        [
          SERVICE_REPAIR_STATUSES.REPAIR_COMPLETED,
          SERVICE_REPAIR_STATUSES.REPLACEMENT_RECOMMENDED,
          SERVICE_REPAIR_STATUSES.UNABLE_TO_REPAIR,
        ].includes(sr.repairStatus);

      if (isCompleted) {
        completedRepairs += 1;
        if (sr.completedAt) {
          const startTs = new Date(sr.acceptedAt || sr.createdAt).getTime();
          const endTs = new Date(sr.completedAt).getTime();
          if (endTs >= startTs) {
            turnaroundSumMs += endTs - startTs;
            turnaroundCount += 1;
          }
        }
      } else if (sr.assignmentStatus === SERVICE_ASSIGNMENT_STATUSES.ACCEPTED) {
        activeRepairs += 1;
      }

      const bucketKey = granularity === 'day' ? toUtcDayKey(sr.createdAt) : toUtcMonthKey(sr.createdAt);
      if (!periodMap.has(bucketKey)) {
        periodMap.set(bucketKey, { period: bucketKey, total: 0, completed: 0, declined: 0 });
      }
      const bucket = periodMap.get(bucketKey);
      bucket.total += 1;
      if (isCompleted) bucket.completed += 1;
      if (sr.assignmentStatus === SERVICE_ASSIGNMENT_STATUSES.DECLINED) bucket.declined += 1;
    }

    matching.sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

    const avgTurnaroundHours =
      turnaroundCount > 0
        ? Number((turnaroundSumMs / turnaroundCount / (1000 * 60 * 60)).toFixed(2))
        : null;
    const avgTurnaroundDays =
      avgTurnaroundHours !== null ? Number((avgTurnaroundHours / 24).toFixed(2)) : null;

    return {
      assignedCases,
      pendingAcceptance,
      activeRepairs,
      completedRepairs,
      declinedCount,
      avgTurnaroundHours,
      avgTurnaroundDays,
      completedSampleSize: turnaroundCount,
      assignmentCounts,
      repairStatusCounts,
      resolutionCounts,
      trends: Array.from(periodMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
      recentServiceRequests: matching.slice(0, 8),
    };
  }
}

module.exports = new MemoryServiceRequestRepository();
