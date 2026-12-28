import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const configDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: [path.resolve(configDirectory, '../../.env'), path.resolve(configDirectory, '../../../../.env')] });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(Number(process.env.PORT) || 4000),
  DATABASE_URL: z.string().url(),
  SOCKET_ADAPTER_DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  ROOM_CLEANUP_ENABLED: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
}).superRefine((value, ctx) => {
  if (new URL(value.SOCKET_ADAPTER_DATABASE_URL).hostname.includes('-pooler')) {
    ctx.addIssue({ code: 'custom', path: ['SOCKET_ADAPTER_DATABASE_URL'], message: 'Use the direct Neon hostname (without -pooler) for LISTEN/NOTIFY and session advisory locks.' });
  }
  if (value.COOKIE_SAME_SITE === 'none' && !value.COOKIE_SECURE) {
    ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.' });
  }
});

const result = envSchema.safeParse(process.env);
if (!result.success) {
  const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n');
  throw new Error(`Invalid server environment:\n${details}`);
}

export const env = Object.freeze(result.data);
