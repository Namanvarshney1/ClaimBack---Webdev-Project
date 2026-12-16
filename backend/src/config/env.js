const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const requireEnv = (key, fallback) => {
  const value = process.env[key];
  if (value !== undefined && value !== '') return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required environment variable: ${key}`);
};

const parseReminderWindows = (raw) => {
  const source = String(raw || '30,7,1');
  const parsed = source
    .split(',')
    .map((v) => Number.parseInt(v.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 365);
  return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => b - a) : [30, 7, 1];
};

const parsePositiveInt = (raw, fallback, min = 1) => {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return parsed;
};

const isTestMemoryMode =
  process.env.NODE_ENV === 'test' && process.env.TEST_USE_MONGODB !== 'true';

const resolvedDataStore = isTestMemoryMode
  ? 'memory'
  : (process.env.DATA_STORE || 'memory').trim().toLowerCase();

const resolvedMongoEnabled = isTestMemoryMode
  ? false
  : process.env.MONGODB_ENABLED === 'true';

const env = Object.freeze({
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parsePositiveInt(process.env.PORT, 5000, 1),
  JWT_ACCESS_SECRET: requireEnv(
    'JWT_ACCESS_SECRET',
    process.env.NODE_ENV === 'test' ? 'test-access-secret-minimum-32-chars-ok' : undefined
  ),
  JWT_REFRESH_SECRET: requireEnv(
    'JWT_REFRESH_SECRET',
    process.env.NODE_ENV === 'test' ? 'test-refresh-secret-minimum-32-chars-ok' : undefined
  ),
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  COOKIE_SECURE: process.env.COOKIE_SECURE === 'true',
  COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE || 'lax',
  DATA_STORE: resolvedDataStore,
  MONGODB_ENABLED: resolvedMongoEnabled,
  MONGODB_URI: process.env.MONGODB_URI || '',
  MONGODB_DB_NAME: process.env.MONGODB_DB_NAME || 'ClaimBack',
  SCHEDULER_ENABLED:
    process.env.NODE_ENV === 'test'
      ? false
      : process.env.SCHEDULER_ENABLED !== 'false',
  SCHEDULER_INTERVAL_MS: parsePositiveInt(process.env.SCHEDULER_INTERVAL_MS, 60 * 60 * 1000, 5000),
  SCHEDULER_BATCH_SIZE: parsePositiveInt(process.env.SCHEDULER_BATCH_SIZE, 50, 1),
  WARRANTY_REMINDER_WINDOWS: parseReminderWindows(process.env.WARRANTY_REMINDER_WINDOWS),
});

module.exports = env;
