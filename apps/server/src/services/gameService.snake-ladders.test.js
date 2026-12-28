import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPool } = vi.hoisted(() => ({ mockPool: { connect: vi.fn(), query: vi.fn() } }));
vi.mock('../db/pool.js', () => ({ pool: mockPool, directPool: mockPool }));

import { applyGameAction, loadSavedMatch } from './gameService.js';
import { getGameEngine } from '../games/registry.js';
import '../games/registerGames.js';

const roomId = 'room-snake';
const clientActionId = 'action-0001';
const host = { id: 'seat-1', room_id: roomId, user_id: 'user-1', display_name: 'One', seat_number: 1, is_bot: false, status: 'active' };
const guest = { id: 'seat-2', room_id: roomId, user_id: 'user-2', display_name: 'Two', seat_number: 2, is_bot: false, status: 'active' };
let client;
let room;
let session;
let actions;
let members;

function makeClient() {
  return {
    release: vi.fn(),
    query: vi.fn(async (sql, params = []) => {
      const statement = sql.trim().replace(/\s+/g, ' ').toLowerCase();
      if (statement === 'begin' || statement === 'commit' || statement === 'rollback') return { rows: [] };
      if (statement.startsWith('select * from rooms')) return { rows: room && room.id === params[0] ? [{ ...room }] : [] };
      if (statement.startsWith('select * from room_members where room_id = $1 and user_id = $2')) {
        return { rows: members.filter((item) => item.room_id === params[0] && item.user_id === params[1] && item.is_bot === false).map((item) => ({ ...item })) };
      }
      if (statement.startsWith('select * from room_members where room_id = $1 and id = $2')) {
        return { rows: members.filter((item) => item.room_id === params[0] && item.id === params[1] && item.is_bot === true).map((item) => ({ ...item })) };
      }
      if (statement.startsWith('select * from game_sessions')) return { rows: session ? [{ ...session }] : [] };
      if (statement.startsWith('select resulting_version from game_actions')) {
        return { rows: actions.filter((item) => item.client_action_id === params[1]).map((item) => ({ resulting_version: item.resulting_version })) };
      }
      if (statement.startsWith('select * from room_members where room_id = $1 and status')) return { rows: members.filter((item) => item.room_id === params[0]).map((item) => ({ ...item })) };
      if (statement.startsWith('update game_sessions set state')) {
        session = {
          ...session,
          state: JSON.parse(params[1]),
          public_state: JSON.parse(params[2]),
          state_version: params[3],
          current_turn_user_id: params[4],
          current_turn_member_id: params[5],
          completed_at: params[6],
        };
        return { rows: [] };
      }
      if (statement.startsWith('update rooms set state_version')) {
        room = { ...room, state_version: params[1], status: params[2] };
        return { rows: [] };
      }
      if (statement.startsWith('insert into game_actions')) {
        actions.push({ client_action_id: params[2], resulting_version: params[5], action: JSON.parse(params[4]) });
        return { rows: [] };
      }
      throw new Error(`Unexpected SQL in test double: ${statement}`);
    }),
  };
}

beforeEach(() => {
  const engine = getGameEngine('snake_ladders');
  members = [{ ...host }, { ...guest }];
  room = { id: roomId, game_id: 'snake_ladders', status: 'in_progress', settings: {}, max_players: 2, host_user_id: host.user_id, state_version: 1 };
  session = {
    room_id: roomId,
    game_id: 'snake_ladders',
    state: engine.createInitialState({ room: { id: roomId, settings: {} }, members }),
    public_state: null,
    state_version: 1,
    current_turn_user_id: host.user_id,
    current_turn_member_id: host.id,
  };
  session.public_state = engine.getPublicState({ state: session.state, viewer: { userId: host.user_id } });
  actions = [];
  client = makeClient();
  mockPool.connect.mockResolvedValue(client);
  mockPool.query.mockReset();
});

const actionPayload = (overrides = {}) => ({
  roomId,
  clientActionId,
  expectedVersion: 1,
  action: { type: 'ROLL_DICE' },
  ...overrides,
});

describe('Snake & Ladders shared game service integration', () => {
  it('persists the first action once and treats a repeated client action ID as an idempotent retry', async () => {
    const first = await applyGameAction(host.user_id, actionPayload());
    expect(first.duplicate).toBe(false);
    expect(first.stateVersion).toBe(2);
    expect(actions).toHaveLength(1);

    const retry = await applyGameAction(host.user_id, actionPayload());
    expect(retry.duplicate).toBe(true);
    expect(retry.stateVersion).toBe(2);
    expect(retry.publicState).toEqual(first.publicState);
    expect(actions).toHaveLength(1);
  });

  it('returns the latest sanitized state when an action has a stale expected version', async () => {
    const first = await applyGameAction(host.user_id, actionPayload());
    await expect(applyGameAction(host.user_id, actionPayload({ clientActionId: 'action-0002', expectedVersion: 1 })))
      .rejects.toMatchObject({ code: 'STATE_VERSION_CONFLICT', latestVersion: 2, latestPublicState: first.publicState });
    expect(session.state_version).toBe(2);
    expect(actions).toHaveLength(1);
  });

  it('restores the latest committed public state through the reconnect loader', async () => {
    await applyGameAction(host.user_id, actionPayload());
    mockPool.query.mockResolvedValue({ rows: [{
      game_id: session.game_id,
      state: session.state,
      public_state: session.public_state,
      state_version: session.state_version,
      updated_at: '2026-12-28T00:00:00.000Z',
      completed_at: null,
      room_status: room.status,
      member_id: host.id,
      user_id: host.user_id,
      display_name: host.display_name,
      seat_number: host.seat_number,
      is_bot: false,
    }] });
    const restored = await loadSavedMatch(host.user_id, roomId);
    expect(restored.state_version).toBe(2);
    expect(restored.public_state).toEqual(session.public_state);
    expect(restored.public_state.players[0].position).toBe(session.state.players[0].position);
  });

  it('rejects an out-of-turn human action at the service boundary', async () => {
    await expect(applyGameAction(guest.user_id, actionPayload({ clientActionId: 'action-guest' })))
      .rejects.toMatchObject({ code: 'NOT_YOUR_TURN', status: 422 });
    expect(actions).toHaveLength(0);
  });
});
