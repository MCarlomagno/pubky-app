import { act, renderHook, waitFor } from '@testing-library/react';
import Dexie from 'dexie';
import { beforeEach, expect, it, vi } from 'vitest';
import { TagCacheController } from '@/controllers/tag/tag-cache';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useStreamPagination } from '@/hooks/useStreamPagination/useStreamPagination';
import { type ArenaIdea, getArenaCandidateStreamId } from '@/libs/arena/arena';
import type { TagCollectionModelSchema } from '@/models/shared/tag/tag.schema';
import { CONTENT, REACH, type ReachType } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { useArenaUndiscoveredTags } from './useArenaUndiscoveredTags';

vi.mock('@/controllers/tag/tag-cache', () => ({
  TagCacheController: { get: vi.fn(), getOrFetch: vi.fn(), getOrFetchNext: vi.fn() },
}));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({ useArenaIdeas: vi.fn() }));
vi.mock('@/hooks/useStreamPagination/useStreamPagination', () => ({ useStreamPagination: vi.fn() }));
vi.mock('@/stores/auth/auth.store', () => ({
  useAuthStore: (select: (state: { currentUserPubky: null }) => unknown) => select({ currentUserPubky: null }),
}));
const muted = vi.hoisted(() => new Set<string>());
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({
  useMutedUsers: () => ({ isMuted: (id: string) => muted.has(id) }),
}));

const db = new Dexie('arena-undiscovered-tags-test');
db.version(1).stores({ tags: 'id' });
const tags = db.table<TagCollectionModelSchema<string>, string>('tags');
const now = Date.UTC(2026, 10, 13);
const options = { timeframe: TIMEFRAME.THIS_MONTH, now, reach: REACH.ALL };
const loadMore = vi.fn();
const refresh = vi.fn();
const post = (id: string, overrides: Partial<ArenaIdea> = {}): ArenaIdea => ({
  id,
  author: id,
  kind: 'short',
  preview: '',
  indexedAt: now,
  tags: 1,
  replies: 0,
  reposts: 0,
  replyTo: null,
  ...overrides,
});
async function cacheTags(id: string, labels: string[]) {
  await tags.put({
    id,
    tags: labels.map((label) => ({ label, taggers: ['tagger'], taggers_count: 1, relationship: false })),
  });
}
function setPage(
  ideas: ArenaIdea[],
  {
    hasMore = false,
    reading = false,
    error = null,
  }: { hasMore?: boolean; reading?: boolean; error?: string | null } = {},
) {
  vi.mocked(useArenaIdeas).mockReturnValue({ ideas, loading: reading, error: null });
  vi.mocked(useStreamPagination).mockReturnValue({
    postIds: ideas.map(({ id }) => id),
    loading: false,
    loadingMore: false,
    hasMore,
    error,
    loadMore,
    refresh,
    prependPosts: vi.fn(),
    prependOptimisticPosts: vi.fn(),
    removePosts: vi.fn(),
    removePostsOptimistically: vi.fn(),
  });
}
beforeEach(async () => {
  vi.clearAllMocks();
  muted.clear();
  await tags.clear();
  vi.mocked(TagCacheController.get).mockImplementation(async ({ id }) => (await tags.get(id)) ?? null);
  vi.mocked(TagCacheController.getOrFetch).mockImplementation(async ({ id }) => {
    if (!(await tags.get(id))) await cacheTags(id, [id]);
  });
  vi.mocked(TagCacheController.getOrFetchNext).mockImplementation(async ({ id }) => {
    const existing = await tags.get(id);
    await cacheTags(id, [...(existing?.tags.map(({ label }) => label) ?? []), 'later-label']);
  });
  setPage([]);
});

it('reuses complete previews, expands only missing labels and scores distinct posts', async () => {
  await cacheTags('cached', ['rare']);
  await cacheTags('partial', ['rare']);
  setPage([post('cached', { replies: 2 }), post('partial', { tags: 2 }), post('zero', { tags: 0 })]);
  const errors: string[] = [];
  const { result } = renderHook(() => {
    const value = useArenaUndiscoveredTags(options);
    if (value.error) errors.push(value.error);
    return value;
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.topics).toMatchObject([
    { label: 'rare', tagged_count: 2, score: 11 },
    { label: 'later-label', tagged_count: 1, score: 2 },
  ]);
  expect(TagCacheController.getOrFetch).toHaveBeenCalledExactlyOnceWith({
    kind: 'post',
    id: 'partial',
    viewerId: undefined,
  });
  expect(TagCacheController.getOrFetchNext).toHaveBeenCalledOnce();
  expect(errors).toEqual([]);
});

it.each([TIMEFRAME.THIS_MONTH, TIMEFRAME.ALL_TIME])(
  'scans all of %s before ruling out a third use on a later page',
  async (timeframe) => {
    await Promise.all(['one', 'two', 'three'].map((id) => cacheTags(id, ['common'])));
    await cacheTags('other', ['rare']);
    setPage([post('one'), post('two')], { hasMore: true });
    const { result, rerender } = renderHook(() => useArenaUndiscoveredTags({ ...options, timeframe }));
    expect(result.current.loading).toBe(true);
    expect(result.current.topics).toEqual([]);
    expect(loadMore).toHaveBeenCalledOnce();
    expect(TagCacheController.getOrFetch).not.toHaveBeenCalled();
    setPage([post('one'), post('two'), post('three'), post('other')]);
    rerender();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.topics.map(({ label }) => label)).toEqual(['rare']);
  },
);

it('waits for projection, stops at the date boundary and respects audience and muted authors', async () => {
  muted.add('muted');
  setPage([], { hasMore: true, reading: true });
  const { result, rerender } = renderHook(() => useArenaUndiscoveredTags({ ...options, reach: REACH.FOLLOWING }));
  expect(result.current.loading).toBe(true);
  expect(loadMore).not.toHaveBeenCalled();
  setPage([post('inside'), post('muted'), post('old', { indexedAt: now - 40 * 86400000 })], { hasMore: true });
  rerender();
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.topics.map(({ label }) => label)).toEqual(['inside']);
  expect(loadMore).not.toHaveBeenCalled();
  expect(useStreamPagination).toHaveBeenLastCalledWith(
    expect.objectContaining({
      streamId: getArenaCandidateStreamId(null, 'newest', TIMEFRAME.THIS_MONTH, CONTENT.ALL, REACH.FOLLOWING),
    }),
  );
  expect(TagCacheController.getOrFetch).toHaveBeenCalledOnce();
});

it('does not publish partial rankings when a tag page stalls and allows retry', async () => {
  await cacheTags('partial', ['one']);
  setPage([post('partial', { tags: 2 })]);
  vi.mocked(TagCacheController.getOrFetchNext).mockResolvedValueOnce(undefined);
  const { result } = renderHook(() => useArenaUndiscoveredTags(options));
  await waitFor(() => expect(result.current.error).toBe('Could not load tags.'));
  expect(result.current.topics).toEqual([]);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBeNull();
  expect(result.current.topics).toHaveLength(2);
});

it('limits expansion to four requests and stops scheduling when the filter unmounts', async () => {
  setPage(Array.from({ length: 12 }, (_, i) => post(`post${i}`, { tags: 2 })));
  const pending = Promise.withResolvers<void>();
  vi.mocked(TagCacheController.getOrFetch).mockImplementation(async ({ id }) => {
    await pending.promise;
    await cacheTags(id, ['first']);
  });
  const { unmount } = renderHook(() => useArenaUndiscoveredTags(options));
  await waitFor(() => expect(TagCacheController.getOrFetch).toHaveBeenCalledTimes(4));
  unmount();
  await act(async () => pending.resolve());
  await waitFor(async () => expect(await tags.count()).toBe(4));
  expect(TagCacheController.getOrFetch).toHaveBeenCalledTimes(4);
  expect(TagCacheController.getOrFetchNext).not.toHaveBeenCalled();
});

it('clears old results when the selected audience changes', async () => {
  await cacheTags('old', ['old']);
  setPage([post('old')]);
  const { result, rerender } = renderHook(({ reach }) => useArenaUndiscoveredTags({ ...options, reach }), {
    initialProps: { reach: REACH.ALL as ReachType },
  });
  await waitFor(() => expect(result.current.topics).toHaveLength(1));
  const pending = Promise.withResolvers<void>();
  vi.mocked(TagCacheController.getOrFetch).mockImplementation(async () => {
    await pending.promise;
    await cacheTags('new', ['new']);
  });
  setPage([post('new')]);
  rerender({ reach: REACH.FOLLOWING });
  expect(result.current.topics).toEqual([]);
  expect(result.current.loading).toBe(true);
  await act(async () => pending.resolve());
  await waitFor(() => expect(result.current.topics.map(({ label }) => label)).toEqual(['new']));
});

it('does not fetch tags after a stream error', () => {
  setPage([post('one')], { hasMore: true, error: 'Could not load posts.' });
  const { result } = renderHook(() => useArenaUndiscoveredTags(options));
  expect(result.current.error).toBe('Could not load posts.');
  expect(result.current.loading).toBe(false);
  expect(loadMore).not.toHaveBeenCalled();
  expect(TagCacheController.getOrFetch).not.toHaveBeenCalled();
});
