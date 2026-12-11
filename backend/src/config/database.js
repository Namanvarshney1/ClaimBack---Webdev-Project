const mongoose = require('mongoose');
const env = require('./env');

/**
 * Isolated MongoDB connection module.
 * Per project roadmap, live database connections remain disabled during Parts 1-4
 * and will be enabled manually after all four parts are complete.
 */
async function connectDatabase() {
  if (!env.MONGODB_ENABLED) {
    return {
      connected: false,
      mode: env.DATA_STORE,
      message: 'MongoDB connection is disabled; running with in-memory repository.',
    };
  }

  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured when MONGODB_ENABLED=true.');
  }

  await mongoose.connect(env.MONGODB_URI, {
    autoIndex: env.NODE_ENV !== 'production',
  });

  return {
    connected: true,
    mode: 'mongodb',
    message: 'Connected to MongoDB.',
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
