import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';

let pool: Pool | undefined;

/** Shared, server-only pool for Arena's durable awards and support-abuse counters. */
export function getArenaDatabasePool(): Pool | undefined {
  const connectionString = process.env.ARENA_AWARDS_DATABASE_URL ?? process.env.ARENA_AWARDS_URL;
  if (!connectionString) return undefined;
  if (!pool) {
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
      statement_timeout: 15000,
    });
    // Idle failures must not crash the function or disclose connection credentials.
    pool.on('error', () => {});
    attachDatabasePool(pool);
  }
  return pool;
}
