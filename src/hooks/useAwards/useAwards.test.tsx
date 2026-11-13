import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AwardReceipt, AwardSnapshot } from '@/libs/awards/awards';
import { toast } from '@/molecules/Toaster/toast';
import { useAwards } from './useAwards';

const mocks = vi.hoisted(() => ({
  auth: { currentUserPubky: 'a'.repeat(52), session: {}, restoreStatus: 'ready', isLoggingOut: false },
  fetch: vi.fn(),
  get: vi.fn(),
  pending: vi.fn(),
  commitCreate: vi.fn(),
  retry: vi.fn(),
  waitForAuth: vi.fn(),
}));
vi.mock('@/hooks/useRequireAuth/useRequireAuth', () => ({
  useRequireAuth: () => ({ waitForAuth: mocks.waitForAuth }),
}));
vi.mock('@/controllers/award/award', () => ({ AwardController: mocks }));
vi.mock('@/stores/auth/auth.store', () => ({
  useAuthStore: Object.assign((select: (state: typeof mocks.auth) => unknown) => select(mocks.auth), {
    getState: () => mocks.auth,
  }),
}));
vi.mock('@/molecules/Toaster/toast', () => ({ toast: vi.fn() }));
const snapshot = {
  awards: [],
  issued: [],
  choices: {},
  worn: [],
  checkedAt: null,
  progress: { contender: { posts: 0, replies: 0, tags: 0 }, 'conversation-starter': 0, explorer: 0 },
  revision: 0,
  remaining: 3,
  resetsAt: 0,
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.restoreStatus = 'ready';
  mocks.auth.isLoggingOut = false;
  mocks.waitForAuth.mockImplementation(async () => mocks.auth.restoreStatus === 'ready' && !mocks.auth.isLoggingOut);
  mocks.get.mockResolvedValue(undefined);
  mocks.retry.mockResolvedValue(snapshot);
  mocks.pending.mockResolvedValue(undefined);
  mocks.fetch.mockResolvedValue(snapshot);
  mocks.commitCreate.mockResolvedValue({ ...snapshot, checkedAt: Date.now() });
});
describe('automatic award checks', () => {
  it.each(['idle', 'restoring', 'temporary-error', 'reauth-required'])(
    'waits for a ready grant when restoration is %s',
    async (restoreStatus) => {
      mocks.auth.currentUserPubky = 'z'.repeat(52);
      mocks.auth.restoreStatus = restoreStatus;
      const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky, true, true));
      await waitFor(() => expect(result.current.state).toBeDefined());
      expect(mocks.commitCreate).not.toHaveBeenCalled();
      expect(await result.current.check()).toBe(false);
      expect(mocks.waitForAuth).toHaveBeenCalledTimes(1);
      expect(mocks.commitCreate).not.toHaveBeenCalled();
    },
  );
  it('waits for sign-in recovery before a manual award action', async () => {
    mocks.auth.currentUserPubky = 'y'.repeat(52);
    mocks.auth.restoreStatus = 'restoring';
    let finish!: (ready: boolean) => void;
    mocks.waitForAuth.mockReturnValue(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
    );
    const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await waitFor(() => expect(result.current.state).toBeDefined());
    let action!: Promise<boolean>;
    act(() => {
      action = result.current.check();
    });
    expect(mocks.commitCreate).not.toHaveBeenCalled();
    await act(async () => {
      mocks.auth.restoreStatus = 'ready';
      finish(true);
      expect(await action).toBe(true);
    });
    expect(mocks.commitCreate).toHaveBeenCalledTimes(1);
  });
  it('checks the signed-in owner once across simultaneous consumers', async () => {
    mocks.auth.currentUserPubky = 'a'.repeat(52);
    renderHook(() => {
      useAwards(mocks.auth.currentUserPubky, true, true);
      useAwards(mocks.auth.currentUserPubky, true, true);
    });
    await waitFor(() => expect(mocks.commitCreate).toHaveBeenCalledTimes(1));
    expect(mocks.commitCreate).toHaveBeenCalledWith(
      mocks.auth.currentUserPubky,
      expect.objectContaining({ action: 'check' }),
    );
  });
  it('waits a full hour before the next automatic or available manual check', async () => {
    mocks.auth.currentUserPubky = 'b'.repeat(52);
    const checkedAt = Date.now();
    let now = checkedAt + 59 * 60_000;
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    try {
      mocks.fetch.mockResolvedValue({ ...snapshot, checkedAt });
      const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky, true, true));
      await waitFor(() => expect(result.current.state).toBeDefined());
      expect(result.current.canCheck).toBe(false);
      expect(mocks.commitCreate).not.toHaveBeenCalled();
      now = checkedAt + 60 * 60_000;
      mocks.commitCreate.mockResolvedValue({ ...snapshot, checkedAt: now });
      await act(async () => {
        await result.current.refresh();
      });
      expect(mocks.commitCreate).toHaveBeenCalledTimes(1);
      expect(result.current.canCheck).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });
  it('does not check another user or overwrite a pending request', async () => {
    mocks.auth.currentUserPubky = 'c'.repeat(52);
    mocks.pending.mockResolvedValue({ action: 'choose' });
    const { result } = renderHook(() => {
      useAwards('d'.repeat(52), true, true);
      return useAwards(mocks.auth.currentUserPubky, true, true);
    });
    await waitFor(() => expect(result.current.state).toBeDefined());
    expect(mocks.commitCreate).not.toHaveBeenCalled();
  });
});

describe('automatic sync recovery', () => {
  it('retries a failed public read without requiring a session or submitting a command', async () => {
    const user = '8'.repeat(52);
    mocks.fetch.mockRejectedValueOnce(new Error('Unavailable'));
    const { result } = renderHook(() => useAwards(user));
    await waitFor(() => expect(result.current.error).toBe('Unavailable'));
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.state).toEqual(snapshot);
    expect(result.current.error).toBe('');
    expect(mocks.waitForAuth).not.toHaveBeenCalled();
    expect(mocks.commitCreate).not.toHaveBeenCalled();
  });
  it('shares a saved-request retry and hides the warning while it is running', async () => {
    mocks.auth.currentUserPubky = 'e'.repeat(52);
    mocks.pending.mockResolvedValue({ command: { action: 'choose' }, stage: 'mirror' });
    let complete!: (value: typeof snapshot) => void;
    mocks.retry.mockReturnValue(
      new Promise<typeof snapshot>((resolve) => {
        complete = resolve;
      }),
    );
    const { result } = renderHook(() => [
      useAwards(mocks.auth.currentUserPubky),
      useAwards(mocks.auth.currentUserPubky),
    ]);
    await waitFor(() => expect(mocks.retry).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.every((awards) => awards.busy && !awards.pending)).toBe(true));
    mocks.pending.mockResolvedValue(undefined);
    await act(async () => {
      complete(snapshot);
    });
    await waitFor(() => expect(result.current.every((awards) => !awards.busy && !awards.pending)).toBe(true));
  });
  it('keeps failed changes recoverable without retrying on every refresh', async () => {
    mocks.auth.currentUserPubky = 'f'.repeat(52);
    mocks.pending.mockResolvedValue({ command: { action: 'recognize' }, stage: 'command' });
    mocks.retry.mockRejectedValue({ message: 'offline' });
    const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await waitFor(() => expect(result.current.pending).toBe(true));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mocks.retry).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(true);
  });
});

it('warns once after three failed sync attempts while continuing periodic retries', async () => {
  mocks.auth.currentUserPubky = 'g'.repeat(52);
  mocks.pending.mockResolvedValue({ command: { action: 'check' }, stage: 'command' });
  mocks.retry.mockRejectedValue({ message: 'offline' });
  let now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await waitFor(() => expect(mocks.retry).toHaveBeenCalledTimes(1));
    expect(toast).not.toHaveBeenCalled();
    for (let attempt = 2; attempt <= 4; attempt++) {
      now += 61_000;
      await act(async () => {
        window.dispatchEvent(new Event('online'));
      });
      await waitFor(() => expect(mocks.retry).toHaveBeenCalledTimes(attempt));
      expect(toast).toHaveBeenCalledTimes(attempt < 3 ? 0 : 1);
    }
  } finally {
    clock.mockRestore();
  }
});

it('shares one polling schedule across staggered consumers and stops when unused', async () => {
  mocks.auth.currentUserPubky = 'h'.repeat(52);
  vi.useFakeTimers();
  try {
    const first = renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    const second = renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(first.result.current.state).toBeDefined();
    expect(second.result.current.state).toBeDefined();
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    first.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    second.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
      window.dispatchEvent(new Event('online'));
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});

it('keeps successful actions visible when an earlier GET completes later', async () => {
  mocks.auth.currentUserPubky = 'i'.repeat(52);
  const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky));
  await waitFor(() => expect(result.current.state).toBeDefined());
  let resolve!: (state: typeof snapshot) => void;
  mocks.fetch.mockReturnValueOnce(
    new Promise<typeof snapshot>((complete) => {
      resolve = complete;
    }),
  );
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  const updated = { ...snapshot, revision: 1, worn: ['badge'] };
  mocks.commitCreate.mockResolvedValueOnce(updated);
  await act(async () => {
    expect(await result.current.check()).toBe(true);
  });
  expect(result.current.state).toEqual(updated);
  await act(async () => {
    resolve(snapshot);
  });
  expect(result.current.state).toEqual(updated);
});

it('does not refresh unrelated authors after an award action', async () => {
  mocks.auth.currentUserPubky = 'j'.repeat(52);
  const other = 'k'.repeat(52);
  const { result } = renderHook(() => ({ own: useAwards(mocks.auth.currentUserPubky), other: useAwards(other) }));
  await waitFor(() => expect(result.current.own.state && result.current.other.state).toBeDefined());
  mocks.fetch.mockClear();
  await act(async () => {
    await result.current.own.check();
  });
  expect(mocks.fetch).not.toHaveBeenCalledWith(other);
});

it('invalidates the recognition recipient after its older request settles', async () => {
  mocks.auth.currentUserPubky = 'l'.repeat(52);
  const recipient = 'm'.repeat(52);
  const unrelated = 'n'.repeat(52);
  const { result } = renderHook(() => ({
    own: useAwards(mocks.auth.currentUserPubky),
    recipient: useAwards(recipient),
    unrelated: useAwards(unrelated),
  }));
  await waitFor(() =>
    expect(result.current.own.state && result.current.recipient.state && result.current.unrelated.state).toBeDefined(),
  );
  const receipt: AwardReceipt = {
    version: 1,
    id: 'recognition',
    badge: 'good-sport',
    source: 'user',
    method: 'user',
    issuer: mocks.auth.currentUserPubky,
    recipient,
    reason: 'Constructive discussion.',
    issuedAt: 1,
    definitionVersion: 1,
  };
  let finish!: (value: AwardSnapshot) => void;
  mocks.fetch.mockImplementation((user: string) =>
    user === recipient
      ? new Promise<AwardSnapshot>((resolve) => {
          finish = resolve;
        })
      : Promise.resolve(snapshot),
  );
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  mocks.commitCreate.mockResolvedValueOnce({ ...snapshot, issued: [receipt] });
  await act(async () => {
    await result.current.own.check();
  });
  mocks.fetch.mockClear();
  mocks.fetch.mockResolvedValue({ ...snapshot, awards: [receipt] });
  await act(async () => {
    finish(snapshot);
  });
  await waitFor(() => expect(result.current.recipient.state?.awards).toEqual([receipt]));
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect(mocks.fetch).toHaveBeenCalledWith(recipient);
});

it('rejects a GET started during a mutation when it finishes after the mutation', async () => {
  mocks.auth.currentUserPubky = 'o'.repeat(52);
  const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky));
  await waitFor(() => expect(result.current.state).toBeDefined());
  let finishAction!: (value: AwardSnapshot) => void;
  let finishRead!: (value: AwardSnapshot) => void;
  mocks.commitCreate.mockReturnValueOnce(
    new Promise<AwardSnapshot>((resolve) => {
      finishAction = resolve;
    }),
  );
  mocks.fetch.mockReturnValueOnce(
    new Promise<AwardSnapshot>((resolve) => {
      finishRead = resolve;
    }),
  );
  let action!: Promise<boolean>;
  await act(async () => {
    action = result.current.check();
  });
  act(() => {
    window.dispatchEvent(new Event('online'));
  });
  const updated = { ...snapshot, seen: ['seen-receipt'] };
  await act(async () => {
    finishAction(updated);
    await action;
  });
  await act(async () => {
    finishRead(snapshot);
  });
  expect(result.current.state).toEqual(updated);
});

it('retains retry cooldowns and failure warnings across consumer remounts', async () => {
  mocks.auth.currentUserPubky = 'p'.repeat(52);
  mocks.pending.mockResolvedValue({ command: { action: 'check' }, stage: 'command' });
  mocks.retry.mockRejectedValue({ message: 'offline' });
  let now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    let mounted = renderHook(() => useAwards(mocks.auth.currentUserPubky));
    await waitFor(() => expect(mounted.result.current.pending).toBe(true));
    expect(mocks.retry).toHaveBeenCalledTimes(1);
    for (let attempt = 2; attempt <= 3; attempt++) {
      mounted.unmount();
      mounted = renderHook(() => useAwards(mocks.auth.currentUserPubky));
      await waitFor(() => expect(mounted.result.current.pending).toBe(true));
      expect(mocks.retry).toHaveBeenCalledTimes(attempt - 1);
      now += 61_000;
      await act(async () => {
        window.dispatchEvent(new Event('online'));
      });
      await waitFor(() => expect(mocks.retry).toHaveBeenCalledTimes(attempt));
    }
    expect(toast).toHaveBeenCalledTimes(1);
    mounted.unmount();
  } finally {
    clock.mockRestore();
  }
});

it('invalidates the recipient even if a poll observes the receipt before the action finishes', async () => {
  mocks.auth.currentUserPubky = 'q'.repeat(52);
  const recipient = 'r'.repeat(52);
  const { result } = renderHook(() => ({
    own: useAwards(mocks.auth.currentUserPubky),
    recipient: useAwards(recipient),
  }));
  await waitFor(() => expect(result.current.own.state && result.current.recipient.state).toBeDefined());
  const receipt: AwardReceipt = {
    version: 1,
    id: 'issued-mid-action',
    badge: 'good-sport',
    source: 'user',
    method: 'user',
    issuer: mocks.auth.currentUserPubky,
    recipient,
    reason: 'Constructive discussion.',
    issuedAt: 1,
    definitionVersion: 1,
  };
  const updated = { ...snapshot, issued: [receipt] };
  let finish!: (value: AwardSnapshot) => void;
  mocks.commitCreate.mockReturnValueOnce(
    new Promise<AwardSnapshot>((resolve) => {
      finish = resolve;
    }),
  );
  let action!: Promise<boolean>;
  await act(async () => {
    action = result.current.own.check();
  });
  mocks.fetch.mockImplementation((user: string) => Promise.resolve(user === recipient ? snapshot : updated));
  await act(async () => {
    window.dispatchEvent(new Event('online'));
  });
  mocks.fetch.mockClear();
  mocks.fetch.mockResolvedValue({ ...snapshot, awards: [receipt] });
  await act(async () => {
    finish(updated);
    await action;
  });
  await waitFor(() => expect(result.current.recipient.state?.awards).toEqual([receipt]));
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  expect(mocks.fetch).toHaveBeenCalledWith(recipient);
});

it('backfills progress once for an owner checked before progress was supported', async () => {
  mocks.auth.currentUserPubky = 'm'.repeat(52);
  mocks.fetch.mockResolvedValue({ ...snapshot, checkedAt: Date.now(), progress: undefined });
  const { result } = renderHook(() => useAwards(mocks.auth.currentUserPubky, true, true));
  await waitFor(() => expect(mocks.commitCreate).toHaveBeenCalledOnce());
  await waitFor(() => expect(result.current.state?.progress).toEqual(snapshot.progress));
  expect(result.current.canCheck).toBe(false);
});
