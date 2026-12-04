const dotenv = require('dotenv');
const { loadEnvConfig } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');

dotenv.config();

let server;

async function startServer() {
  const envConfig = loadEnvConfig();
  await connectDB(envConfig.mongoUri);

  const app = createApp(envConfig);
  server = app.listen(envConfig.port, () => {
    console.log('=================================================');
    console.log(`🚀 InventIQ Server initialized in [${envConfig.nodeEnv}] mode`);
    console.log(`📡 Listening on http://localhost:${envConfig.port}`);
    console.log(`🏥 Health Check: http://localhost:${envConfig.port}/api/health`);
    console.log('=================================================');
  });
}

async function shutdown(signal) {
  console.log(`\n🛑 Received ${signal}. Shutting down gracefully...`);
  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
    console.log('✅ HTTP server and MongoDB connection closed.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error during graceful shutdown:', err.message);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled Promise Rejection:', reason instanceof Error ? reason.message : reason);
  shutdown('unhandledRejection');
});

process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err.message);
  shutdown('uncaughtException');
});

startServer().catch((err) => {
  console.error('❌ Server startup aborted:', err.message);
  process.exit(1);
});
