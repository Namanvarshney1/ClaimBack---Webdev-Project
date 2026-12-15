const mongoose = require('mongoose');

const scheduledJobSchema = new mongoose.Schema(
  {
    jobKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    intervalMs: {
      type: Number,
      default: 3600000,
      min: 5000,
    },
    reminderWindows: {
      type: [Number],
      default: [30, 7, 1],
    },
    batchSize: {
      type: Number,
      default: 50,
      min: 1,
      max: 500,
    },
    isRunning: {
      type: Boolean,
      default: false,
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    nextRunAt: {
      type: Date,
      default: null,
    },
    lastResult: {
      type: String,
      enum: ['idle', 'running', 'success', 'partial_failure', 'failed'],
      default: 'idle',
    },
    lastProcessedCount: {
      type: Number,
      default: 0,
    },
    lastSentCount: {
      type: Number,
      default: 0,
    },
    lastSkippedCount: {
      type: Number,
      default: 0,
    },
    lastFailureCount: {
      type: Number,
      default: 0,
    },
    lastErrorSummary: {
      type: String,
      default: null,
    },
  },
  { collection: 'scheduledJobs', timestamps: true }
);

scheduledJobSchema.index({ enabled: 1, nextRunAt: 1 });

module.exports = mongoose.models.ScheduledJob || mongoose.model('ScheduledJob', scheduledJobSchema);
