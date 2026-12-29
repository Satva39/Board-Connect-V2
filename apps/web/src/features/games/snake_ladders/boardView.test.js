import { describe, expect, it } from 'vitest';
import { BOARD_LINKS, gridToSquare, squareToGrid } from './boardView.js';

describe('Snake & Ladders browser board mapping', () => {
  it('maps every square to a unique board grid cell and back', () => {
    const positions = Array.from({ length: 100 }, (_, index) => squareToGrid(index + 1));
    expect(new Set(positions.map(({ row, col }) => `${row}:${col}`)).size).toBe(100);
    positions.forEach(({ row, col }, index) => expect(gridToSquare(row, col)).toBe(index + 1));
  });
  it('contains exactly the requested connections', () => {
    expect(BOARD_LINKS.ladders.map(({ from, to }) => [from, to])).toEqual([[3,22],[5,8],[11,26],[20,29],[27,56],[36,44],[51,67],[71,91],[80,100]]);
    expect(BOARD_LINKS.snakes.map(({ from, to }) => [from, to])).toEqual([[17,4],[47,25],[69,48],[43,34],[50,31],[54,34],[62,19],[64,60],[87,24],[93,73],[95,75],[98,79]]);
  });
});
