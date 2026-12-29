import { randomUUID } from 'node:crypto';
import { pool, directPool } from '../db/pool.js';
import { logger } from '../config/logger.js';
import { getGameEngine } from '../games/registry.js';
import { applyBotGameAction, loadRoomPlayerStates } from './gameService.js';

const MAX_AUTOMATIC_BOT_ACTIONS = 600; // bots may have to finish a match on their own

export async function publishPlayerGameStates(io, roomId) {
  if (!io) return;
  const playerStates = await loadRoomPlayerStates(roomId);
  for (const player of playerStates) {
    if (player.match) io.to(`user:${player.userId}`).emit('game:state-updated', player.match);
  }
}

export async function advanceBots(io, roomId) {
  const lockClient = await directPool.connect();
  let locked = false;
  let processed = 0;
  try {
    const lockResult = await lockClient.query(
      'SELECT pg_try_advisory_lock(hashtextextended($1::text, 0)) AS acquired',
      [roomId],
    );
    locked = lockResult.rows[0]?.acquired === true;
    if (!locked) return 0;

    while (processed < MAX_AUTOMATIC_BOT_ACTIONS) {
      const current = await pool.query(
        `SELECT r.id AS room_id, r.game_id, r.settings, r.max_players, r.status AS room_status,
                gs.state, gs.state_version, gs.current_turn_member_id
           FROM rooms r JOIN game_sessions gs ON gs.room_id = r.id
          WHERE r.id = $1`,
        [roomId],
      );
      const match = current.rows[0];
      if (!match || match.room_status !== 'in_progress' || !match.current_turn_member_id) break;

      const [botResult, memberResult] = await Promise.all([
        pool.query(
          "SELECT * FROM room_members WHERE id = $1 AND room_id = $2 AND is_bot = true AND status IN ('active','hidden')",
          [match.current_turn_member_id, roomId],
        ),
        pool.query(
          "SELECT * FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') ORDER BY seat_number",
          [roomId],
        ),
      ]);
      const bot = botResult.rows[0];
      if (!bot) break;
      const engine = getGameEngine(match.game_id);
      if (!engine?.available || typeof engine.getBotAction !== 'function') break;
      const botContext = {
        state: match.state,
        bot,
        room: { id: match.room_id, gameId: match.game_id, settings: match.settings, maxPlayers: match.max_players },
        members: memberResult.rows,
      };
      const action = await engine.getBotAction(botContext);
      if (!action || typeof action !== 'object') {
        logger.warn({ roomId, botMemberId: bot.id }, 'Bot engine returned no action for its turn');
        break;
      }
      const delayMs = typeof engine.getBotDelayMs === 'function' ? engine.getBotDelayMs(botContext) : 0;
      if (Number.isFinite(delayMs) && delayMs > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(delayMs, 3000)));
      await applyBotGameAction(bot.id, {
        roomId,
        clientActionId: randomUUID(),
        expectedVersion: Number(match.state_version),
        action,
      });
      processed += 1;
      await publishPlayerGameStates(io, roomId);
    }
    if (processed === MAX_AUTOMATIC_BOT_ACTIONS) {
      logger.warn({ roomId, processed }, 'Stopped bot runner at its per-run action limit');
    }
    return processed;
  } catch (error) {
    logger.error({ err: error, roomId, processed }, 'Automated bot turn failed');
    return processed;
  } finally {
    if (locked) await lockClient.query('SELECT pg_advisory_unlock(hashtextextended($1::text, 0))', [roomId]).catch(() => {});
    lockClient.release();
  }
}
