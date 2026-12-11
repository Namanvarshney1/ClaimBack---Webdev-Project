const mongoose = require('mongoose');
const {
  PRODUCT_STATUS_LIST,
  PRODUCT_STATUSES,
  SERIAL_UNIQUENESS_SCOPE_LIST,
  SERIAL_UNIQUENESS_SCOPES,
} = require('../config/constants');

const serialNumberRulesSchema = new mongoose.Schema(
  {
    required: { type: Boolean, default: true },
    uniquenessScope: {
      type: String,
      enum: SERIAL_UNIQUENESS_SCOPE_LIST,
      default: SERIAL_UNIQUENESS_SCOPES.MANUFACTURER_PRODUCT,
    },
    pattern: { type: String, trim: true, default: '' },
    exampleFormat: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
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
      index: true,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    modelNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    specifications: {
      type: Map,
      of: String,
      default: {},
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    serialNumberRules: {
      type: serialNumberRulesSchema,
      default: () => ({}),
    },
    status: {
      type: String,
      enum: PRODUCT_STATUS_LIST,
      default: PRODUCT_STATUSES.ACTIVE,
      index: true,
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'products',
    timestamps: true,
  }
);

productSchema.index({ manufacturerId: 1, modelNumber: 1 }, { unique: true });

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);
