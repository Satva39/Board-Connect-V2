import SnakeLaddersGame from './snake_ladders/SnakeLaddersGame.jsx';

// Only completed game views are registered. Other catalogue entries continue to use the shared placeholder.
export const GAME_VIEWS = Object.freeze({
  snake_ladders: SnakeLaddersGame,
});

export function getGameView(gameId) {
  return GAME_VIEWS[gameId] ?? null;
}
