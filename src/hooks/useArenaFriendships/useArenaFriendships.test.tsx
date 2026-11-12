import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GraphController } from '@/controllers/graph/graph';
import type { GraphFriendships } from '@/libs/graph/graph.types';
import { useArenaFriendships } from './useArenaFriendships';

afterEach(() => vi.restoreAllMocks());

describe('useArenaFriendships', () => {
  it('does not refetch when only rank order changes', async () => {
    const fetch = vi
      .spyOn(GraphController, 'fetchFriendships')
      .mockResolvedValue({ pairs: [['a', 'b']], incomplete: false });
    const { result, rerender } = renderHook(({ ids }) => useArenaFriendships(ids), {
      initialProps: { ids: ['a', 'b'] },
    });
    await waitFor(() => expect(result.current.pairs).toEqual([['a', 'b']]));
    rerender({ ids: ['b', 'a'] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('hides old connections and ignores late responses after a filter change', async () => {
    let resolveOld!: (result: GraphFriendships) => void;
    vi.spyOn(GraphController, 'fetchFriendships')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce({ pairs: [['c', 'd']], incomplete: false });
    const { result, rerender } = renderHook(({ ids }) => useArenaFriendships(ids), {
      initialProps: { ids: ['a', 'b'] },
    });
    rerender({ ids: ['c', 'd'] });
    expect(result.current.pairs).toEqual([]);
    await waitFor(() => expect(result.current.pairs).toEqual([['c', 'd']]));
    await act(async () => resolveOld({ pairs: [['a', 'b']], incomplete: false }));
    expect(result.current.pairs).toEqual([['c', 'd']]);
  });

  it('retries incomplete results without inventing missing connections', async () => {
    const fetch = vi
      .spyOn(GraphController, 'fetchFriendships')
      .mockResolvedValueOnce({ pairs: [], incomplete: true })
      .mockResolvedValueOnce({ pairs: [['a', 'b']], incomplete: false });
    const { result } = renderHook(() => useArenaFriendships(['a', 'b']));
    await waitFor(() => expect(result.current.error).toBe(true));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.pairs).toEqual([['a', 'b']]));
    expect(result.current.error).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
