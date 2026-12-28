import { describe, expect, it } from 'vitest';
import { createRoomSchema, gameIdSchema, roomCodeSchema } from './contracts.js';

describe('shared BoardConnect contracts', () => {
  it('accepts each of the eight registered game identifiers', () => {
    for (const id of ['snake_ladders', 'business', 'housie', 'chess', 'uno', 'battleship', 'othello', 'ludo']) {
      expect(gameIdSchema.safeParse(id).success).toBe(true);
    }
  });

  it('normalizes room codes to uppercase and requires six characters', () => {
    expect(roomCodeSchema.parse('ab12cd')).toBe('AB12CD');
    expect(roomCodeSchema.safeParse('ABC-12').success).toBe(false);
  });

  it('rejects a player limit above the selected game maximum', () => {
    const result = createRoomSchema.safeParse({
      gameId: 'chess', name: 'Chess table', mode: 'real_players', maxPlayers: 4,
      botCount: 0, botDifficulty: 'medium', isPrivate: true, settings: {},
    });
    expect(result.success).toBe(false);
  });

  it('requires at least one bot in bot-practice mode', () => {
    const result = createRoomSchema.safeParse({
      gameId: 'ludo', name: 'Ludo room', mode: 'bots', maxPlayers: 6,
      botCount: 0, botDifficulty: 'medium', isPrivate: true, settings: {},
    });
    expect(result.success).toBe(false);
  });

  it('accepts a valid mixed room with humans and bots', () => {
    const result = createRoomSchema.safeParse({
      gameId: 'ludo', name: 'Friday game night', mode: 'mixed', maxPlayers: 6,
      botCount: 2, botDifficulty: 'hard', isPrivate: true, settings: {},
    });
    expect(result.success).toBe(true);
  });
});
