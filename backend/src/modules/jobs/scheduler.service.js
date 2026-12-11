const env = require('../../config/env');
const { scheduledJobRepository } = require('../../repositories');
const { processWarrantyExpiryReminders } = require('./warrantyReminder.service');
const auditLogService = require('../auditLogs/auditLog.service');
const { ConflictError, NotFoundError } = require('../../utils/AppError');

const inFlightJobs = new Set();
const timers = new Map();

function buildSafeJobView(job) {
  if (!job) return null;
  return {
    id: job.id,
    jobKey: job.jobKey,
    name: job.name,
    description: job.description,
    enabled: Boolean(job.enabled),
    intervalMs: job.intervalMs,
    reminderWindows: job.reminderWindows || [30, 7, 1],
    batchSize: job.batchSize || 50,
    isRunning: inFlightJobs.has(job.id) || Boolean(job.isRunning),
    lastRunAt: job.lastRunAt,
    nextRunAt: job.enabled ? job.nextRunAt : null,
    lastResult: job.lastResult || 'idle',
    lastProcessedCount: job.lastProcessedCount || 0,
    lastSentCount: job.lastSentCount || 0,
    lastSkippedCount: job.lastSkippedCount || 0,
    lastFailureCount: job.lastFailureCount || 0,
    lastErrorSummary: job.lastErrorSummary || null,
    updatedAt: job.updatedAt,
  };
}

async function listJobs() {
  const jobs = await scheduledJobRepository.list();
  return jobs.map(buildSafeJobView);
}

async function getJobById(id) {
  const job = await scheduledJobRepository.findById(id);
  if (!job) {
    throw new NotFoundError('Scheduled job not found');
  }
  return buildSafeJobView(job);
}

async function runJob(id, { trigger = 'manual', actor = null, now = new Date(), simulation = false } = {}) {
  const job = await scheduledJobRepository.findById(id);
  if (!job) {
    throw new NotFoundError('Scheduled job not found');
  }

  if (inFlightJobs.has(job.id)) {
    throw new ConflictError('This scheduled job is already running');
  }

  inFlightJobs.add(job.id);
  const startedAt = new Date();
  await scheduledJobRepository.updateById(job.id, {
    isRunning: true,
    lastResult: 'running',
  });

  try {
    let summary;
    if (job.jobKey === 'warranty_expiry_reminder') {
      summary = await processWarrantyExpiryReminders({
        now,
        reminderWindows: job.reminderWindows,
        batchSize: job.batchSize,
      });
    } else {
      throw new NotFoundError(`No handler registered for job ${job.jobKey}`);
    }

    const lastResult = summary.failureCount > 0 ? 'partial_failure' : 'success';
    const updated = await scheduledJobRepository.updateById(job.id, {
      isRunning: false,
      lastRunAt: startedAt,
      nextRunAt: job.enabled ? new Date(Date.now() + (job.intervalMs || env.SCHEDULER_INTERVAL_MS)) : null,
      lastResult,
      lastProcessedCount: summary.processedCount,
      lastSentCount: summary.sentCount,
      lastSkippedCount: summary.skippedCount,
      lastFailureCount: summary.failureCount,
      lastErrorSummary: summary.lastErrorSummary,
    });

    await auditLogService.recordAudit({
      actor,
      actorRole: actor?.role || 'system',
      action: 'SCHEDULED_JOB_EXECUTED',
      entityType: 'ScheduledJob',
      entityId: job.id,
      description: `Executed ${job.name} (${trigger}${simulation ? ', simulated date' : ''}): processed=${summary.processedCount}, sent=${summary.sentCount}, skipped=${summary.skippedCount}, failed=${summary.failureCount}`,
      after: {
        lastResult,
        processedCount: summary.processedCount,
        sentCount: summary.sentCount,
        skippedCount: summary.skippedCount,
        failureCount: summary.failureCount,
      },
    });

    return {
      job: buildSafeJobView(updated),
      summary,
    };
  } catch (err) {
    await scheduledJobRepository.updateById(job.id, {
      isRunning: false,
      lastRunAt: startedAt,
      nextRunAt: job.enabled ? new Date(Date.now() + (job.intervalMs || env.SCHEDULER_INTERVAL_MS)) : null,
      lastResult: 'failed',
      lastErrorSummary: String(err?.message || 'Job execution failed').slice(0, 300),
    });
    if (trigger === 'manual') {
      throw err;
    }
    return null;
  } finally {
    inFlightJobs.delete(job.id);
  }
}

async function updateJobConfig(id, actor, config) {
  const job = await scheduledJobRepository.findById(id);
  if (!job) {
    throw new NotFoundError('Scheduled job not found');
  }

  const before = {
    enabled: job.enabled,
    intervalMs: job.intervalMs,
    reminderWindows: job.reminderWindows,
    batchSize: job.batchSize,
  };

  const nextEnabled = config.enabled !== undefined ? config.enabled : job.enabled;
  const nextInterval = config.intervalMs !== undefined ? config.intervalMs : job.intervalMs;

  const updated = await scheduledJobRepository.updateById(job.id, {
    enabled: nextEnabled,
    intervalMs: nextInterval,
    reminderWindows: config.reminderWindows ?? job.reminderWindows,
    batchSize: config.batchSize ?? job.batchSize,
    nextRunAt: nextEnabled ? new Date(Date.now() + nextInterval) : null,
  });

  if (env.SCHEDULER_ENABLED) {
    rescheduleTimer(updated);
  }

  await auditLogService.recordAudit({
    actor,
    action: 'SCHEDULED_JOB_CONFIG_UPDATED',
    entityType: 'ScheduledJob',
    entityId: job.id,
    description: `Updated configuration for ${job.name}`,
    before,
    after: {
      enabled: updated.enabled,
      intervalMs: updated.intervalMs,
      reminderWindows: updated.reminderWindows,
      batchSize: updated.batchSize,
    },
  });

  return buildSafeJobView(updated);
}

function rescheduleTimer(job) {
  if (timers.has(job.id)) {
    clearInterval(timers.get(job.id));
    timers.delete(job.id);
  }
  if (!job.enabled || !env.SCHEDULER_ENABLED) return;

  const intervalMs = Math.max(5000, Number(job.intervalMs || env.SCHEDULER_INTERVAL_MS));
  const timer = setInterval(() => {
    if (!inFlightJobs.has(job.id)) {
      runJob(job.id, { trigger: 'scheduled' }).catch(() => {});
    }
  }, intervalMs);

  // Do not keep process alive solely for background scheduler during exits
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  timers.set(job.id, timer);
}

async function startScheduler() {
  if (!env.SCHEDULER_ENABLED) return { started: false, reason: 'disabled' };
  const jobs = await scheduledJobRepository.list();
  for (const job of jobs) {
    if (job.enabled) {
      await scheduledJobRepository.updateById(job.id, {
        nextRunAt: new Date(Date.now() + (job.intervalMs || env.SCHEDULER_INTERVAL_MS)),
      });
      rescheduleTimer(job);
    }
  }
  return { started: true, jobCount: jobs.filter((j) => j.enabled).length };
}

function stopScheduler() {
  for (const timer of timers.values()) {
    clearInterval(timer);
  }
  timers.clear();
}

module.exports = {
  listJobs,
  getJobById,
  runJob,
  updateJobConfig,
  startScheduler,
  stopScheduler,
  inFlightJobs,
};
