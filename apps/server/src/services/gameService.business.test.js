import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPool } = vi.hoisted(() => ({ mockPool: { connect: vi.fn(), query: vi.fn() } }));
vi.mock('../db/pool.js', () => ({ pool: mockPool, directPool: mockPool }));

import { applyGameAction, loadSavedMatch } from './gameService.js';
import { getGameEngine } from '../games/registry.js';
import '../games/registerGames.js';

const roomId = 'room-business';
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
  const engine = getGameEngine('business');
  members = [{ ...host }, { ...guest }];
  room = { id: roomId, game_id: 'business', status: 'in_progress', settings: { roundLimit: 60 }, max_players: 8, host_user_id: host.user_id, state_version: 1 };
  session = {
    room_id: roomId,
    game_id: 'business',
    state: engine.createInitialState({ room: { id: roomId, settings: room.settings, maxPlayers: 8 }, members }),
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
  clientActionId: 'business-action-0001',
  expectedVersion: 1,
  action: { type: 'ROLL_DICE' },
  ...overrides,
});

function reconnectRow() {
  return {
    game_id: session.game_id,
    state: session.state,
    public_state: session.public_state,
    state_version: session.state_version,
    updated_at: '2026-12-30T00:00:00.000Z',
    completed_at: null,
    room_status: room.status,
    member_id: host.id,
    user_id: host.user_id,
    display_name: host.display_name,
    seat_number: host.seat_number,
    is_bot: false,
  };
}

describe('Business shared game service transaction integration', () => {
  it('keeps room_members.id as the initial and persisted turn owner', async () => {
    expect(session.state.currentTurnMemberId).toBe(host.id);
    expect(session.current_turn_member_id).toBe(host.id);
    expect(session.current_turn_user_id).toBe(host.user_id);
  });

  it('persists one accepted action once and treats a repeated action ID as an idempotent retry', async () => {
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

  it('rejects stale state versions without changing the saved match', async () => {
    const first = await applyGameAction(host.user_id, actionPayload());
    await expect(applyGameAction(host.user_id, actionPayload({ clientActionId: 'business-action-0002', expectedVersion: 1 })))
      .rejects.toMatchObject({ code: 'STATE_VERSION_CONFLICT', latestVersion: 2, latestPublicState: first.publicState });
    expect(session.state_version).toBe(2);
    expect(actions).toHaveLength(1);
  });

  it('rejects out-of-turn human actions at the transactional service boundary', async () => {
    await expect(applyGameAction(guest.user_id, actionPayload({ clientActionId: 'business-action-guest' })))
      .rejects.toMatchObject({ code: 'NOT_YOUR_TURN', status: 422 });
    expect(actions).toHaveLength(0);
  });

  it.each(['auction', 'trade', 'debt'])('restores the saved %s phase and remaining deadline after reconnect', async (phase) => {
    const now = '2026-12-30T00:00:00.000Z';
    const current = { ...session.state, phase, currentTurnMemberId: host.id, updatedAt: now };
    if (phase === 'auction') {
      current.turnContext = { memberId: host.id, bonusRoll: false };
      current.auction = {
        spaceId: 'ember-lane', resumeMemberId: host.id, highestBid: 20, highestBidderId: guest.id,
        bids: [{ memberId: guest.id, amount: 20, timestamp: now }], passedMemberIds: [],
        openedAt: now, expiresAt: '2026-12-30T00:00:20.000Z', maxExpiresAt: '2026-12-30T00:00:45.000Z',
        botQueue: [], botQueueIndex: 0, botActedMemberIds: [],
      };
    }
    if (phase === 'trade') {
      current.phase = 'roll';
      current.tradeOffers = [{
        id: 'trade-reconnect-1', fromMemberId: host.id, toMemberId: guest.id,
        offer: { cash: 100, properties: ['ember-lane'] }, request: { cash: 0, properties: [] },
        acceptedBy: [host.id], status: 'pending', createdAt: now,
        expiresAt: '2026-12-30T00:00:45.000Z', resumeTurnMemberId: host.id,
      }];
    }
    if (phase === 'debt') {
      current.pendingDebt = { debtorMemberId: host.id, creditorMemberId: guest.id, amount: 250, reason: 'Rent', createdAt: now, spaceId: 'ember-lane' };
      current.turnContext = { memberId: host.id, bonusRoll: false };
    }
    session.state = current;
    session.public_state = getGameEngine('business').getPublicState({ state: current });
    mockPool.query.mockResolvedValueOnce({ rows: [reconnectRow()] });

    const restored = await loadSavedMatch(host.user_id, roomId);
    expect(restored.public_state.phase).toBe(phase === 'trade' ? 'roll' : phase);
    expect(restored.state_version).toBe(1);
    if (phase === 'auction') expect(restored.public_state.auction.expiresAt).toBe(current.auction.expiresAt);
    if (phase === 'trade') expect(restored.public_state.tradeOffers[0].expiresAt).toBe('2026-12-30T00:00:45.000Z');
    if (phase === 'debt') expect(restored.public_state.pendingDebt.amount).toBe(250);
  });
});
