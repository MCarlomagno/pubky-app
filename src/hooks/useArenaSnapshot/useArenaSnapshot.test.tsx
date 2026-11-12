import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArenaController } from '@/controllers/arena/arena';
import type { ArenaSnapshot, ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { useArenaSnapshot } from './useArenaSnapshot';

vi.mock('@/controllers/arena/arena', () => ({ ArenaController: { fetchSnapshot: vi.fn() } }));
beforeEach(() => vi.clearAllMocks());

describe('useArenaSnapshot', () => {
  it('keeps the last good snapshot when a retry fails', async () => {
    const snapshot = { generatedAt: 1, ideas: [] };
    vi.mocked(ArenaController.fetchSnapshot)
      .mockResolvedValueOnce(snapshot)
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useArenaSnapshot());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual(snapshot);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.data).toEqual(snapshot);
  });
  it('ignores an older request after retry starts', async () => {
    let complete: (snapshot: ArenaSnapshot) => void = () => {};
    vi.mocked(ArenaController.fetchSnapshot)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          complete = resolve;
        }),
      )
      .mockResolvedValueOnce({ generatedAt: 2, ideas: [] });
    const { result } = renderHook(() => useArenaSnapshot());
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.data?.generatedAt).toBe(2));
    await act(async () => complete({ generatedAt: 1, ideas: [] }));
    expect(result.current.data?.generatedAt).toBe(2);
  });
});

it('clears the previous period immediately and ignores its late response', async () => {
  let finishWeek: (snapshot: ArenaSnapshot) => void = () => {};
  vi.mocked(ArenaController.fetchSnapshot).mockImplementation((timeframe) =>
    timeframe === TIMEFRAME.THIS_WEEK
      ? new Promise((resolve) => {
          finishWeek = resolve;
        })
      : Promise.resolve({ generatedAt: 2, ideas: [] }),
  );
  const { result, rerender } = renderHook(({ timeframe }) => useArenaSnapshot(timeframe), {
    initialProps: { timeframe: TIMEFRAME.THIS_WEEK as ArenaSnapshotTimeframe },
  });
  rerender({ timeframe: TIMEFRAME.THIS_MONTH });
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data?.generatedAt).toBe(2));
  await act(async () => finishWeek({ generatedAt: 1, ideas: [] }));
  expect(result.current.data?.generatedAt).toBe(2);
  expect(ArenaController.fetchSnapshot).toHaveBeenLastCalledWith(TIMEFRAME.THIS_MONTH, undefined, null);
});

it('clears the previous tag and ignores its late response after switching tags or All', async () => {
  let finishBitcoin: (snapshot: ArenaSnapshot) => void = () => {};
  vi.mocked(ArenaController.fetchSnapshot).mockImplementation((_timeframe, _scope, topic) =>
    topic === 'bitcoin'
      ? new Promise((resolve) => {
          finishBitcoin = resolve;
        })
      : Promise.resolve({ generatedAt: topic ? 2 : 3, ideas: [] }),
  );
  const { result, rerender } = renderHook(({ topic }) => useArenaSnapshot(TIMEFRAME.THIS_MONTH, 'all', topic), {
    initialProps: { topic: 'bitcoin' as string | null },
  });
  rerender({ topic: 'pubky' });
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data?.generatedAt).toBe(2));
  await act(async () => finishBitcoin({ generatedAt: 1, ideas: [] }));
  expect(result.current.data?.generatedAt).toBe(2);
  rerender({ topic: null });
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data?.generatedAt).toBe(3));
});
