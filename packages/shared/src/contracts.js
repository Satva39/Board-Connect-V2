import { z } from 'zod';
import { BOT_DIFFICULTIES, GAME_CATALOG, ROOM_MODES } from './catalog.js';

const gameIds = GAME_CATALOG.map((game) => game.id);
export const gameIdSchema = z.enum(gameIds);
export const botDifficultySchema = z.enum(BOT_DIFFICULTIES);
export const roomModeSchema = z.enum(ROOM_MODES);
export const roomCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6}$/, 'Enter a valid 6-character room code.');
export const usernameSchema = z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/);
export const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
export const passwordSchema = z.string().min(10).max(128);
export const registerSchema = z.object({ username: usernameSchema, email: emailSchema, password: passwordSchema });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const createRoomSchema = z.object({
  gameId: gameIdSchema,
  name: z.string().trim().min(2).max(48),
  mode: roomModeSchema,
  maxPlayers: z.number().int().min(2).max(10),
  botCount: z.number().int().min(0).max(9).default(0),
  botDifficulty: botDifficultySchema.default('medium'),
  isPrivate: z.boolean().default(true),
  settings: z.record(z.string(), z.unknown()).default({}),
}).superRefine((value, ctx) => {
  const game = GAME_CATALOG.find((item) => item.id === value.gameId);
  if (value.maxPlayers > game.players.max || value.maxPlayers < game.players.min) {
    ctx.addIssue({ code: 'custom', path: ['maxPlayers'], message: `This game supports ${game.players.min}–${game.players.max} players.` });
  }
  if (value.botCount >= value.maxPlayers) ctx.addIssue({ code: 'custom', path: ['botCount'], message: 'A room must reserve at least one seat for its host.' });
  if (value.mode === 'real_players' && value.botCount !== 0) ctx.addIssue({ code: 'custom', path: ['botCount'], message: 'Real-player rooms cannot contain bots.' });
  if (value.mode === 'bots' && value.botCount === 0) ctx.addIssue({ code: 'custom', path: ['botCount'], message: 'Add at least one bot for bot-only mode.' });
});
export const joinRoomSchema = z.object({ code: roomCodeSchema });
export const roomActionSchema = z.object({ roomId: z.string().uuid() });
export const gameActionSchema = z.object({
  roomId: z.string().uuid(),
  clientActionId: z.string().uuid(),
  expectedVersion: z.number().int().nonnegative(),
  action: z.record(z.string(), z.unknown()),
});
