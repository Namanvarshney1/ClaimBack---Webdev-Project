const mongoose = require('mongoose');

const reminderLogSchema = new mongoose.Schema(
  {
    deduplicationKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    registeredProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RegisteredProduct',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    windowDays: {
      type: Number,
      required: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    notificationId: {
      type: String,
      default: null,
    },
    deliveryStatus: {
      type: String,
      enum: ['sent', 'skipped_preference', 'failed'],
      required: true,
    },
    emailStatus: {
      type: String,
      default: 'skipped',
    },
    errorSummary: {
      type: String,
      default: null,
    },
  },
  { collection: 'reminderLogs', timestamps: { createdAt: true, updatedAt: false } }
);

reminderLogSchema.index({ customerId: 1, createdAt: -1 });
reminderLogSchema.index({ registeredProductId: 1, windowDays: 1 });

module.exports = mongoose.models.ReminderLog || mongoose.model('ReminderLog', reminderLogSchema);
