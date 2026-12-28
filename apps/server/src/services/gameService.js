import { randomUUID } from 'node:crypto';
import { pool } from '../db/pool.js';
import { getGameEngine } from '../games/registry.js';
import '../games/registerGames.js';

function viewerFromMember(member) {
  return {
    userId: member.user_id,
    memberId: member.id,
    displayName: member.display_name,
    seatNumber: member.seat_number,
    isBot: member.is_bot,
  };
}

export async function startGame(userId, roomId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = locked.rows[0];
    if (!room || room.status !== 'waiting') {
      const error = new Error('This room is not waiting to start.'); error.status = 409; throw error;
    }
    if (room.host_user_id !== userId) {
      const error = new Error('Only the room host can start this match.'); error.status = 403; throw error;
    }
    const membership = await client.query(
      "SELECT * FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') ORDER BY seat_number",
      [roomId],
    );
    if (membership.rows.length < 2) {
      const error = new Error('At least two seats must be occupied before starting.'); error.status = 400; throw error;
    }
    const engine = getGameEngine(room.game_id);
    if (!engine?.available) {
      const error = new Error('This game is not implemented yet. The room is ready, but match start will be enabled when its game module is integrated.');
      error.status = 501;
      error.code = 'GAME_MODULE_NOT_READY';
      throw error;
    }
    const roomInfo = { id: room.id, gameId: room.game_id, settings: room.settings, maxPlayers: room.max_players };
    const initialState = await engine.createInitialState({ room: roomInfo, members: membership.rows });
    const currentTurnMemberId = initialState.currentTurnMemberId || membership.rows[0].id;
    if (!membership.rows.some((member) => member.id === currentTurnMemberId)) {
      const error = new Error('The game engine selected a turn seat that is not part of this room.'); error.status = 500; throw error;
    }
    const canonicalInitialState = { ...initialState, currentTurnMemberId };
    const currentTurnMember = membership.rows.find((member) => member.id === currentTurnMemberId);
    const currentTurnUserId = currentTurnMember?.user_id ?? null;
    const hostMember = membership.rows.find((member) => member.user_id === userId);
    const publicState = await engine.getPublicState({ state: canonicalInitialState, viewer: hostMember ? viewerFromMember(hostMember) : { userId } });
    await client.query(
      `INSERT INTO game_sessions (room_id,game_id,state,public_state,state_version,current_turn_user_id,current_turn_member_id)
       VALUES ($1,$2,$3::jsonb,$4::jsonb,1,$5,$6)`,
      [roomId, room.game_id, JSON.stringify(canonicalInitialState), JSON.stringify(publicState), currentTurnUserId, currentTurnMemberId],
    );
    await client.query("UPDATE rooms SET status = 'in_progress', state_version = 1, updated_at = now() WHERE id = $1", [roomId]);
    await client.query('COMMIT');
    return { roomId, gameId: room.game_id, stateVersion: 1, publicState };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function applyAction({ userId = null, botMemberId = null, payload }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const roomResult = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [payload.roomId]);
    const room = roomResult.rows[0];
    if (!room || room.status !== 'in_progress') {
      const error = new Error('This match is not active.'); error.status = 409; throw error;
    }
    const memberResult = botMemberId
      ? await client.query("SELECT * FROM room_members WHERE room_id = $1 AND id = $2 AND is_bot = true AND status IN ('active','hidden')", [room.id, botMemberId])
      : await client.query("SELECT * FROM room_members WHERE room_id = $1 AND user_id = $2 AND is_bot = false AND status IN ('active','hidden')", [room.id, userId]);
    const member = memberResult.rows[0];
    if (!member) {
      const error = new Error(botMemberId ? 'The bot seat is no longer active.' : 'You are not an active player in this match.');
      error.status = 403;
      throw error;
    }
    const sessionResult = await client.query('SELECT * FROM game_sessions WHERE room_id = $1 FOR UPDATE', [room.id]);
    const session = sessionResult.rows[0];
    if (!session) {
      const error = new Error('Saved game state is missing.'); error.status = 500; throw error;
    }
    const engine = getGameEngine(room.game_id);
    if (!engine?.available || typeof engine.validateAndApplyAction !== 'function') {
      const error = new Error('The game rules module is not available.'); error.status = 501; throw error;
    }
    const priorAction = await client.query(
      'SELECT resulting_version FROM game_actions WHERE room_id = $1 AND client_action_id = $2',
      [room.id, payload.clientActionId],
    );
    if (priorAction.rows[0]) {
      const publicState = await engine.getPublicState({ state: session.state, viewer: viewerFromMember(member) });
      await client.query('COMMIT');
      return { duplicate: true, stateVersion: Number(session.state_version), publicState };
    }
    if (Number(session.state_version) !== payload.expectedVersion) {
      const error = new Error('The game changed before your move arrived. Refreshing the latest state.');
      error.status = 409;
      error.code = 'STATE_VERSION_CONFLICT';
      error.latestVersion = Number(session.state_version);
      error.latestPublicState = await engine.getPublicState({ state: session.state, viewer: viewerFromMember(member) });
      throw error;
    }
    const members = await client.query(
      "SELECT * FROM room_members WHERE room_id = $1 AND status IN ('active','hidden') ORDER BY seat_number",
      [room.id],
    );
    const result = await engine.validateAndApplyAction({
      state: session.state,
      action: payload.action,
      actor: viewerFromMember(member),
      room: { id: room.id, gameId: room.game_id, settings: room.settings },
      members: members.rows,
    });
    if (!result?.ok) {
      const error = new Error(result?.message || 'That move is not allowed by the game rules.');
      error.status = 422;
      error.code = result?.errorCode || 'ILLEGAL_GAME_ACTION';
      throw error;
    }
    const nextVersion = Number(session.state_version) + 1;
    const nextState = result.nextState;
    const currentTurnMemberId = result.isComplete ? null : (result.currentTurnMemberId ?? nextState.currentTurnMemberId ?? null);
    const currentTurnMember = members.rows.find((item) => item.id === currentTurnMemberId);
    const currentTurnUserId = result.isComplete ? null : (currentTurnMember?.user_id ?? null);
    if (!result.isComplete && (!currentTurnMemberId || !members.rows.some((item) => item.id === currentTurnMemberId))) {
      const error = new Error('The game engine returned an invalid next turn seat.'); error.status = 500; throw error;
    }
    if (result.isComplete && currentTurnMemberId !== null) {
      const error = new Error('A completed match must clear its current turn seat.'); error.status = 500; throw error;
    }
    const publicState = await engine.getPublicState({ state: nextState, viewer: viewerFromMember(member) });
    const completedAt = result.isComplete ? new Date() : null;
    await client.query(
      `UPDATE game_sessions SET state = $2::jsonb, public_state = $3::jsonb, state_version = $4,
             current_turn_user_id = $5, current_turn_member_id = $6, updated_at = now(), completed_at = $7
        WHERE room_id = $1`,
      [room.id, JSON.stringify(nextState), JSON.stringify(publicState), nextVersion, currentTurnUserId, currentTurnMemberId, completedAt],
    );
    await client.query(
      'UPDATE rooms SET state_version = $2, status = $3, updated_at = now() WHERE id = $1',
      [room.id, nextVersion, result.isComplete ? 'completed' : 'in_progress'],
    );
    await client.query(
      `INSERT INTO game_actions (room_id,user_id,client_action_id,action_type,action,resulting_version)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6)`,
      [room.id, userId, payload.clientActionId, String(payload.action.type || 'move').slice(0, 64), JSON.stringify(payload.action), nextVersion],
    );
    await client.query('COMMIT');
    return { duplicate: false, stateVersion: nextVersion, publicState, isComplete: Boolean(result.isComplete) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function applyGameAction(userId, payload) {
  return applyAction({ userId, payload });
}

export function applyBotGameAction(botMemberId, payload) {
  return applyAction({ botMemberId, payload: { ...payload, clientActionId: payload.clientActionId || randomUUID() } });
}

export async function loadSavedMatch(userId, roomId) {
  const result = await pool.query(
    `SELECT gs.game_id, gs.state, gs.public_state, gs.state_version, gs.updated_at, gs.completed_at,
            r.status AS room_status, m.id AS member_id, m.user_id, m.display_name, m.seat_number, m.is_bot
       FROM game_sessions gs JOIN rooms r ON r.id = gs.room_id
       JOIN room_members m ON m.room_id = r.id
      WHERE gs.room_id = $1 AND m.user_id = $2 AND m.status IN ('active','hidden')
        AND r.status IN ('in_progress','completed')`,
    [roomId, userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const engine = getGameEngine(row.game_id);
  const publicState = engine?.available
    ? await engine.getPublicState({ state: row.state, viewer: viewerFromMember(row) })
    : row.public_state;
  return {
    game_id: row.game_id,
    public_state: publicState,
    state_version: Number(row.state_version),
    updated_at: row.updated_at,
    completed_at: row.completed_at,
    room_status: row.room_status,
  };
}

export async function loadRoomPlayerStates(roomId) {
  const members = await pool.query(
    "SELECT user_id FROM room_members WHERE room_id = $1 AND user_id IS NOT NULL AND status IN ('active','hidden')",
    [roomId],
  );
  return Promise.all(members.rows.map(async ({ user_id: userId }) => ({
    userId,
    match: await loadSavedMatch(userId, roomId),
  })));
}
