const mongoose = require('mongoose');

const sessionTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenType: {
      type: String,
      enum: ['refresh', 'password_reset'],
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'sessionTokens',
    timestamps: true,
  }
);

module.exports =
  mongoose.models.SessionToken || mongoose.model('SessionToken', sessionTokenSchema);
