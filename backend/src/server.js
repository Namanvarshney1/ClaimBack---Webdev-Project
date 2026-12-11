const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const app = require('./app');
const schedulerService = require('./modules/jobs/scheduler.service');

async function startServer() {
  const dbState = await connectDatabase();

  const server = app.listen(env.PORT, () => {
    console.log(`ClaimBack API listening on http://localhost:${env.PORT}`);
    console.log(`Storage mode: ${dbState.mode} (MongoDB connected: ${dbState.connected})`);
  });

  await schedulerService.startScheduler();

  const shutdown = async () => {
    schedulerService.stopScheduler();
    await new Promise((resolve) => server.close(resolve));
    await disconnectDatabase();
  };

  process.once('SIGTERM', () => {
    shutdown().finally(() => process.exit(0));
  });
  process.once('SIGINT', () => {
    shutdown().finally(() => process.exit(0));
  });

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start ClaimBack backend:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
