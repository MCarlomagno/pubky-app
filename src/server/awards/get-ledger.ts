import { resolve } from 'node:path';
import { ServerErrorCode } from '@/libs/error/error.codes';
import { Err } from '@/libs/error/error.factories';
import { ErrorService } from '@/libs/error/error.types';
import { getArenaDatabasePool } from '@/server/database';
import { PostgresAwardLedger } from './postgres';
import type { AwardStore } from './store';

let ledger: Promise<AwardStore> | undefined;
export function getAwardLedger(): Promise<AwardStore> {
  ledger ??= open().catch((error) => {
    ledger = undefined;
    throw error;
  });
  return ledger;
}
async function open(): Promise<AwardStore> {
  const pool = getArenaDatabasePool();
  if (pool) {
    return PostgresAwardLedger.open(pool);
  }
  if (process.env.VERCEL || (process.env.NODE_ENV === 'production' && !process.env.ARENA_AWARDS_DB)) {
    throw Err.server(ServerErrorCode.SERVICE_UNAVAILABLE, 'Awards need durable storage configured.', {
      service: ErrorService.Local,
      operation: 'awards',
      context: { statusCode: 503 },
    });
  }
  const { AwardLedger } = await import('./ledger');
  return new AwardLedger(process.env.ARENA_AWARDS_DB ?? resolve('.arena/awards.sqlite'));
}
