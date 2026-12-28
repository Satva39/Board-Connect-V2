import argon2 from 'argon2';
import { pool } from '../db/pool.js';

export async function createUser({ username, email, password }) {
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  try {
    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, avatar_url, created_at`,
      [username.toLowerCase(), email.toLowerCase(), passwordHash],
    );
    await pool.query('INSERT INTO player_stats (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [result.rows[0].id]);
    return result.rows[0];
  } catch (error) {
    if (error.code === '23505') {
      const field = error.constraint?.includes('email') ? 'email' : 'username';
      const conflict = new Error(`That ${field} is already in use.`);
      conflict.status = 409;
      throw conflict;
    }
    throw error;
  }
}

export async function authenticateUser({ email, password }) {
  const result = await pool.query(
    'SELECT id, username, email, avatar_url, password_hash FROM users WHERE email = $1',
    [email.toLowerCase()],
  );
  const user = result.rows[0];
  const valid = user ? await argon2.verify(user.password_hash, password).catch(() => false) : false;
  if (!valid) return null;
  const { password_hash: _passwordHash, ...safeUser } = user;
  return safeUser;
}

export async function getPublicUser(userId) {
  const result = await pool.query(
    'SELECT id, username, email, avatar_url, created_at FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0] ?? null;
}
