import { createServer } from 'node:http';
import { createApp } from './app.js';
import './games/registerGames.js';
import { attachSocketServer } from './realtime/socketServer.js';
import { startRoomCleanupJob } from './jobs/roomCleanup.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pool, directPool } from './db/pool.js';

const app = createApp();
const httpServer = createServer(app);
const io = attachSocketServer(httpServer);
app.set('io', io);
const cleanupJob = env.ROOM_CLEANUP_ENABLED ? startRoomCleanupJob() : { stop() {} };

httpServer.listen(env.API_PORT, () => {
  logger.info({ port: env.API_PORT, environment: env.NODE_ENV }, 'BoardConnect API is listening');
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down BoardConnect API');
  cleanupJob.stop();
  io.close();
  httpServer.close(async () => {
    await Promise.all([pool.end(), directPool.end()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
