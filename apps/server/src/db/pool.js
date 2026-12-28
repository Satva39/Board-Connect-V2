import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;
const ssl = env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined;

// Short-lived application queries use Neon's transaction pooler where configured.
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  application_name: 'boardconnect-api',
});

// LISTEN/NOTIFY and session-level advisory locks require a stable PostgreSQL
// session, so these features use a small direct (non-PgBouncer) pool to the same
// Neon database. In development, DATABASE_URL may be direct if this is omitted.
export const directPool = new Pool({
  connectionString: env.SOCKET_ADAPTER_DATABASE_URL || env.DATABASE_URL,
  ssl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  application_name: 'boardconnect-direct-sessions',
});

for (const [name, activePool] of [['pooled', pool], ['direct', directPool]]) {
  activePool.on('error', (error) => {
    console.error(`Unexpected idle ${name} PostgreSQL client error:`, error.message);
  });
}
