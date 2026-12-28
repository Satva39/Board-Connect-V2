import cron from 'node-cron';
import { directPool } from '../db/pool.js';
import { logger } from '../config/logger.js';

const CLEANUP_LOCK_ID = 726_384_190;

export async function runRoomCleanupOnce() {
  const client = await directPool.connect();
  let locked = false;
  try {
    const lock = await client.query('SELECT pg_try_advisory_lock($1) AS acquired', [CLEANUP_LOCK_ID]);
    locked = lock.rows[0]?.acquired === true;
    if (!locked) return 0;
    const result = await client.query(
      "DELETE FROM rooms WHERE status = 'deleted' AND code_reusable_at IS NOT NULL AND code_reusable_at <= now() RETURNING code",
    );
    if (result.rowCount) logger.info({ releasedCodes: result.rowCount }, 'Expired room codes released');
    return result.rowCount;
  } finally {
    if (locked) await client.query('SELECT pg_advisory_unlock($1)', [CLEANUP_LOCK_ID]).catch(() => {});
    client.release();
  }
}

export function startRoomCleanupJob() {
  return cron.schedule('*/15 * * * *', async () => {
    try { await runRoomCleanupOnce(); }
    catch (error) { logger.error({ err: error }, 'Room cleanup job failed'); }
  }, { timezone: 'UTC' });
}
