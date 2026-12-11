const mongoose = require('mongoose');
const {
  SERVICE_ASSIGNMENT_STATUS_LIST,
  SERVICE_ASSIGNMENT_STATUSES,
  SERVICE_REPAIR_STATUS_LIST,
  SERVICE_REPAIR_STATUSES,
} = require('../config/constants');

const serviceRequestSchema = new mongoose.Schema(
  {
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      required: true,
    },
    manufacturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    serviceCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignmentStatus: {
      type: String,
      enum: SERVICE_ASSIGNMENT_STATUS_LIST,
      default: SERVICE_ASSIGNMENT_STATUSES.ASSIGNED,
    },
    declineReason: {
      type: String,
      trim: true,
      default: '',
    },
    inspectionDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    diagnosis: {
      type: String,
      trim: true,
      default: '',
    },
    repairStatus: {
      type: String,
      enum: SERVICE_REPAIR_STATUS_LIST,
      default: SERVICE_REPAIR_STATUSES.ASSIGNED,
    },
    repairDetails: {
      type: String,
      trim: true,
      default: '',
    },
    partsUsed: {
      type: [String],
      default: [],
    },
    resolutionType: {
      type: String,
      trim: true,
      default: '',
    },
    serviceReport: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    awaitingManufacturerConfirmation: {
      type: Boolean,
      default: false,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'serviceRequests',
    timestamps: true,
  }
);

serviceRequestSchema.index({ claimId: 1 });
serviceRequestSchema.index({ serviceCenterId: 1, assignmentStatus: 1 });
serviceRequestSchema.index({ manufacturerId: 1, createdAt: -1 });

module.exports =
  mongoose.models.ServiceRequest || mongoose.model('ServiceRequest', serviceRequestSchema);
