const mongoose = require('mongoose');
const { REGISTRATION_STATUS_LIST, REGISTRATION_STATUSES } = require('../config/constants');

const invoiceSchema = new mongoose.Schema(
  {
    documentType: {
      type: String,
      enum: ['invoice', 'claim_evidence'],
      default: 'invoice',
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
    },
    registeredProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RegisteredProduct',
      default: null,
      index: true,
    },
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Claim',
      default: null,
      index: true,
    },
    serviceRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceRequest',
      default: null,
    },
    fileStorageKey: {
      type: String,
      required: true,
      unique: true,
    },
    originalFileName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },
    verificationStatus: {
      type: String,
      enum: REGISTRATION_STATUS_LIST,
      default: REGISTRATION_STATUSES.PENDING_VERIFICATION,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'invoices',
    timestamps: { createdAt: true, updatedAt: true },
  }
);

module.exports = mongoose.models.Invoice || mongoose.model('Invoice', invoiceSchema);
