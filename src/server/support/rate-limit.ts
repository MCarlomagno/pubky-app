import { createHash } from 'node:crypto';
import { ipAddress } from '@vercel/functions';
import type { Pool } from 'pg';
import { SUPPORT_RATE_GLOBAL, SUPPORT_RATE_PER_IP, SUPPORT_RATE_WINDOW_MS } from '@/config/support';
import { ServerErrorCode } from '@/libs/error/error.codes';
import { Err } from '@/libs/error/error.factories';
import { ErrorService } from '@/libs/error/error.types';
import { getArenaDatabasePool } from '@/server/database';

export class PostgresSupportRateLimiter {
  private constructor(private readonly pool: Pick<Pool, 'query'>) {}

  static async open(pool: Pick<Pool, 'query'>) {
    await pool.query(`CREATE TABLE IF NOT EXISTS arena_support_rate_limits (
      bucket TEXT PRIMARY KEY, window_start BIGINT NOT NULL, hits INTEGER NOT NULL
    )`);
    return new PostgresSupportRateLimiter(pool);
  }

  async consume(clientKey: string, now = Date.now()): Promise<boolean> {
    const windowStart = Math.floor(now / SUPPORT_RATE_WINDOW_MS) * SUPPORT_RATE_WINDOW_MS;
    await this.pool.query('DELETE FROM arena_support_rate_limits WHERE window_start < $1', [windowStart]);
    // Each upsert is atomic across processes. A rejected client cannot spend the global budget.
    for (const [bucket, limit] of [
      [`client:${clientKey}`, SUPPORT_RATE_PER_IP],
      ['global', SUPPORT_RATE_GLOBAL],
    ] as const) {
      const result = await this.pool.query(
        `INSERT INTO arena_support_rate_limits(bucket, window_start, hits) VALUES ($1, $2, 1)
         ON CONFLICT (bucket) DO UPDATE SET window_start = EXCLUDED.window_start,
           hits = CASE WHEN arena_support_rate_limits.window_start < EXCLUDED.window_start THEN 1
                       ELSE arena_support_rate_limits.hits + 1 END
         WHERE arena_support_rate_limits.window_start < EXCLUDED.window_start
            OR (arena_support_rate_limits.window_start = EXCLUDED.window_start
                AND arena_support_rate_limits.hits < $3)
         RETURNING hits`,
        [bucket, windowStart, limit],
      );
      if (!result.rows.length) return false;
    }
    return true;
  }
}

let limiter: Promise<PostgresSupportRateLimiter> | undefined;
const developmentBuckets = new Map<string, { windowStart: number; hits: number }>();

export async function allowSupportRequest(request: Request): Promise<boolean> {
  // Only Vercel's overwritten proxy header is trusted. Else share a conservative bucket;
  // arbitrary X-Forwarded-For values from direct clients must never grant a fresh quota.
  const address = process.env.VERCEL === '1' ? ipAddress(request) : undefined;
  const key = createHash('sha256')
    .update(address ?? 'unknown')
    .digest('hex');
  const pool = getArenaDatabasePool();
  if (pool) {
    limiter ??= PostgresSupportRateLimiter.open(pool).catch((error) => {
      limiter = undefined;
      throw error;
    });
    return (await limiter).consume(key);
  }
  // Public deployments fail closed without shared storage; only local development uses memory.
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw Err.server(ServerErrorCode.SERVICE_UNAVAILABLE, 'Support rate limits need durable storage configured.', {
      service: ErrorService.NextJsServer,
      operation: 'allowSupportRequest',
      context: { statusCode: 503 },
    });
  }
  const windowStart = Math.floor(Date.now() / SUPPORT_RATE_WINDOW_MS) * SUPPORT_RATE_WINDOW_MS;
  for (const [bucket, value] of developmentBuckets)
    if (value.windowStart !== windowStart) developmentBuckets.delete(bucket);
  const count = developmentBuckets.get(key)?.hits ?? 0;
  if (count >= SUPPORT_RATE_PER_IP) return false;
  developmentBuckets.set(key, { windowStart, hits: count + 1 });
  return true;
}
