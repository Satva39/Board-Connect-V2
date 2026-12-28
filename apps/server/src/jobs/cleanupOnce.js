import { runRoomCleanupOnce } from './roomCleanup.js';
import { pool, directPool } from '../db/pool.js';

try {
  const released = await runRoomCleanupOnce();
  process.stdout.write(`Room cleanup complete. Released ${released} expired code(s).\n`);
} catch (error) {
  process.stderr.write(`Room cleanup failed: ${error.message}\n`);
  process.exitCode = 1;
} finally {
  await Promise.all([pool.end(), directPool.end()]);
}
