import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';

const PgStore = connectPgSimple(session);
export const sessionMiddleware = session({
  name: 'boardconnect.sid',
  store: new PgStore({ pool, tableName: 'user_sessions', createTableIfMissing: true, pruneSessionInterval: 60 * 15 }),
  secret: env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    maxAge: 1000 * 60 * 60 * 24 * 14,
  },
});
