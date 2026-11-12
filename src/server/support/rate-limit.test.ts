// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import type { Pool } from 'pg';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { SUPPORT_RATE_GLOBAL, SUPPORT_RATE_PER_IP, SUPPORT_RATE_WINDOW_MS } from '@/config/support';
import { asOpaque } from '@/test-utils/type-assertions';
import { PostgresSupportRateLimiter } from './rate-limit';

let db: PGlite;
let limiter: PostgresSupportRateLimiter;
let secondInstance: PostgresSupportRateLimiter;
const now = 1800000000000;
beforeEach(async () => {
  db = new PGlite();
  const pool = asOpaque<Pool>({ query: (sql: string, args?: unknown[]) => db.query(sql, args) });
  limiter = await PostgresSupportRateLimiter.open(pool);
  secondInstance = await PostgresSupportRateLimiter.open(pool);
});
afterEach(async () => {
  await db.close();
});

it('shares an atomic client quota between instances and resets after the window', async () => {
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) => (i % 2 ? limiter : secondInstance).consume('same-client', now)),
  );
  expect(results.filter(Boolean)).toHaveLength(SUPPORT_RATE_PER_IP);
  expect(await limiter.consume('same-client', now)).toBe(false);
  expect(await secondInstance.consume('same-client', now + SUPPORT_RATE_WINDOW_MS)).toBe(true);
});

it('bounds all callers together, without letting rejected clients drain the global budget', async () => {
  for (let i = 0; i < 10; i++) await limiter.consume('repeat-client', now);
  for (let i = 0; i < SUPPORT_RATE_GLOBAL - SUPPORT_RATE_PER_IP; i++) {
    expect(await limiter.consume(`client-${i}`, now)).toBe(true);
  }
  expect(await secondInstance.consume('another-client', now)).toBe(false);
});

it('never lets an older in-flight request reset a newer window', async () => {
  const nextWindow = now + SUPPORT_RATE_WINDOW_MS;
  expect(await limiter.consume('same-client', nextWindow)).toBe(true);
  expect(await secondInstance.consume('same-client', now)).toBe(false);
  for (let i = 1; i < SUPPORT_RATE_PER_IP; i++) {
    expect(await limiter.consume('same-client', nextWindow)).toBe(true);
  }
  expect(await secondInstance.consume('same-client', nextWindow)).toBe(false);
});
