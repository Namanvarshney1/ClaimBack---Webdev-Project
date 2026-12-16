const mongoose = require('mongoose');
const ServiceRequestModel = require('../../models/ServiceRequest.model');
const ClaimModel = require('../../models/Claim.model');
const { SERVICE_ASSIGNMENT_STATUSES, SERVICE_REPAIR_STATUSES } = require('../../config/constants');
const { toUtcDayKey, toUtcMonthKey } = require('../../utils/dateRange');
const { NotFoundError, ValidationError } = require('../../utils/AppError');
const {
  isValidObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
} = require('./helpers');

const SERIALIZE_OPTS = {
  objectIdFields: ['claimId', 'manufacturerId', 'serviceCenterId', 'assignedBy'],
};

const CLAIM_SERIALIZE_OPTS = {
  objectIdFields: [
    'customerId',
    'registeredProductId',
    'manufacturerId',
    'retailerId',
    'assignedServiceCenterId',
  ],
  objectIdArrayFields: ['evidence'],
};

class MongoServiceRequestRepository {
  async findById(id) {
    if (!isValidObjectId(id)) return null;
    const doc = await ServiceRequestModel.findById(id).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
  }

  async findByClaimId(claimId) {
    if (!isValidObjectId(claimId)) return [];
    const docs = await ServiceRequestModel.find({ claimId }).sort({ createdAt: -1 }).lean();
    return docs.map((d) => serializeDoc(d, SERIALIZE_OPTS));
  }

  async findActiveByClaimId(claimId) {
    if (!isValidObjectId(claimId)) return null;
    const doc = await ServiceRequestModel.findOne({
      claimId,
      assignmentStatus: {
        $nin: [SERVICE_ASSIGNMENT_STATUSES.DECLINED, SERVICE_ASSIGNMENT_STATUSES.CANCELLED],
      },
    }).lean();
    return serializeDoc(doc, SERIALIZE_OPTS);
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
    const filter = {};
    if (serviceCenterId) {
      if (!isValidObjectId(serviceCenterId)) return { items: [], total: 0, page: 1, limit };
      filter.serviceCenterId = serviceCenterId;
    }
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return { items: [], total: 0, page: 1, limit };
      filter.manufacturerId = manufacturerId;
    }
    if (assignmentStatus) filter.assignmentStatus = assignmentStatus;
    if (repairStatus) filter.repairStatus = repairStatus;
    if (search) {
      const or = [{ diagnosis: new RegExp(escapeRegex(search), 'i') }];
      if (isValidObjectId(search)) {
        or.push({ _id: search }, { claimId: search });
      }
      filter.$or = or;
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Number(limit) || 20);
    const skip = (safePage - 1) * safeLimit;

    const [docs, total] = await Promise.all([
      ServiceRequestModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      ServiceRequestModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => serializeDoc(d, SERIALIZE_OPTS)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async create(data) {
    try {
      const created = await ServiceRequestModel.create({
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
      });
      return serializeDoc(created, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to create service request');
    }
  }

  async updateById(id, updates) {
    if (!isValidObjectId(id)) return null;
    try {
      const updated = await ServiceRequestModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { returnDocument: 'after', runValidators: true }
      ).lean();
      return serializeDoc(updated, SERIALIZE_OPTS);
    } catch (err) {
      rethrowMongoError(err, 'Unable to update service request');
    }
  }

  /**
   * Paired ServiceRequest + Claim atomic update.
   * Uses a Mongoose ClientSession transaction on replica sets / Atlas, with automatic
   * compensating rollback if executed against a standalone MongoDB server without oplog.
   */
  async updatePairedClaimState({
    serviceRequestId,
    serviceRequestUpdates,
    claimId,
    claimUpdates,
  }) {
    if (!isValidObjectId(serviceRequestId) || !isValidObjectId(claimId)) {
      throw new ValidationError('Cannot apply paired update: invalid ServiceRequest or Claim identifier', [
        { field: 'id', message: 'Invalid ServiceRequest or Claim identifier format' },
      ], 422);
    }

    const session = await mongoose.startSession();
    try {
      let updatedSr = null;
      let updatedClaim = null;

      await session.withTransaction(async () => {
        updatedSr = await ServiceRequestModel.findByIdAndUpdate(
          serviceRequestId,
          { $set: serviceRequestUpdates },
          { returnDocument: 'after', runValidators: true, session }
        ).lean();
        if (!updatedSr) {
          throw new NotFoundError('Cannot apply paired update: ServiceRequest record was not found');
        }

        updatedClaim = await ClaimModel.findByIdAndUpdate(
          claimId,
          { $set: claimUpdates },
          { returnDocument: 'after', runValidators: true, session }
        ).lean();
        if (!updatedClaim) {
          throw new NotFoundError('Cannot apply paired update: Claim record was not found');
        }
      });

      return {
        serviceRequest: serializeDoc(updatedSr, SERIALIZE_OPTS),
        claim: serializeDoc(updatedClaim, CLAIM_SERIALIZE_OPTS),
      };
    } catch (err) {
      if (err && err.name && (err.name === 'ValidationError' || err.name === 'NotFoundError')) {
        if (err.errors || err.name === 'CastError') {
          rethrowMongoError(err, 'Unable to update paired service request and claim state');
        }
        throw err;
      }
      const msg = String(err?.message || '');
      const isStandaloneTxError =
        err?.code === 20 || msg.includes('Transaction numbers are only allowed on a replica set');
      if (!isStandaloneTxError) {
        rethrowMongoError(err, 'Unable to update paired service request and claim state');
      }

      // Standalone server fallback with snapshot compensation
      const existingSr = await ServiceRequestModel.findById(serviceRequestId).lean();
      const existingClaim = await ClaimModel.findById(claimId).lean();
      if (!existingSr || !existingClaim) {
        throw new NotFoundError('Cannot apply paired update: ServiceRequest or Claim record was not found');
      }

      try {
        const nextSr = await ServiceRequestModel.findByIdAndUpdate(
          serviceRequestId,
          { $set: serviceRequestUpdates },
          { returnDocument: 'after', runValidators: true }
        ).lean();
        try {
          const nextClaim = await ClaimModel.findByIdAndUpdate(
            claimId,
            { $set: claimUpdates },
            { returnDocument: 'after', runValidators: true }
          ).lean();
          return {
            serviceRequest: serializeDoc(nextSr, SERIALIZE_OPTS),
            claim: serializeDoc(nextClaim, CLAIM_SERIALIZE_OPTS),
          };
        } catch (claimErr) {
          const { _id, __v, createdAt, updatedAt, ...rollbackFields } = existingSr;
          await ServiceRequestModel.findByIdAndUpdate(serviceRequestId, { $set: rollbackFields });
          rethrowMongoError(claimErr, 'Unable to update paired claim state');
        }
      } catch (outerErr) {
        rethrowMongoError(outerErr, 'Unable to update paired service request state');
      }
    } finally {
      await session.endSession();
    }
  }

  async aggregateMetrics({
    manufacturerId = '',
    serviceCenterId = '',
    fromDate = null,
    toDate = null,
    granularity = 'month',
  } = {}) {
    const match = {};
    if (manufacturerId) {
      if (!isValidObjectId(manufacturerId)) return this._emptyAggregation();
      match.manufacturerId = manufacturerId;
    }
    if (serviceCenterId) {
      if (!isValidObjectId(serviceCenterId)) return this._emptyAggregation();
      match.serviceCenterId = serviceCenterId;
    }
    const dateRange = buildUtcDateFilter(fromDate, toDate);
    if (dateRange) match.createdAt = dateRange;

    const matching = await ServiceRequestModel.find(match)
      .sort({ updatedAt: -1, createdAt: -1 })
      .lean();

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

    for (const sr of matching) {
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
      recentServiceRequests: matching.slice(0, 8).map((d) => serializeDoc(d, SERIALIZE_OPTS)),
    };
  }

  _emptyAggregation() {
    return {
      assignedCases: 0,
      pendingAcceptance: 0,
      activeRepairs: 0,
      completedRepairs: 0,
      declinedCount: 0,
      avgTurnaroundHours: null,
      avgTurnaroundDays: null,
      completedSampleSize: 0,
      assignmentCounts: {},
      repairStatusCounts: {},
      resolutionCounts: {},
      trends: [],
      recentServiceRequests: [],
    };
  }
}

module.exports = new MongoServiceRequestRepository();
