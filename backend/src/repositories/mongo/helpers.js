const mongoose = require('mongoose');
const CounterModel = require('../../models/Counter.model');
const { ConflictError, ValidationError } = require('../../utils/AppError');
const { startOfUtcDay, endOfUtcDay } = require('../../utils/dateRange');

const OBJECT_ID_HEX_RE = /^[a-fA-F0-9]{24}$/;

function isValidObjectId(id) {
  if (!id) return false;
  const str = String(id).trim();
  return OBJECT_ID_HEX_RE.test(str) && mongoose.Types.ObjectId.isValid(str);
}

function toObjectId(id) {
  if (!isValidObjectId(id)) return null;
  return new mongoose.Types.ObjectId(String(id).trim());
}

function assertValidObjectId(id, field = 'id', message = null) {
  if (!isValidObjectId(id)) {
    throw new ValidationError(message || `Invalid ${field} identifier`, [
      { field, message: `Invalid ${field} format` },
    ], 422);
  }
  return String(id).trim();
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildUtcDateFilter(fromDate = null, toDate = null) {
  if (!fromDate && !toDate) return null;
  const range = {};
  if (fromDate) range.$gte = startOfUtcDay(new Date(fromDate));
  if (toDate) range.$lte = endOfUtcDay(new Date(toDate));
  return range;
}

function serializeDoc(
  doc,
  {
    objectIdFields = [],
    objectIdArrayFields = [],
    mapFields = [],
    omitFields = [],
  } = {}
) {
  if (!doc) return null;
  const raw = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: false }) : { ...doc };
  const id = raw._id ? String(raw._id) : raw.id ? String(raw.id) : undefined;

  delete raw._id;
  delete raw.__v;
  for (const field of omitFields) {
    delete raw[field];
  }

  for (const field of objectIdFields) {
    if (raw[field] !== undefined) {
      raw[field] = raw[field] ? String(raw[field]) : null;
    }
  }

  for (const field of objectIdArrayFields) {
    if (raw[field] !== undefined) {
      raw[field] = Array.isArray(raw[field]) ? raw[field].map((item) => String(item)) : [];
    }
  }

  for (const field of mapFields) {
    if (raw[field] instanceof Map) {
      raw[field] = Object.fromEntries(raw[field].entries());
    } else if (!raw[field] || typeof raw[field] !== 'object') {
      raw[field] = {};
    }
  }

  return { id, ...raw };
}

function rethrowMongoError(err, duplicateMessage = 'Duplicate record already exists') {
  if (!err) throw err;
  if (err.code === 11000) {
    const dupField = err.keyPattern ? Object.keys(err.keyPattern)[0] : 'record';
    throw new ConflictError(duplicateMessage, [
      { field: dupField, message: `${dupField} must be unique` },
    ]);
  }
  if (err.name === 'CastError') {
    const field = err.path || 'id';
    throw new ValidationError(`Invalid value for ${field}`, [
      { field, message: `Invalid ${field} format` },
    ], 422);
  }
  if (err.name === 'ValidationError') {
    const issues = Object.values(err.errors || {}).map((e) => ({
      field: e.path || 'body',
      message: e.message,
    }));
    throw new ValidationError('Database schema validation failed', issues, 422);
  }
  throw err;
}

async function nextSequence(counterKey) {
  const doc = await CounterModel.findOneAndUpdate(
    { _id: counterKey },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  ).lean();
  return doc.seq;
}

module.exports = {
  isValidObjectId,
  toObjectId,
  assertValidObjectId,
  escapeRegex,
  buildUtcDateFilter,
  serializeDoc,
  rethrowMongoError,
  nextSequence,
};
