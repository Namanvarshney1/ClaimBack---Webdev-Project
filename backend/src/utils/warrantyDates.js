const { WARRANTY_START_RULES } = require('../config/constants');

function toUtcMidnight(input) {
  const d = new Date(input);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Calendar-based UTC month addition (BR-04).
 * Clamps day-of-month if the target month has fewer days (e.g., Jan 31 + 1m -> Feb 28/29).
 */
function addCalendarMonthsUTC(dateInput, months) {
  const base = toUtcMidnight(dateInput);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const day = base.getUTCDate();

  const targetMonthIndex = month + Number(months);
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0)
  ).getUTCDate();

  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay));
}

function computeWarrantyDates({ purchaseDate, registrationDate = new Date(), policy }) {
  const startRule = policy?.startRule || WARRANTY_START_RULES.PURCHASE_DATE;
  const startBase =
    startRule === WARRANTY_START_RULES.REGISTRATION_DATE ? registrationDate : purchaseDate;

  const warrantyStartDate = toUtcMidnight(startBase);
  const warrantyExpiryDate = addCalendarMonthsUTC(
    warrantyStartDate,
    policy.durationMonths
  );

  return {
    warrantyStartDate,
    warrantyExpiryDate,
  };
}

function isWarrantyExpired(warrantyExpiryDate, now = new Date()) {
  const expiry = toUtcMidnight(warrantyExpiryDate);
  const today = toUtcMidnight(now);
  return today.getTime() > expiry.getTime();
}

function maskSerialNumber(serialNumber) {
  const raw = String(serialNumber || '').trim();
  if (raw.length <= 4) return '••••';
  if (raw.length <= 7) {
    return `${'•'.repeat(raw.length - 4)}${raw.slice(-4)}`;
  }
  return `${raw.slice(0, 2)}${'•'.repeat(raw.length - 6)}${raw.slice(-4)}`;
}

module.exports = {
  toUtcMidnight,
  addCalendarMonthsUTC,
  computeWarrantyDates,
  isWarrantyExpired,
  maskSerialNumber,
};
