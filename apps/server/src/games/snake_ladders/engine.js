import { randomInt as secureRandomInt } from 'node:crypto';
import { BOARD_CONFIG, connectionAt } from './board.js';

function fail(errorCode, message) { return { ok: false, errorCode, message }; }
function memberId(member) { return member?.id ?? member?.member_id ?? null; }
function activeMembers(members = []) {
  return [...members].filter((member) => ['active', 'hidden', undefined, null].includes(member.status))
    .sort((a, b) => Number(a.seat_number) - Number(b.seat_number));
}
// [snake multiplier, ladder multiplier] from the human player's point of view; bots get the mirrored level.
const HUMAN_ODDS = { easy: [0.2, 1.6], medium: [0.45, 1.25], hard: [0.8, 1], impossible: [1.2, 0.8] };
const BOT_ODDS = { easy: [1.2, 0.8], medium: [0.8, 1], hard: [0.45, 1.25], impossible: [0.2, 1.6] };
const FRIENDLY_ODDS = [0.45, 1.2]; // no bots: identical for every player

export function dieWeights(state, player) {
  const level = state.players.find((entry) => entry.isBot)?.botDifficulty;
  const [snake, ladder] = level ? (player.isBot ? BOT_ODDS : HUMAN_ODDS)[level] ?? FRIENDLY_ODDS : FRIENDLY_ODDS;
  return [1, 2, 3, 4, 5, 6].map((face) => {
    const link = connectionAt(player.position + face, state.board);
    if (!link) return 100;
    if (link.kind === 'ladder') return Math.round(100 * ladder);
    // A snake that already bit this player becomes much less likely to do it again.
    const repeat = player.bitten?.includes(link.from) ? 0.15 : 1;
    return Math.max(1, Math.round(100 * snake * repeat));
  });
}

function weightedDie(weights) {
  let ticket = secureRandomInt(0, weights.reduce((sum, weight) => sum + weight, 0));
  return weights.findIndex((weight) => (ticket -= weight) < 0) + 1;
}

function clone(value) { return JSON.parse(JSON.stringify(value)); }

export function createSnakeLaddersEngine({ randomDie, now = () => new Date().toISOString() } = {}) {
  function createInitialState({ room, members }) {
    const seats = activeMembers(members);
    if (seats.length < 2 || seats.length > 8) throw new Error('Snake & Ladders requires 2–8 active seats.');
    const settings = room?.settings ?? {};
    const extraTurnOnSix = settings.extraTurnOnSix === true;
    const turnLimitPerSeat = 5;
    return {
      schemaVersion: 1,
      ruleset: 'boardconnect_snake_ladders_v1.0',
      board: clone(BOARD_CONFIG),
      rules: { extraTurnOnSix, turnLimitPerSeat },
      players: seats.map((member, index) => ({
        memberId: memberId(member), userId: member.user_id ?? null,
        displayName: member.display_name ?? `Player ${index + 1}`,
        seatNumber: Number(member.seat_number), isBot: member.is_bot === true,
        botDifficulty: member.bot_difficulty ?? null, position: 0, lastRoll: null,
      })),
      currentTurnMemberId: memberId(seats[0]),
      turnRollCount: 0,
      status: 'in_progress',
      winnerMemberId: null,
      finishOrder: [],
      actionHistory: [],
      actionCount: 0,
      createdAt: now(),
    };
  }

  function getPublicState({ state }) {
    return {
      schemaVersion: state.schemaVersion,
      ruleset: state.ruleset,
      board: clone(state.board),
      rules: clone(state.rules),
      players: state.players.map(({ memberId: id, userId, displayName, seatNumber, isBot, botDifficulty, position, lastRoll }) => ({
        memberId: id, userId, displayName, seatNumber, isBot, botDifficulty, position, lastRoll,
      })),
      currentTurnMemberId: state.currentTurnMemberId,
      turnRollCount: state.turnRollCount,
      status: state.status,
      winnerMemberId: state.winnerMemberId,
      finishOrder: [...(state.finishOrder ?? [])],
      actionHistory: state.actionHistory.slice(-40).map((entry) => ({ ...entry })),
      actionCount: Number(state.actionCount ?? state.actionHistory.length),
    };
  }

  function validateAndApplyAction({ state, action, actor, members }) {
    if (state?.status !== 'in_progress') return fail('MATCH_FINISHED', 'This match has already finished.');
    if (!state.rules || typeof state.rules.extraTurnOnSix !== 'boolean'
      || !Number.isInteger(state.rules.turnLimitPerSeat)
      || state.rules.turnLimitPerSeat < 1 || state.rules.turnLimitPerSeat > 20
      || !state.board || state.board.size !== 10 || state.board.finish !== 100
      || !Array.isArray(state.board.ladders) || !Array.isArray(state.board.snakes)
      || !Array.isArray(state.players) || state.players.length < 2 || state.players.length > 8
      || (state.currentTurnMemberId !== null && !state.players.some((player) => player.memberId === state.currentTurnMemberId))) {
      return fail('INVALID_SAVED_RULES', 'The saved match board or rules are invalid.');
    }
    if (!action || action.type !== 'ROLL_DICE' || Object.keys(action).some((key) => key !== 'type')) {
      return fail('UNSUPPORTED_ACTION', 'Only the ROLL_DICE action is supported.');
    }
    if (!actor?.memberId || actor.memberId !== state.currentTurnMemberId) {
      return fail('NOT_YOUR_TURN', 'It is not your turn to roll.');
    }
    const activeSeat = activeMembers(members).find((member) => memberId(member) === actor.memberId);
    if (!activeSeat || (activeSeat.is_bot === true && actor.isBot !== true) || (activeSeat.is_bot !== true && actor.isBot === true)) return fail('NOT_ACTIVE_MEMBER', 'This seat is not active in the room.');
    const playerIndex = state.players.findIndex((player) => player.memberId === actor.memberId);
    if (playerIndex < 0) return fail('UNKNOWN_PLAYER', 'This player is not part of the saved match.');
    if (!Number.isInteger(state.turnRollCount) || state.turnRollCount < 0
      || !Number.isInteger(state.actionCount ?? state.actionHistory.length) || (state.actionCount ?? state.actionHistory.length) < 0
      || state.players.some((player) => !Number.isInteger(player.position) || player.position < 0 || player.position > 100)) {
      return fail('INVALID_SAVED_STATE', 'The saved player positions or turn counters are invalid.');
    }
    const die = Number(randomDie ? randomDie() : weightedDie(dieWeights(state, state.players[playerIndex])));
    if (!Number.isInteger(die) || die < 1 || die > 6) throw new Error('The injected die source must return an integer from 1 to 6.');

    const nextState = clone(state);
    const player = nextState.players[playerIndex];
    const previousPosition = player.position;
    const attemptedPosition = previousPosition + die;
    let landedPosition = previousPosition;
    let finalPosition = previousPosition;
    let connection = null;
    let overshoot = false;

    if (attemptedPosition <= nextState.board.finish) {
      landedPosition = attemptedPosition;
      finalPosition = landedPosition;
      connection = connectionAt(landedPosition, nextState.board);
      if (connection) finalPosition = connection.to;
      player.position = finalPosition;
      if (connection?.kind === 'snake') player.bitten = [...new Set([...(player.bitten ?? []), connection.from])];
    } else {
      overshoot = true;
    }
    player.lastRoll = die;
    nextState.turnRollCount += 1;
    const won = player.position === nextState.board.finish;
    const bonusRoll = !won && nextState.rules.extraTurnOnSix && die === 6
      && nextState.turnRollCount < nextState.rules.turnLimitPerSeat;
    const timestamp = now();
    if (won) nextState.finishOrder = [...(nextState.finishOrder ?? []), player.memberId];
    const rank = won ? nextState.finishOrder.length : null;
    // The match ends when only one player is still on the way to 100.
    const unfinished = nextState.players.filter((entry) => entry.position < nextState.board.finish);
    const isComplete = unfinished.length <= 1;
    nextState.actionCount = Number(state.actionCount ?? 0) + 1;
    nextState.actionHistory.push({
      version: nextState.actionCount,
      memberId: player.memberId, displayName: player.displayName, type: 'ROLL_DICE',
      roll: die, from: previousPosition, attempted: attemptedPosition, landed: landedPosition,
      to: finalPosition, connection: connection?.kind ?? null, connectionFrom: connection?.from ?? null,
      connectionTo: connection?.to ?? null, overshoot, bonusRoll, won, rank, timestamp,
    });
    if (nextState.actionHistory.length > 40) nextState.actionHistory = nextState.actionHistory.slice(-40);

    let currentTurnMemberId = actor.memberId;
    if (isComplete) {
      nextState.status = 'completed';
      nextState.winnerMemberId = nextState.finishOrder[0];
      nextState.currentTurnMemberId = null;
      currentTurnMemberId = null;
    } else if (!bonusRoll) {
      const players = nextState.players;
      const order = [...players.slice(playerIndex + 1), ...players.slice(0, playerIndex + 1)];
      currentTurnMemberId = order.find((entry) => entry.position < nextState.board.finish).memberId;
      nextState.currentTurnMemberId = currentTurnMemberId;
      nextState.turnRollCount = 0;
    } else {
      nextState.currentTurnMemberId = actor.memberId;
    }

    return {
      ok: true, nextState, currentTurnMemberId,
      currentTurnUserId: nextState.players.find((entry) => entry.memberId === currentTurnMemberId)?.userId ?? null,
      isComplete,
    };
  }

  function getBotAction({ state, bot }) {
    if (state?.status !== 'in_progress' || state.currentTurnMemberId !== memberId(bot) || bot?.is_bot !== true) return null;
    // Dice odds by level are applied in dieWeights; bots make no decisions of their own.
    return { type: 'ROLL_DICE' };
  }

  function getBotDelayMs({ bot }) {
    // Personality is presentation-only: no decision, randomness or game-rule differences.
    return ({ easy: 1100, medium: 800, hard: 520, impossible: 300 })[bot?.bot_difficulty] ?? 800;
  }

  return { id: 'snake_ladders', available: true, createInitialState, getPublicState, validateAndApplyAction, getBotAction, getBotDelayMs };
}

const engine = createSnakeLaddersEngine();
export default engine;
