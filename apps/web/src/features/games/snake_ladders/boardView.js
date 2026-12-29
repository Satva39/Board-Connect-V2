export const BOARD_LINKS = Object.freeze({
  ladders: [{ from: 3, to: 22 }, { from: 5, to: 8 }, { from: 11, to: 26 }, { from: 20, to: 29 }, { from: 27, to: 56 }, { from: 36, to: 44 }, { from: 51, to: 67 }, { from: 71, to: 91 }, { from: 80, to: 100 }],
  snakes: [{ from: 17, to: 4 }, { from: 47, to: 25 }, { from: 69, to: 48 }, { from: 43, to: 34 }, { from: 50, to: 31 }, { from: 54, to: 34 }, { from: 62, to: 19 }, { from: 64, to: 60 }, { from: 87, to: 24 }, { from: 93, to: 73 }, { from: 95, to: 75 }, { from: 98, to: 79 }],
});

export function squareToGrid(square) {
  const rowFromBottom = Math.floor((square - 1) / 10);
  const offset = (square - 1) % 10;
  return { row: 9 - rowFromBottom, col: rowFromBottom % 2 === 0 ? offset : 9 - offset };
}

export function gridToSquare(row, col) {
  const rowFromBottom = 9 - row;
  const offset = rowFromBottom % 2 === 0 ? col : 9 - col;
  return rowFromBottom * 10 + offset + 1;
}
