const mongoose = require('mongoose');
const {
  MEMBERSHIP_ROLE_LIST,
  MEMBERSHIP_ROLES,
  INVITATION_STATUS_LIST,
  INVITATION_STATUSES,
} = require('../config/constants');

const businessInvitationSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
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
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: INVITATION_STATUS_LIST,
      default: INVITATION_STATUSES.PENDING,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'businessInvitations',
    timestamps: true,
  }
);

businessInvitationSchema.index({ businessId: 1, email: 1, status: 1 });

module.exports =
  mongoose.models.BusinessInvitation ||
  mongoose.model('BusinessInvitation', businessInvitationSchema);
