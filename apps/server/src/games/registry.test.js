import { describe, expect, it } from 'vitest';
import { GAME_CATALOG, BOT_DIFFICULTIES, ROOM_MODES } from '@boardconnect/shared';
import { listGameEngineStatus, registerGameEngine } from './registry.js';

describe('game registry foundation', () => {
  it('registers all eight planned games as not ready for play', () => {
    expect(GAME_CATALOG).toHaveLength(8);
    expect(listGameEngineStatus()).toHaveLength(8);
    expect(listGameEngineStatus().every((game) => game.available === false)).toBe(true);
  });
  it('rejects a game engine that omits required server methods', () => {
    expect(() => registerGameEngine('chess', { createInitialState() {} })).toThrow('missing required methods');
  });
  it('rejects unknown game identifiers', () => {
    expect(() => registerGameEngine('not_a_game', {})).toThrow('Unknown game id');
  });
  it('exposes all required bot difficulties and room modes', () => {
    expect(BOT_DIFFICULTIES).toEqual(['easy', 'medium', 'hard', 'impossible']);
    expect(ROOM_MODES).toEqual(['real_players', 'mixed', 'bots']);
  });
});
