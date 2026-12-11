const env = require('../../config/env');
const { REGISTRATION_STATUSES, WARRANTY_STATUSES } = require('../../config/constants');
const {
  registrationRepository,
  productRepository,
  reminderLogRepository,
  notificationRepository,
} = require('../../repositories');
const notificationService = require('../notifications/notification.service');
const { startOfUtcDay } = require('../../utils/dateRange');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function normalizeWindows(windows) {
  const source = Array.isArray(windows) && windows.length > 0 ? windows : env.WARRANTY_REMINDER_WINDOWS;
  return Array.from(
    new Set(source.map((n) => Number.parseInt(n, 10)).filter((n) => Number.isInteger(n) && n >= 0))
  ).sort((a, b) => a - b); // ascending: e.g. [1, 7, 30]
}

function buildDeduplicationKey(registeredProductId, windowDays, expiryDate) {
  const expiryIso = startOfUtcDay(new Date(expiryDate)).toISOString().slice(0, 10);
  return `${registeredProductId}:${windowDays}:${expiryIso}`;
}

/**
 * Evaluates verified active warranties in bounded batches against configured reminder windows.
 * Safe against partial item failures, duplicate runs, and missing email providers.
 */
async function processWarrantyExpiryReminders({
  now = new Date(),
  reminderWindows = null,
  batchSize = null,
} = {}) {
  const sortedAscWindows = normalizeWindows(reminderWindows);
  const resolvedBatchSize = Math.max(1, Number(batchSize || env.SCHEDULER_BATCH_SIZE || 50));
  const todayUtc = startOfUtcDay(new Date(now));

  let offset = 0;
  let hasMore = true;
  let processedCount = 0;
  let sentCount = 0;
  let skippedCount = 0;
  let failureCount = 0;
  const errors = [];

  while (hasMore) {
    const batch = await registrationRepository.listBatch({ offset, limit: resolvedBatchSize });
    offset += batch.items.length;
    hasMore = batch.hasMore;

    for (const reg of batch.items) {
      processedCount += 1;
      try {
        // Ignore unverified, rejected, voided, suspended, or already expired warranties
        if (
          reg.verificationStatus !== REGISTRATION_STATUSES.VERIFIED ||
          reg.warrantyStatus !== WARRANTY_STATUSES.ACTIVE ||
          !reg.warrantyExpiryDate
        ) {
          skippedCount += 1;
          continue;
        }

        const expiryUtc = startOfUtcDay(new Date(reg.warrantyExpiryDate));
        if (Number.isNaN(expiryUtc.getTime())) {
          skippedCount += 1;
          continue;
        }

        const daysRemaining = Math.round((expiryUtc.getTime() - todayUtc.getTime()) / MS_PER_DAY);

        // Already past expiry -> update expired status cleanly instead of emitting future-expiry reminder
        if (daysRemaining < 0) {
          await registrationRepository.updateById(reg.id, {
            warrantyStatus: WARRANTY_STATUSES.EXPIRED,
          });
          skippedCount += 1;
          continue;
        }

        // Match the tightest window containing daysRemaining (e.g. 30d -> 30, 7d -> 7, 1d -> 1)
        const matchedWindow = sortedAscWindows.find((w) => daysRemaining <= w);
        if (matchedWindow === undefined) {
          skippedCount += 1;
          continue;
        }

        const deduplicationKey = buildDeduplicationKey(reg.id, matchedWindow, expiryUtc);
        const existingReminder = await reminderLogRepository.findByDeduplicationKey(deduplicationKey);
        if (existingReminder) {
          skippedCount += 1;
          continue;
        }

        const prefs = await notificationRepository.getPreferences(reg.customerId);
        if (!prefs.inAppEnabled && !prefs.emailEnabled) {
          await reminderLogRepository.create({
            deduplicationKey,
            registeredProductId: reg.id,
            customerId: reg.customerId,
            windowDays: matchedWindow,
            expiryDate: expiryUtc,
            deliveryStatus: 'skipped_preference',
            emailStatus: 'skipped',
          });
          skippedCount += 1;
          continue;
        }

        const product = await productRepository.findById(reg.productId);
        const productName = product?.name || 'Registered Product';
        const expiryFormatted = expiryUtc.toISOString().slice(0, 10);
        const dayText =
          daysRemaining === 0
            ? 'expires today'
            : daysRemaining === 1
              ? 'expires in 1 day'
              : `expires in ${daysRemaining} days`;

        const notification = await notificationService.notifyUser({
          userId: reg.customerId,
          businessId: reg.manufacturerId,
          type: 'warranty_expiry_reminder',
          title: `Warranty expiry reminder (${matchedWindow}-day window)`,
          message: `Your warranty for ${productName} (${reg.registrationRef}) ${dayText} on ${expiryFormatted}.`,
          relatedEntityType: 'RegisteredProduct',
          relatedEntityId: reg.id,
        });

        await reminderLogRepository.create({
          deduplicationKey,
          registeredProductId: reg.id,
          customerId: reg.customerId,
          windowDays: matchedWindow,
          expiryDate: expiryUtc,
          notificationId: notification?.id || null,
          deliveryStatus: 'sent',
          emailStatus: notification?.deliveryChannels?.email?.status || 'skipped',
        });

        sentCount += 1;
      } catch (err) {
        failureCount += 1;
        errors.push(`Registration ${reg.id}: ${err?.message || 'processing error'}`);
      }
    }
  }

  return {
    processedCount,
    sentCount,
    skippedCount,
    failureCount,
    lastErrorSummary: errors.length > 0 ? errors.slice(0, 3).join('; ').slice(0, 400) : null,
  };
}

module.exports = {
  processWarrantyExpiryReminders,
  buildDeduplicationKey,
  normalizeWindows,
};
