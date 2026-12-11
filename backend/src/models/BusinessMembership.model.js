const mongoose = require('mongoose');
const {
  MEMBERSHIP_ROLE_LIST,
  MEMBERSHIP_ROLES,
  MEMBERSHIP_STATUS_LIST,
  MEMBERSHIP_STATUSES,
} = require('../config/constants');

const businessMembershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
    },
    role: {
      type: String,
      enum: MEMBERSHIP_ROLE_LIST,
      default: MEMBERSHIP_ROLES.MEMBER,
      required: true,
    },
    permissions: {
      type: [String],
      default: [],
    },
    membershipStatus: {
      type: String,
      enum: MEMBERSHIP_STATUS_LIST,
      default: MEMBERSHIP_STATUSES.PENDING,
      required: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    joinedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'businessMemberships',
    timestamps: true,
  }
);

businessMembershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });
businessMembershipSchema.index({ businessId: 1, membershipStatus: 1 });

module.exports =
  mongoose.models.BusinessMembership ||
  mongoose.model('BusinessMembership', businessMembershipSchema);
