import { type AwardCommand, type AwardSnapshot } from '@/libs/awards/awards';
import { ClientErrorCode, DatabaseErrorCode } from '@/libs/error/error.codes';
import { Err } from '@/libs/error/error.factories';
import { ErrorService } from '@/libs/error/error.types';
import { toAppError } from '@/libs/error/error.utils';
import { AwardModel } from '@/models/award/award';
import { AwardService } from '@/services/award/award';

export class AwardApplication {
  private static writes = new Map<string, Promise<AwardSnapshot>>();

  private static async withWriteLock(user: string, action: () => Promise<AwardSnapshot>) {
    if (typeof navigator !== 'undefined' && navigator.locks) {
      try {
        return await navigator.locks.request(`arena-awards:${user}`, action);
      } catch (error) {
        throw toAppError(error, ErrorService.Local, 'awardWriteLock');
      }
    }
    // Same-tab fallback; conditional queue updates and persistent read fences
    // still protect shared storage when Web Locks are unavailable.
    const request = (this.writes.get(user) ?? Promise.resolve()).catch(() => {}).then(action);
    this.writes.set(user, request);
    try {
      return await request;
    } finally {
      if (this.writes.get(user) === request) this.writes.delete(user);
    }
  }
  static get(user: string) {
    return AwardModel.get(user);
  }
  static pending(user: string) {
    return AwardModel.pending(user);
  }
  static async fetch(user: string) {
    const generation = await AwardModel.generation(user);
    const state = await AwardService.fetch(user);
    return AwardModel.save(user, state, generation);
  }
  static async commit(user: string, command: AwardCommand) {
    try {
      await AwardModel.claim({ user, command, stage: 'command' });
    } catch (error) {
      if ((error as { name?: string }).name === 'ConstraintError')
        throw Err.client(ClientErrorCode.CONFLICT, 'Another award update is still syncing. Please try again shortly.', {
          service: ErrorService.Local,
          operation: 'queueAward',
        });
      throw Err.database(DatabaseErrorCode.WRITE_FAILED, 'Could not save your award request locally.', {
        service: ErrorService.Local,
        operation: 'queueAward',
        cause: error,
      });
    }
    return this.retry(user);
  }
  static async retry(user: string) {
    return this.withWriteLock(user, () => this.retryPending(user));
  }
  private static async retryPending(user: string) {
    const pending = await AwardModel.pending(user);
    if (!pending) return this.fetch(user);
    let state = pending.snapshot;
    if (pending.stage === 'command') {
      try {
        state = await AwardService.publish(user, pending.command);
      } catch (error) {
        const rejection = error as { operation?: string; context?: { statusCode?: number } };
        // A ledger conflict rejects the transaction. Replaying the same stale
        // intent cannot succeed; release the queue so the user can try again.
        // Ambiguous network failures and failed receipt mirrors stay queued.
        if (rejection?.operation === 'awardRequest' && rejection.context?.statusCode === 409)
          await AwardModel.done(user, pending.command.id);
        throw error;
      }
      state = await AwardModel.save(user, state);
      if (!(await AwardModel.queue({ ...pending, stage: 'mirror', snapshot: state }))) return this.fetch(user);
    }
    if (state) {
      state = await this.fetch(user);
      await AwardService.mirror(user, state, pending.command);
      await AwardModel.done(user, pending.command.id);
      return state;
    }
    return this.fetch(user);
  }
  static async discard(user: string) {
    const pending = await AwardModel.pending(user);
    return this.withWriteLock(user, async () => {
      if (pending) await AwardModel.done(user, pending.command.id);
      return this.fetch(user);
    });
  }
}
