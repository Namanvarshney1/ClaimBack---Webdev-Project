const mongoose = require('mongoose');
const {
  REGISTRATION_STATUS_LIST,
  REGISTRATION_STATUSES,
  WARRANTY_STATUS_LIST,
  WARRANTY_STATUSES,
} = require('../config/constants');

const registeredProductSchema = new mongoose.Schema(
  {
    registrationRef: {
      type: String,
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    manufacturerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    retailerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
    },
    serialNumber: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    purchaseDate: {
      type: Date,
      required: true,
    },
    warrantyStartDate: {
      type: Date,
      required: true,
    },
    warrantyExpiryDate: {
      type: Date,
      required: true,
      index: true,
    },
    warrantyPolicyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WarrantyPolicy',
      required: true,
    },
    warrantyPolicySnapshot: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      default: null,
    },
    verificationStatus: {
      type: String,
      enum: REGISTRATION_STATUS_LIST,
      default: REGISTRATION_STATUSES.PENDING_VERIFICATION,
      index: true,
    },
    warrantyStatus: {
      type: String,
      enum: WARRANTY_STATUS_LIST,
      default: WARRANTY_STATUSES.PENDING_VERIFICATION,
      index: true,
    },
    qrVerificationToken: {
      type: String,
      unique: true,
      sparse: true,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    correctionRequests: {
      type: [
        new mongoose.Schema(
          {
            id: { type: String, trim: true },
            requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            requestedFields: { type: mongoose.Schema.Types.Mixed },
            reason: { type: String },
            status: { type: String, default: 'Pending' },
            requestedAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
  },
  {
    collection: 'registeredProducts',
    timestamps: true,
  }
);

registeredProductSchema.index({ customerId: 1, createdAt: -1 });
registeredProductSchema.index({ manufacturerId: 1, createdAt: -1 });
registeredProductSchema.index({ retailerId: 1, createdAt: -1 });
registeredProductSchema.index({ manufacturerId: 1, productId: 1, serialNumber: 1 });
registeredProductSchema.index({ manufacturerId: 1, verificationStatus: 1 });

module.exports =
  mongoose.models.RegisteredProduct ||
  mongoose.model('RegisteredProduct', registeredProductSchema);
