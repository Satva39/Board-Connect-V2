/** BoardConnect Snake & Ladders ruleset v1.0. Fixed for every match. */
export const BOARD_CONFIG = Object.freeze({
  version: '1.0.0',
  size: 10,
  finish: 100,
  ladders: Object.freeze([
    Object.freeze({ from: 3, to: 22 }), Object.freeze({ from: 5, to: 8 }),
    Object.freeze({ from: 11, to: 26 }), Object.freeze({ from: 20, to: 29 }),
    Object.freeze({ from: 27, to: 56 }), Object.freeze({ from: 36, to: 44 }),
    Object.freeze({ from: 51, to: 67 }), Object.freeze({ from: 71, to: 91 }),
    Object.freeze({ from: 80, to: 100 }),
  ]),
  snakes: Object.freeze([
    Object.freeze({ from: 17, to: 4 }), Object.freeze({ from: 47, to: 25 }),
    Object.freeze({ from: 69, to: 48 }), Object.freeze({ from: 43, to: 34 }),
    Object.freeze({ from: 50, to: 31 }), Object.freeze({ from: 54, to: 34 }),
    Object.freeze({ from: 62, to: 19 }), Object.freeze({ from: 64, to: 60 }),
    Object.freeze({ from: 87, to: 24 }), Object.freeze({ from: 93, to: 73 }),
    Object.freeze({ from: 95, to: 75 }), Object.freeze({ from: 98, to: 79 }),
  ]),
});

export const CONNECTIONS = Object.freeze([
  ...BOARD_CONFIG.ladders.map((item) => ({ ...item, kind: 'ladder' })),
  ...BOARD_CONFIG.snakes.map((item) => ({ ...item, kind: 'snake' })),
]);

// 1 is bottom-left, 10 bottom-right, 11 row-above right-to-left, etc.
export function squareToGrid(square) {
  if (!Number.isInteger(square) || square < 1 || square > 100) throw new RangeError('Square must be between 1 and 100.');
  const rowFromBottom = Math.floor((square - 1) / 10);
  const offset = (square - 1) % 10;
  return { row: 9 - rowFromBottom, col: rowFromBottom % 2 === 0 ? offset : 9 - offset };
}

export function connectionAt(square, board = BOARD_CONFIG) {
  const ladder = board.ladders.find((item) => item.from === square);
  if (ladder) return { ...ladder, kind: 'ladder' };
  const snake = board.snakes.find((item) => item.from === square);
  return snake ? { ...snake, kind: 'snake' } : null;
}
