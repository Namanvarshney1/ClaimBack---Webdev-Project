const mongoose = require('mongoose');
const { BUSINESS_TYPE_LIST, BUSINESS_STATUS_LIST, BUSINESS_STATUSES } = require('../config/constants');

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const businessSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    businessType: {
      type: String,
      required: true,
      enum: BUSINESS_TYPE_LIST,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    country: {
      type: String,
      trim: true,
      default: '',
    },
    registrationDetails: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: BUSINESS_STATUS_LIST,
      default: BUSINESS_STATUSES.PENDING_VERIFICATION,
      index: true,
    },
  },
  {
    collection: 'businesses',
    timestamps: true,
  }
);

businessSchema.index({ name: 1, businessType: 1 });

module.exports = mongoose.models.Business || mongoose.model('Business', businessSchema);
