const { ValidationError } = require('./AppError');

const DATE_PRESETS = Object.freeze([
  'today',
  '7d',
  '30d',
  '90d',
  'this_month',
  'previous_month',
  'custom',
  'all',
]);

function startOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function parseStrictDate(value, fieldName) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`Invalid ${fieldName}`, [
      { field: fieldName, message: `${fieldName} must be a valid ISO or YYYY-MM-DD date` },
    ], 422);
  }
  return parsed;
}

/**
 * Resolves a preset or custom date filter into consistent UTC boundaries.
 */
function resolveAnalyticsDateRange({ preset = '', fromDate = '', toDate = '' } = {}, now = new Date()) {
  const effectivePreset = preset || (fromDate || toDate ? 'custom' : 'all');

  if (!DATE_PRESETS.includes(effectivePreset)) {
    throw new ValidationError('Invalid date preset', [
      { field: 'preset', message: `Preset must be one of: ${DATE_PRESETS.join(', ')}` },
    ], 422);
  }

  const todayStart = startOfUtcDay(now);
  const todayEnd = endOfUtcDay(now);

  if (effectivePreset === 'all') {
    return {
      preset: 'all',
      fromDate: null,
      toDate: null,
      timezone: 'UTC',
    };
  }

  if (effectivePreset === 'today') {
    return { preset: 'today', fromDate: todayStart, toDate: todayEnd, timezone: 'UTC' };
  }

  if (effectivePreset === '7d' || effectivePreset === '30d' || effectivePreset === '90d') {
    const days = effectivePreset === '7d' ? 6 : effectivePreset === '30d' ? 29 : 89;
    const from = new Date(todayStart.getTime() - days * 24 * 60 * 60 * 1000);
    return { preset: effectivePreset, fromDate: from, toDate: todayEnd, timezone: 'UTC' };
  }

  if (effectivePreset === 'this_month') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    return { preset: 'this_month', fromDate: from, toDate: todayEnd, timezone: 'UTC' };
  }

  if (effectivePreset === 'previous_month') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
    const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    return { preset: 'previous_month', fromDate: from, toDate: to, timezone: 'UTC' };
  }

  // Custom date range
  if (!fromDate || !toDate) {
    throw new ValidationError('Both fromDate and toDate are required for custom date ranges', [
      { field: 'fromDate', message: 'Provide both start and end dates' },
    ], 422);
  }

  const start = startOfUtcDay(parseStrictDate(fromDate, 'fromDate'));
  const end = endOfUtcDay(parseStrictDate(toDate, 'toDate'));

  if (start.getTime() > end.getTime()) {
    throw new ValidationError('fromDate cannot be after toDate', [
      { field: 'fromDate', message: 'Start date must be on or before end date' },
    ], 422);
  }

  return {
    preset: 'custom',
    fromDate: start,
    toDate: end,
    timezone: 'UTC',
  };
}

function isWithinRange(dateValue, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  if (!dateValue) return false;
  const ts = new Date(dateValue).getTime();
  if (Number.isNaN(ts)) return false;
  if (fromDate && ts < fromDate.getTime()) return false;
  if (toDate && ts > toDate.getTime()) return false;
  return true;
}

function toUtcDayKey(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return d.toISOString().slice(0, 10);
}

function toUtcMonthKey(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return d.toISOString().slice(0, 7);
}

module.exports = {
  DATE_PRESETS,
  resolveAnalyticsDateRange,
  isWithinRange,
  toUtcDayKey,
  toUtcMonthKey,
  startOfUtcDay,
  endOfUtcDay,
};
