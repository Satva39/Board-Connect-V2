import { randomBytes, randomInt } from 'node:crypto';
import { GAME_CATALOG } from '@boardconnect/shared';
import { pool } from '../db/pool.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeRoomCode() {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

function publicMember(row) {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    seatNumber: row.seat_number,
    isBot: row.is_bot,
    botDifficulty: row.bot_difficulty,
    status: row.status,
  };
}

export async function getRoomSnapshot(roomId, requesterId) {
  const result = await pool.query(
    `SELECT r.*, m.status AS my_membership_status
       FROM rooms r
       LEFT JOIN room_members m ON m.room_id = r.id AND m.user_id = $2
      WHERE r.id = $1 AND r.status <> 'deleted'`,
    [roomId, requesterId],
  );
  const room = result.rows[0];
  if (!room || !['active', 'hidden'].includes(room.my_membership_status)) return null;
  const members = await pool.query(
    `SELECT id, user_id, display_name, seat_number, is_bot, bot_difficulty, status
       FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') ORDER BY seat_number`,
    [roomId],
  );
  const game = GAME_CATALOG.find((item) => item.id === room.game_id);
  return {
    id: room.id,
    code: room.code,
    name: room.name,
    gameId: room.game_id,
    gameName: game?.name ?? room.game_id,
    mode: room.mode,
    maxPlayers: room.max_players,
    botCount: room.bot_count,
    botDifficulty: room.bot_difficulty,
    isPrivate: room.is_private,
    status: room.status,
    settings: room.settings,
    stateVersion: Number(room.state_version),
    hostUserId: room.host_user_id,
    myMembershipStatus: room.my_membership_status,
    codeReusableAt: room.code_reusable_at,
    members: members.rows.map(publicMember),
  };
}

export async function updateRoomSettings(userId, roomId, settings) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = current.rows[0];
    if (!room || room.status !== 'waiting') {
      const error = new Error('Room settings can only be changed before the match starts.'); error.status = 409; throw error;
    }
    if (room.host_user_id !== userId) {
      const error = new Error('Only the room host can change game settings.'); error.status = 403; throw error;
    }
    let nextSettings;
    if (room.game_id === 'snake_ladders') {
      nextSettings = { ...room.settings, extraTurnOnSix: settings.extraTurnOnSix === true };
    } else if (room.game_id === 'business') {
      const roundLimit = settings.roundLimit ?? 60;
      if (!Number.isInteger(roundLimit) || roundLimit < 10 || roundLimit > 200) {
        const error = new Error('Business round limit must be a whole number from 10 to 200.'); error.status = 422; throw error;
      }
      nextSettings = { ...room.settings, roundLimit };
    } else {
      const error = new Error('These settings are not supported for this game.'); error.status = 422; throw error;
    }
    await client.query('UPDATE rooms SET settings = $2::jsonb, updated_at = now() WHERE id = $1', [roomId, JSON.stringify(nextSettings)]);
    await client.query('COMMIT');
    return getRoomSnapshot(roomId, userId);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function createRoom(user, input) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let room;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = makeRoomCode();
      await client.query("DELETE FROM rooms WHERE code = $1 AND status = 'deleted' AND code_reusable_at <= now()", [code]);
      try {
        const inserted = await client.query(
          `INSERT INTO rooms (code, name, game_id, host_user_id, mode, max_players, bot_count, bot_difficulty, is_private, settings)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING *`,
          [code, input.name, input.gameId, user.id, input.mode, input.maxPlayers, input.botCount, input.botDifficulty, input.isPrivate, JSON.stringify(input.settings)],
        );
        room = inserted.rows[0];
        break;
      } catch (error) {
        if (error.code !== '23505' || attempt === 7) throw error;
      }
    }
    await client.query(
      `INSERT INTO room_members (room_id, user_id, display_name, seat_number, is_bot)
       VALUES ($1,$2,$3,1,false)`,
      [room.id, user.id, user.username || 'Player'],
    );
    for (let index = 0; index < input.botCount; index += 1) {
      const botKey = `bot-${randomBytes(8).toString('hex')}`;
      await client.query(
        `INSERT INTO room_members (room_id, bot_key, display_name, seat_number, is_bot, bot_difficulty)
         VALUES ($1,$2,$3,$4,true,$5)`,
        [room.id, botKey, `Bot ${index + 1}`, index + 2, input.botDifficulty],
      );
    }
    await client.query('COMMIT');
    return getRoomSnapshot(room.id, user.id);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function joinRoomByCode(user, code) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM rooms WHERE code = $1 FOR UPDATE', [code]);
    const room = found.rows[0];
    if (!room || room.status === 'deleted' || (room.code_reusable_at && new Date(room.code_reusable_at) <= new Date())) {
      const error = new Error('That room code is not active. Check the code or ask the host for a new one.');
      error.status = 404;
      throw error;
    }
    const existing = await client.query('SELECT * FROM room_members WHERE room_id = $1 AND user_id = $2 FOR UPDATE', [room.id, user.id]);
    if (existing.rows[0]) {
      if (existing.rows[0].status === 'removed') {
        const error = new Error('You have been removed from this room.');
        error.status = 403;
        throw error;
      }
      let seatNumber = existing.rows[0].seat_number;
      if (existing.rows[0].status === 'left' && room.status === 'waiting') {
        const activeSeats = await client.query("SELECT seat_number FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') AND id <> $2", [room.id, existing.rows[0].id]);
        const occupiedSeats = new Set(activeSeats.rows.map((row) => row.seat_number));
        if (occupiedSeats.has(seatNumber)) {
          seatNumber = null;
          for (let candidate = 1; candidate <= room.max_players; candidate += 1) { if (!occupiedSeats.has(candidate)) { seatNumber = candidate; break; } }
          if (seatNumber === null) { const error = new Error('This room is full.'); error.status = 409; throw error; }
        }
      }
      await client.query("UPDATE room_members SET status = 'active', seat_number = $2, left_at = NULL WHERE id = $1", [existing.rows[0].id, seatNumber]);
      await client.query('UPDATE rooms SET host_user_id = COALESCE(host_user_id, $2), updated_at = now() WHERE id = $1', [room.id, user.id]);
      await client.query('COMMIT');
      return getRoomSnapshot(room.id, user.id);
    }
    if (room.mode === 'bots') {
      const error = new Error('This is a solo bot-practice room and does not accept additional human players.');
      error.status = 403;
      throw error;
    }
    if (room.status !== 'waiting') {
      const error = new Error('This match has already started. Only previous participants can rejoin.');
      error.status = 409;
      throw error;
    }
    const occupied = await client.query(
      "SELECT seat_number FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') ORDER BY seat_number",
      [room.id],
    );
    const used = new Set(occupied.rows.map((row) => row.seat_number));
    let seat = null;
    for (let candidate = 1; candidate <= room.max_players; candidate += 1) {
      if (!used.has(candidate)) { seat = candidate; break; }
    }
    if (seat === null) {
      const error = new Error('This room is full.');
      error.status = 409;
      throw error;
    }
    await client.query(
      "INSERT INTO room_members (room_id,user_id,display_name,seat_number,is_bot,status) VALUES ($1,$2,$3,$4,false,'active')",
      [room.id, user.id, user.username || 'Player', seat],
    );
    await client.query('UPDATE rooms SET host_user_id = COALESCE(host_user_id, $2), updated_at = now() WHERE id = $1', [room.id, user.id]);
    await client.query('COMMIT');
    return getRoomSnapshot(room.id, user.id);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listMyRooms(userId) {
  const result = await pool.query(
    `SELECT r.id, r.code, r.name, r.game_id, r.mode, r.max_players, r.status, r.updated_at,
            r.host_user_id, COUNT(*) FILTER (WHERE m2.status IN ('active','hidden'))::int AS active_players
       FROM room_members mine JOIN rooms r ON r.id = mine.room_id
       LEFT JOIN room_members m2 ON m2.room_id = r.id
      WHERE mine.user_id = $1 AND mine.status = 'active' AND r.status <> 'deleted'
      GROUP BY r.id ORDER BY r.updated_at DESC`,
    [userId],
  );
  return result.rows;
}

export async function leaveRoom(userId, roomId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      "UPDATE room_members SET status = 'left', left_at = now() WHERE room_id = $1 AND user_id = $2 AND status IN ('active','hidden') RETURNING id",
      [roomId, userId],
    );
    if (!result.rowCount) {
      const error = new Error('You are not an active member of this room.');
      error.status = 404;
      throw error;
    }
    await client.query(
      `UPDATE rooms SET host_user_id = (
         SELECT user_id FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') AND is_bot = false
         ORDER BY seat_number LIMIT 1
       ), updated_at = now()
       WHERE id = $1 AND host_user_id = $2`,
      [roomId, userId],
    );
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function hideRoom(userId, roomId) {
  const result = await pool.query(
    "UPDATE room_members SET status = 'hidden' WHERE room_id = $1 AND user_id = $2 AND status = 'active' RETURNING id",
    [roomId, userId],
  );
  if (!result.rowCount) {
    const error = new Error('This room cannot be removed from your room list.');
    error.status = 404;
    throw error;
  }
}

export async function deleteRoomForEveryone(userId, roomId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE rooms SET status = 'deleted', deleted_at = now(), code_reusable_at = now() + interval '48 hours', updated_at = now()
        WHERE id = $1 AND host_user_id = $2 AND status <> 'deleted'
        RETURNING id, code, code_reusable_at`,
      [roomId, userId],
    );
    if (!result.rowCount) {
      const error = new Error('Only the current host can delete this room for everyone.');
      error.status = 403;
      throw error;
    }
    await client.query("UPDATE room_members SET status = 'removed', left_at = now() WHERE room_id = $1 AND status <> 'removed'", [roomId]);
    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

