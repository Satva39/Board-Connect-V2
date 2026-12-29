import { describe, expect, it } from 'vitest';
import { BOARD_CONFIG, CONNECTIONS, squareToGrid } from './board.js';
import { createSnakeLaddersEngine } from './engine.js';

const makeMembers = (count = 2) => Array.from({ length: count }, (_, index) => ({
  id: `seat-${index + 1}`, user_id: `user-${index + 1}`, display_name: `Player ${index + 1}`,
  seat_number: index + 1, is_bot: false, status: 'active',
}));
const fixedNow = () => '2026-12-28T00:00:00.000Z';
const setup = (count = 2, settings = {}, die = 1) => {
  let roll = die;
  const engine = createSnakeLaddersEngine({ randomDie: () => roll, now: fixedNow });
  const members = makeMembers(count);
  const room = { id: 'room-1', settings };
  const state = engine.createInitialState({ room, members });
  const action = (memberIndex = 0, patch = {}) => engine.validateAndApplyAction({
    state: patch.state || state, action: patch.action || { type: 'ROLL_DICE' },
    actor: { memberId: members[memberIndex].id, userId: members[memberIndex].user_id, ...(patch.actor || {}) }, room, members,
  });
  return { engine, members, room, state, action, setDie: (value) => { roll = value; } };
};

describe('Snake & Ladders BoardConnect v1.0 engine', () => {
  it('maps all 100 squares onto unique serpentine cells', () => {
    const cells = Array.from({ length: 100 }, (_, index) => squareToGrid(index + 1));
    expect(new Set(cells.map(({ row, col }) => `${row}:${col}`)).size).toBe(100);
    expect(squareToGrid(1)).toEqual({ row: 9, col: 0 });
    expect(squareToGrid(10)).toEqual({ row: 9, col: 9 });
    expect(squareToGrid(11)).toEqual({ row: 8, col: 9 });
    expect(squareToGrid(20)).toEqual({ row: 8, col: 0 });
    expect(squareToGrid(100)).toEqual({ row: 0, col: 0 });
  });

  it('uses the documented fixed set of all ladders and snakes', () => {
    expect(BOARD_CONFIG.ladders).toEqual([
      { from: 3, to: 22 }, { from: 5, to: 8 }, { from: 11, to: 26 }, { from: 20, to: 29 },
      { from: 27, to: 56 }, { from: 36, to: 44 }, { from: 51, to: 67 }, { from: 71, to: 91 }, { from: 80, to: 100 },
    ]);
    expect(BOARD_CONFIG.snakes).toEqual([
      { from: 17, to: 4 }, { from: 47, to: 25 }, { from: 69, to: 48 }, { from: 43, to: 34 },
      { from: 50, to: 31 }, { from: 54, to: 34 }, { from: 62, to: 19 }, { from: 64, to: 60 },
      { from: 87, to: 24 }, { from: 93, to: 73 }, { from: 95, to: 75 }, { from: 98, to: 79 },
    ]);
    expect(CONNECTIONS).toHaveLength(21);
    expect(new Set(CONNECTIONS.map(({ from }) => from)).size).toBe(CONNECTIONS.length);
  });

  it('starts all players at zero and records the actual starting room_members id', () => {
    const { state } = setup(3);
    expect(state.players.map(({ position }) => position)).toEqual([0, 0, 0]);
    expect(state.currentTurnMemberId).toBe('seat-1');
    expect(state.board).toEqual(BOARD_CONFIG);
    expect(state.rules).toEqual({ extraTurnOnSix: false, turnLimitPerSeat: 5 });
  });

  it('accepts a server-generated roll of 1 and 6 from off-board position zero', () => {
    const first = setup(2, {}, 1);
    expect(first.action().nextState.players[0].position).toBe(1);
    const six = setup(2, {}, 6);
    expect(six.action().nextState.players[0].position).toBe(6);
  });

  it('does not accept a client-declared die face or destination', () => {
    const { action } = setup();
    expect(action(0, { action: { type: 'ROLL_DICE', roll: 6 } })).toMatchObject({ ok: false, errorCode: 'UNSUPPORTED_ACTION' });
    expect(action(0, { action: { type: 'MOVE', to: 100 } })).toMatchObject({ ok: false, errorCode: 'UNSUPPORTED_ACTION' });
  });

  it('rejects a non-active player and an unsupported action', () => {
    const { action } = setup();
    expect(action(1)).toMatchObject({ ok: false, errorCode: 'NOT_YOUR_TURN' });
    expect(action(0, { action: { type: 'END_TURN' } })).toMatchObject({ ok: false, errorCode: 'UNSUPPORTED_ACTION' });
  });

  it('finishes on exactly 100 and rejects overshoot without moving', () => {
    const { members, state } = setup(2, {}, 6);
    const nearFinish = { ...state, players: state.players.map((player, index) => index ? player : { ...player, position: 99 }) };
    const exact = createSnakeLaddersEngine({ randomDie: () => 1, now: fixedNow });
    const won = exact.validateAndApplyAction({ state: nearFinish, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(won.nextState.players[0].position).toBe(100);
    expect(won.nextState.status).toBe('completed');
    expect(won.nextState.currentTurnMemberId).toBeNull();
    expect(won.isComplete).toBe(true);

    const overshootEngine = createSnakeLaddersEngine({ randomDie: () => 2, now: fixedNow });
    const overshot = overshootEngine.validateAndApplyAction({ state: nearFinish, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(overshot.nextState.players[0].position).toBe(99);
    expect(overshot.nextState.actionHistory.at(-1).overshoot).toBe(true);
    expect(overshot.nextState.currentTurnMemberId).toBe('seat-2');
  });

  it.each(BOARD_CONFIG.ladders)('resolves ladder $from to $to exactly once', (connection) => {
    const { members, state } = setup(2);
    const testState = { ...state, players: state.players.map((player, index) => index ? player : { ...player, position: connection.from - 1 }) };
    const roller = createSnakeLaddersEngine({ randomDie: () => 1, now: fixedNow });
    const result = roller.validateAndApplyAction({ state: testState, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result.nextState.players[0].position).toBe(connection.to);
    expect(result.nextState.actionHistory.at(-1).connection).toBe('ladder');
  });

  it.each(BOARD_CONFIG.snakes)('resolves snake $from to $to exactly once', (connection) => {
    const { members, state } = setup(2);
    const testState = { ...state, players: state.players.map((player, index) => index ? player : { ...player, position: connection.from - 1 }) };
    const roller = createSnakeLaddersEngine({ randomDie: () => 1, now: fixedNow });
    const result = roller.validateAndApplyAction({ state: testState, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result.nextState.players[0].position).toBe(connection.to);
    expect(result.nextState.actionHistory.at(-1).connection).toBe('snake');
  });

  it('does not chain a connection from a connection destination', () => {
    const { members, state } = setup(2);
    const oneStep = createSnakeLaddersEngine({ randomDie: () => 1, now: fixedNow });
    const testState = { ...state, players: state.players.map((player, index) => index ? player : { ...player, position: 61 }) };
    const result = oneStep.validateAndApplyAction({ state: testState, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result.nextState.players[0].position).toBe(19);
    expect(result.nextState.actionHistory.at(-1).connectionTo).toBe(19);
  });

  it('keeps turn order with no six bonus by default and rotates all 2–8 seats', () => {
    for (let count = 2; count <= 8; count += 1) {
      const { engine, members } = setup(count, {}, 1);
      let state = engine.createInitialState({ room: {}, members });
      for (let turn = 0; turn < count; turn += 1) {
        const currentMemberId = members[turn].id;
        const result = engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: currentMemberId }, members });
        expect(result.currentTurnMemberId).toBe(members[(turn + 1) % count].id);
        expect(result.nextState.players).toHaveLength(count);
        state = result.nextState;
      }
    }
  });

  it('awards an optional extra roll on six, but enforces a finite five-roll turn cap', () => {
    const members = makeMembers(2);
    const engine = createSnakeLaddersEngine({ randomDie: () => 6, now: fixedNow });
    const state = engine.createInitialState({ room: { settings: { extraTurnOnSix: true } }, members });
    const first = engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(first.currentTurnMemberId).toBe('seat-1');
    let capped = first;
    for (let count = 0; count < 4; count += 1) {
      capped = engine.validateAndApplyAction({ state: capped.nextState, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    }
    expect(capped.nextState.turnRollCount).toBe(0);
    expect(capped.currentTurnMemberId).toBe('seat-2');
    const defaultOff = setup(2, {}, 6);
    expect(defaultOff.action().currentTurnMemberId).toBe('seat-2');
  });

  it('keeps the replay version increasing after the rolling history window is full', () => {
    const { members, state } = setup(2, {}, 1);
    const history = Array.from({ length: 40 }, (_, index) => ({ version: index + 1, memberId: 'seat-2', type: 'ROLL_DICE', roll: 1, timestamp: fixedNow() }));
    const longState = { ...state, actionCount: 47, actionHistory: history };
    const result = createSnakeLaddersEngine({ randomDie: () => 1, now: fixedNow }).validateAndApplyAction({ state: longState, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result.nextState.actionCount).toBe(48);
    expect(result.nextState.actionHistory.at(-1).version).toBe(48);
    expect(result.nextState.actionHistory).toHaveLength(40);
  });

  it('rejects actions after a completed match', () => {
    const { members, state } = setup(2);
    const finished = { ...state, status: 'completed', winnerMemberId: 'seat-1', currentTurnMemberId: null };
    const result = createSnakeLaddersEngine().validateAndApplyAction({ state: finished, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result).toMatchObject({ ok: false, errorCode: 'MATCH_FINISHED' });
  });

  it('provides legal bot ROLL_DICE actions regardless of difficulty without odds bias', () => {
    const members = makeMembers(2);
    const engine = createSnakeLaddersEngine({ randomDie: () => 3 });
    for (const difficulty of ['easy', 'medium', 'hard', 'impossible']) {
      const bot = { ...members[1], is_bot: true, bot_difficulty: difficulty };
      const state = engine.createInitialState({ room: {}, members: [members[0], bot] });
      state.currentTurnMemberId = bot.id;
      expect(engine.getBotAction({ state, bot, room: {}, members })).toMatchObject({ type: 'ROLL_DICE' });
      expect(engine.getBotDelayMs({ bot })).toBe(({ easy: 1100, medium: 800, hard: 520, impossible: 300 })[difficulty]);
      const result = engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: bot.id, isBot: true }, members });
      expect(result.ok).toBe(true);
      expect(result.nextState.players[1].lastRoll).toBe(3);
    }
  });

  it('does not allow a human identity to submit an action for a bot seat', () => {
    const { members, state } = setup(2);
    members[1].is_bot = true;
    const botTurn = { ...state, currentTurnMemberId: members[1].id };
    const humanEngine = createSnakeLaddersEngine({ randomDie: () => 2, now: fixedNow });
    expect(humanEngine.validateAndApplyAction({ state: botTurn, action: { type: 'ROLL_DICE' }, actor: { memberId: members[1].id, isBot: false }, members }))
      .toMatchObject({ ok: false, errorCode: 'NOT_ACTIVE_MEMBER' });
  });

  it('rejects corrupted player positions and turn counters in persisted state', () => {
    const { members, state } = setup();
    const broken = { ...state, players: state.players.map((player, index) => index ? player : { ...player, position: 101 }) };
    expect(createSnakeLaddersEngine().validateAndApplyAction({ state: broken, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members }))
      .toMatchObject({ ok: false, errorCode: 'INVALID_SAVED_STATE' });
  });

  it('rejects corrupted optional rule limits in persisted state', () => {
    const { members, state } = setup();
    const broken = { ...state, rules: { extraTurnOnSix: true, turnLimitPerSeat: 0 } };
    expect(createSnakeLaddersEngine().validateAndApplyAction({ state: broken, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members }))
      .toMatchObject({ ok: false, errorCode: 'INVALID_SAVED_RULES' });
  });

  it('rejects an invalid injected dice value to keep randomness server-side and testable', () => {
    const { members, state } = setup();
    const engine = createSnakeLaddersEngine({ randomDie: () => 0 });
    expect(() => engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members })).toThrow('integer from 1 to 6');
  });
});

describe('Snake & Ladders engine action progression', () => {
  it('does not mutate the prior state and advances to the next active room seat', () => {
    const members = makeMembers(3);
    const engine = createSnakeLaddersEngine({ randomDie: () => 2, now: fixedNow });
    const state = engine.createInitialState({ room: {}, members });
    const result = engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
    expect(result.currentTurnMemberId).toBe('seat-2');
    expect(result.nextState.currentTurnMemberId).toBe('seat-2');
    expect(state.players[0].position).toBe(0);
    expect(result.nextState.players[0].position).toBe(2);
  });

  it('allows a bot seat to roll only on its own turn', () => {
    const members = makeMembers(2);
    members[1].is_bot = true;
    members[1].bot_difficulty = 'hard';
    const engine = createSnakeLaddersEngine({ randomDie: () => 4, now: fixedNow });
    const state = engine.createInitialState({ room: {}, members });
    const action = engine.getBotAction({ state, bot: members[1], room: {}, members });
    expect(action).toBeNull();
    const stateForHuman = { ...state, currentTurnMemberId: 'seat-2' };
    expect(engine.getBotAction({ state: stateForHuman, bot: { ...members[1], is_bot: false }, room: {}, members })).toBeNull();
    const stateForBot = { ...state, currentTurnMemberId: 'seat-2' };
    expect(engine.getBotAction({ state: stateForBot, bot: members[1], room: {}, members })).toEqual({ type: 'ROLL_DICE' });
  });

  it('uses seat order after an optional bonus turn expires', () => {
    const members = makeMembers(4);
    const engine = createSnakeLaddersEngine({ randomDie: () => 6, now: fixedNow });
    let state = engine.createInitialState({ room: { settings: { extraTurnOnSix: true } }, members });
    let result;
    for (let count = 0; count < 5; count += 1) {
      result = engine.validateAndApplyAction({ state, action: { type: 'ROLL_DICE' }, actor: { memberId: 'seat-1' }, members });
      state = result.nextState;
    }
    expect(result.nextState.currentTurnMemberId).toBe('seat-2');
  });
});
