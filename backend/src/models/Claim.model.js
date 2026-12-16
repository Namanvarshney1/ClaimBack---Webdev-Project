const mongoose = require('mongoose');
const {
  CLAIM_STATUS_LIST,
  CLAIM_STATUSES,
  CLAIM_ISSUE_CATEGORIES,
  ELIGIBILITY_RESULTS,
} = require('../config/constants');

const claimSchema = new mongoose.Schema(
  {
    claimNumber: {
      type: String,
      required: true,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    registeredProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RegisteredProduct',
      required: true,
    },
    manufacturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    retailerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
    },
    issueCategory: {
      type: String,
      required: true,
      enum: CLAIM_ISSUE_CATEGORIES,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    issueDate: {
      type: Date,
      required: true,
    },
    preferredServiceMethod: {
      type: String,
      trim: true,
      default: 'Authorized Service Center',
    },
    evidence: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Invoice',
      default: [],
    },
    eligibilityResult: {
      type: String,
      enum: Object.values(ELIGIBILITY_RESULTS),
      required: true,
    },
    eligibilityReason: {
      type: [String],
      default: [],
    },
    eligibilityContext: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: CLAIM_STATUS_LIST,
      default: CLAIM_STATUSES.SUBMITTED,
    },
    reviewDecision: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    holdReason: {
      type: String,
      trim: true,
      default: '',
    },
    infoRequests: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    cancellationInfo: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    assignedServiceCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'claims',
    timestamps: true,
  }
);

claimSchema.index({ claimNumber: 1 }, { unique: true });
claimSchema.index({ customerId: 1, createdAt: -1 });
claimSchema.index({ manufacturerId: 1, status: 1 });
claimSchema.index({ retailerId: 1, createdAt: -1 });
claimSchema.index({ submittedAt: -1 });
claimSchema.index({ createdAt: -1 });
claimSchema.index({ assignedServiceCenterId: 1, status: 1 });
claimSchema.index({ registeredProductId: 1, status: 1 });

module.exports = mongoose.models.Claim || mongoose.model('Claim', claimSchema);
