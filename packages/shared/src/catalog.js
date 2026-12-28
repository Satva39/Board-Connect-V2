export const GAME_CATALOG = Object.freeze([
  { id: 'snake_ladders', name: 'Snake & Ladders', shortName: 'Snake & Ladders', players: { min: 2, max: 8 }, category: 'Classic', summary: 'Race to the final square while climbing ladders and avoiding snakes.', availability: 'coming_soon', accent: 'mint', icon: '🪜' },
  { id: 'business', name: 'Business', shortName: 'Business', players: { min: 2, max: 8 }, category: 'Strategy', summary: 'Buy properties, negotiate trades and build a winning portfolio.', availability: 'coming_soon', accent: 'gold', icon: '🏦' },
  { id: 'housie', name: 'Housie', shortName: 'Housie', players: { min: 2, max: 10 }, category: 'Party', summary: 'Mark your ticket as numbers are called and claim winning patterns.', availability: 'coming_soon', accent: 'coral', icon: '🎟️' },
  { id: 'chess', name: 'Chess', shortName: 'Chess', players: { min: 2, max: 2 }, category: 'Strategy', summary: 'Outthink your opponent with the timeless game of chess.', availability: 'coming_soon', accent: 'lavender', icon: '♟️' },
  { id: 'uno', name: 'UNO', shortName: 'UNO', players: { min: 2, max: 8 }, category: 'Cards', summary: 'Match colours and numbers, play action cards and be first to empty your hand.', availability: 'coming_soon', accent: 'rose', icon: '🃏' },
  { id: 'battleship', name: 'Battleship', shortName: 'Battleship', players: { min: 2, max: 4 }, category: 'Strategy', summary: 'Plan your fleet and make smart guesses across a hidden grid.', availability: 'coming_soon', accent: 'blue', icon: '🚢' },
  { id: 'othello', name: 'Othello', shortName: 'Othello', players: { min: 2, max: 2 }, category: 'Strategy', summary: 'Capture lines of discs and control the board.', availability: 'coming_soon', accent: 'teal', icon: '⚫' },
  { id: 'ludo', name: 'Ludo', shortName: 'Ludo', players: { min: 2, max: 6 }, category: 'Classic', summary: 'Bring your tokens home while racing and reacting to every roll.', availability: 'coming_soon', accent: 'violet', icon: '🎲' },
]);

export const BOT_DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard', 'impossible']);
export const ROOM_MODES = Object.freeze(['real_players', 'mixed', 'bots']);
export const ROOM_STATUSES = Object.freeze(['waiting', 'in_progress', 'completed', 'deleted']);
export const MEMBERSHIP_STATUSES = Object.freeze(['active', 'left', 'hidden', 'removed']);

export function getGameById(gameId) {
  return GAME_CATALOG.find((game) => game.id === gameId) ?? null;
}
