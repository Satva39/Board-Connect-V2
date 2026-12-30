import SnakeLaddersGame from './snake_ladders/SnakeLaddersGame.jsx';
import BusinessGame from './business/BusinessGame.jsx';

// Only completed game views are registered. Other catalogue entries continue to use the shared placeholder.
export const GAME_VIEWS = Object.freeze({
  snake_ladders: SnakeLaddersGame,
  business: BusinessGame,
});

export function getGameView(gameId) {
  return GAME_VIEWS[gameId] ?? null;
}
