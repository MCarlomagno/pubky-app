import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type AwardCommand, type AwardSnapshot } from '@/libs/awards/awards';
import { AwardModel } from '@/models/award/award';
import { AwardService } from '@/services/award/award';
import { createTestWebLocks } from '@/test-utils/web-locks';
import { AwardApplication } from './award';

vi.mock('@/services/award/award', () => ({ AwardService: { fetch: vi.fn(), publish: vi.fn(), mirror: vi.fn() } }));
let user: string;
const state: AwardSnapshot = {
  awards: [],
  issued: [],
  choices: {},
  worn: [],
  revision: 0,
  remaining: 1,
  resetsAt: 1,
  checkedAt: null,
};
const command = (): AwardCommand => ({ version: 1, action: 'check', id: crypto.randomUUID(), createdAt: Date.now() });
beforeEach(async () => {
  user = crypto.randomUUID();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: createTestWebLocks() });
  vi.resetAllMocks();
  vi.mocked(AwardService.fetch).mockResolvedValue(state);
});
describe('local-first award recovery', () => {
  it('releases a definitively rejected ledger command so another action can proceed', async () => {
    const rejection = { operation: 'awardRequest', context: { statusCode: 409 }, message: 'Collection changed' };
    vi.mocked(AwardService.publish).mockRejectedValueOnce(rejection).mockResolvedValue(state);
    await expect(AwardApplication.commit(user, command())).rejects.toMatchObject({ cause: rejection });
    expect(await AwardModel.pending(user)).toBeUndefined();
    await expect(AwardApplication.commit(user, command())).resolves.toEqual(state);
  });
  it('retains a homeserver conflict because ledger completion is not confirmed', async () => {
    vi.mocked(AwardService.publish).mockRejectedValue({
      operation: 'homeserverRequest',
      context: { statusCode: 409 },
    });
    const intent = command();
    await expect(AwardApplication.commit(user, intent)).rejects.toBeDefined();
    expect((await AwardModel.pending(user))?.command.id).toBe(intent.id);
  });
  it('persists the command before network IO and retains it across a failed publication', async () => {
    const intent = command();
    vi.mocked(AwardService.publish).mockImplementation(async () => {
      expect((await AwardModel.pending(user))?.command).toEqual(intent);
      return Promise.reject({ message: 'offline' });
    });
    await expect(AwardApplication.commit(user, intent)).rejects.toBeDefined();
    expect((await AwardModel.pending(user))?.command.id).toBe(intent.id);
    vi.mocked(AwardService.publish).mockResolvedValue(state);
    await AwardApplication.retry(user);
    expect(vi.mocked(AwardService.publish).mock.calls[1][1].id).toBe(intent.id);
    expect(await AwardModel.pending(user)).toBeUndefined();
  });
  it('does not reissue after mirror failure and mirrors the latest recipient choices on retry', async () => {
    vi.mocked(AwardService.publish).mockResolvedValue(state);
    vi.mocked(AwardService.mirror).mockRejectedValueOnce({ message: 'homeserver offline' });
    await expect(AwardApplication.commit(user, command())).rejects.toBeDefined();
    expect((await AwardModel.pending(user))?.stage).toBe('mirror');
    const latest = { ...state, revision: 2 };
    vi.mocked(AwardService.fetch).mockResolvedValue(latest);
    await AwardApplication.retry(user);
    expect(AwardService.publish).toHaveBeenCalledTimes(1);
    expect(AwardService.mirror).toHaveBeenLastCalledWith(user, latest, expect.objectContaining({ action: 'check' }));
  });
  it('a second local request cannot overwrite an unsynced command', async () => {
    const first = command();
    await AwardModel.claim({ user, command: first, stage: 'command' });
    await expect(AwardApplication.commit(user, command())).rejects.toBeDefined();
    expect((await AwardModel.pending(user))?.command).toEqual(first);
    expect(AwardService.publish).not.toHaveBeenCalled();
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

it.each([0, 1])('keeps a newer local save when an older GET resolves (revision %s)', async (revision) => {
  const response = deferred<AwardSnapshot>();
  const started = deferred<void>();
  vi.mocked(AwardService.fetch).mockImplementation(() => {
    started.resolve();
    return response.promise;
  });
  const read = AwardApplication.fetch(user);
  await started.promise;
  const latest = { ...state, revision, seen: ['newly-seen'] };
  await AwardModel.save(user, latest);
  response.resolve(state);
  expect(await read).toEqual(latest);
  expect(await AwardModel.get(user)).toEqual(latest);
});

it('cannot replace or delete a newer queued command with an older retry', async () => {
  const first = { user, command: command(), stage: 'command' as const };
  const second = { user, command: command(), stage: 'command' as const };
  await AwardModel.claim(first);
  await AwardModel.done(user, first.command.id);
  await AwardModel.claim(second);
  expect(await AwardModel.queue({ ...first, stage: 'mirror', snapshot: state })).toBe(false);
  expect(await AwardModel.done(user, first.command.id)).toBe(false);
  expect(await AwardModel.pending(user)).toEqual(second);
});

it('does not resurrect a completed command on a delayed queue update', async () => {
  const pending = { user, command: command(), stage: 'command' as const };
  await AwardModel.claim(pending);
  await AwardModel.done(user, pending.command.id);
  expect(await AwardModel.queue({ ...pending, stage: 'mirror', snapshot: state })).toBe(false);
  expect(await AwardModel.pending(user)).toBeUndefined();
});

it.each([true, false])('serializes retries with Web Locks available: %s', async (available) => {
  if (!available) Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  const started = deferred<void>();
  const mirror = deferred<void>();
  await AwardModel.claim({ user, command: command(), stage: 'mirror', snapshot: state });
  vi.mocked(AwardService.mirror).mockImplementation(() => {
    started.resolve();
    return mirror.promise;
  });
  const first = AwardApplication.retry(user);
  await started.promise;
  const second = AwardApplication.retry(user);
  await Promise.resolve();
  expect(AwardService.mirror).toHaveBeenCalledTimes(1);
  mirror.resolve();
  await Promise.all([first, second]);
  expect(AwardService.mirror).toHaveBeenCalledTimes(1);
  expect(await AwardModel.pending(user)).toBeUndefined();
});

it('a delayed mirror completion cannot erase a replacement command', async () => {
  const started = deferred<void>();
  const mirror = deferred<void>();
  const first = command();
  const second = command();
  await AwardModel.claim({ user, command: first, stage: 'mirror', snapshot: state });
  vi.mocked(AwardService.mirror).mockImplementation(() => {
    started.resolve();
    return mirror.promise;
  });
  const retry = AwardApplication.retry(user);
  await started.promise;
  // Simulate an older tab that does not yet participate in the Web Lock.
  await AwardModel.done(user, first.id);
  await AwardModel.claim({ user, command: second, stage: 'command' });
  mirror.resolve();
  await retry;
  expect((await AwardModel.pending(user))?.command.id).toBe(second.id);
});
