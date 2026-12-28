import { GAME_CATALOG } from '@boardconnect/shared';

// Game modules register their authoritative rules engine here. The platform
// remains playable as a room service while individual games are still pending.
const engines = new Map(GAME_CATALOG.map((game) => [game.id, {
  id: game.id,
  available: false,
  createInitialState: null,
  validateAndApplyAction: null,
  getPublicState: null,
  getBotAction: null,
}]));

export function registerGameEngine(gameId, engine) {
  if (!engines.has(gameId)) throw new Error(`Unknown game id: ${gameId}`);
  const requiredMethods = ['createInitialState', 'validateAndApplyAction', 'getPublicState', 'getBotAction'];
  const missing = requiredMethods.filter((method) => typeof engine?.[method] !== 'function');
  if (missing.length) {
    throw new Error(`Game engine ${gameId} is missing required methods: ${missing.join(', ')}.`);
  }
  engines.set(gameId, { ...engine, id: gameId, available: true });
}

export function getGameEngine(gameId) {
  return engines.get(gameId) ?? null;
}

export function listGameEngineStatus() {
  return [...engines.values()].map(({ id, available }) => ({ id, available }));
}
