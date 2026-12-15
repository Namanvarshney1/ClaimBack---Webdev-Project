const mongoose = require('mongoose');
const { ALL_ROLES, ROLES, ACCOUNT_STATUS_LIST, ACCOUNT_STATUSES, PHONE_POLICY } = require('../config/constants');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    phone: {
      type: String,
      default: '',
      validate: {
        validator: (v) => v === undefined || v === null || v === '' || PHONE_POLICY.REGEX.test(v),
        message: PHONE_POLICY.MESSAGE,
      },
    },
    role: {
      type: String,
      enum: ALL_ROLES,
      default: ROLES.CUSTOMER,
      index: true,
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUS_LIST,
      default: ACCOUNT_STATUSES.ACTIVE,
      index: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    notificationPreferences: {
      inAppEnabled: { type: Boolean, default: true },
      emailEnabled: { type: Boolean, default: true },
    },
  },
  {
    collection: 'users',
    timestamps: true,
  }
);

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
