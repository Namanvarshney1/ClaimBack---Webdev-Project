const mongoose = require('mongoose');
const {
  WARRANTY_POLICY_STATUS_LIST,
  WARRANTY_POLICY_STATUSES,
  WARRANTY_START_RULE_LIST,
  WARRANTY_START_RULES,
} = require('../config/constants');

const coverageItemSchema = new mongoose.Schema(
  {
    component: { type: String, required: true, trim: true },
    durationMonths: { type: Number, required: true, min: 1, max: 240 },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const warrantyPolicySchema = new mongoose.Schema(
  {
    manufacturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    policyCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    productIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
      },
    ],
    category: {
      type: String,
      trim: true,
      default: '',
    },
    durationMonths: {
      type: Number,
      required: true,
      min: 1,
      max: 240,
    },
    startRule: {
      type: String,
      enum: WARRANTY_START_RULE_LIST,
      default: WARRANTY_START_RULES.PURCHASE_DATE,
    },
    coverage: {
      type: [coverageItemSchema],
      default: [],
    },
    exclusions: {
      type: [String],
      default: [],
    },
    terms: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    effectiveFrom: {
      type: Date,
      required: true,
    },
    effectiveUntil: {
      type: Date,
      default: null,
    },
    policyVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: WARRANTY_POLICY_STATUS_LIST,
      default: WARRANTY_POLICY_STATUSES.ACTIVE,
      index: true,
    },
  },
  {
    collection: 'warrantyPolicies',
    timestamps: true,
  }
);

warrantyPolicySchema.index({ manufacturerId: 1, policyCode: 1 }, { unique: true });
warrantyPolicySchema.index({ manufacturerId: 1, status: 1, createdAt: -1 });
warrantyPolicySchema.index({ productIds: 1 });

module.exports =
  mongoose.models.WarrantyPolicy || mongoose.model('WarrantyPolicy', warrantyPolicySchema);
