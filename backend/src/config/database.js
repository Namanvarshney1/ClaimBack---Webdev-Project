const mongoose = require('mongoose');
const env = require('./env');

/**
 * MongoDB connection module.
 * Enforces strict fail-fast behavior when MongoDB persistence is configured:
 * never falls back silently to in-memory storage.
 */
async function connectDatabase() {
  if (!['memory', 'mongodb'].includes(env.DATA_STORE)) {
    throw new Error(`Unsupported DATA_STORE value "${env.DATA_STORE}". Expected "memory" or "mongodb".`);
  }

  if (env.DATA_STORE === 'mongodb' && !env.MONGODB_ENABLED) {
    throw new Error('Configuration mismatch: DATA_STORE=mongodb requires MONGODB_ENABLED=true.');
  }

  if (env.MONGODB_ENABLED && env.DATA_STORE !== 'mongodb') {
    throw new Error('Configuration mismatch: MONGODB_ENABLED=true requires DATA_STORE=mongodb.');
  }

  if (!env.MONGODB_ENABLED) {
    return {
      connected: false,
      mode: env.DATA_STORE,
      dbName: null,
      message: 'MongoDB connection is disabled; running with in-memory repository.',
    };
  }

  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured when MONGODB_ENABLED=true.');
  }

  if (mongoose.connection.readyState === 1) {
    return {
      connected: true,
      mode: 'mongodb',
      dbName: mongoose.connection.name || env.MONGODB_DB_NAME,
      message: 'Already connected to MongoDB.',
    };
  }

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME || 'ClaimBack',
    autoIndex: env.NODE_ENV !== 'production',
    serverSelectionTimeoutMS: Number(process.env.MONGODB_CONNECT_TIMEOUT_MS || 10000),
  });

  // Verify database responsiveness before exposing API traffic
  await mongoose.connection.db.admin().command({ ping: 1 });

  return {
    connected: true,
    mode: 'mongodb',
    dbName: mongoose.connection.name || env.MONGODB_DB_NAME,
    message: `Connected to MongoDB database "${mongoose.connection.name || env.MONGODB_DB_NAME}".`,
  };
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
