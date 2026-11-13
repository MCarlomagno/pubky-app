import { act, renderHook, waitFor } from '@testing-library/react';
import Dexie from 'dexie';
import { beforeEach, expect, it, vi } from 'vitest';
import { StreamUserController } from '@/controllers/stream/users/users';
import { UserController } from '@/controllers/user/user';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useArenaProfileTag } from '@/hooks/useArenaProfileTag/useArenaProfileTag';
import { useStreamPagination } from '@/hooks/useStreamPagination/useStreamPagination';
import { type ArenaIdea, getArenaCandidateStreamId } from '@/libs/arena/arena';
import type { NexusUserCounts, NexusUserDetails } from '@/services/nexus/nexus.types';
import { CONTENT, REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { useArenaUndiscoveredPeople } from './useArenaUndiscoveredPeople';

vi.mock('@/controllers/user/user', () => ({ UserController: { getManyDetails: vi.fn(), getManyCounts: vi.fn() } }));
vi.mock('@/controllers/stream/users/users', () => ({ StreamUserController: { fetchUsers: vi.fn() } }));
vi.mock('@/controllers/file/file', () => ({ FileController: { getAvatarUrl: (id: string) => `/avatar/${id}` } }));
vi.mock('@/hooks/useArenaIdeas/useArenaIdeas', () => ({ useArenaIdeas: vi.fn() }));
vi.mock('@/hooks/useStreamPagination/useStreamPagination', () => ({ useStreamPagination: vi.fn() }));
vi.mock('@/hooks/useArenaProfileTag/useArenaProfileTag', () => ({ useArenaProfileTag: vi.fn() }));
const muted = vi.hoisted(() => new Set<string>());
vi.mock('@/hooks/useMutedUsers/useMutedUsers', () => ({
  useMutedUsers: () => ({ isMuted: (id: string) => muted.has(id) }),
}));

const db = new Dexie('arena-undiscovered-people-test');
db.version(1).stores({ details: 'id', counts: 'id' });
const details = db.table<NexusUserDetails, string>('details');
const counts = db.table<NexusUserCounts & { id: string }, string>('counts');
const now = Date.UTC(2026, 10, 13);
const options = { timeframe: TIMEFRAME.THIS_MONTH, now, reach: REACH.ALL, topic: null };
const loadMore = vi.fn();
const refresh = vi.fn();
const retryTags = vi.fn();
const originals = (author: string, score = 1): ArenaIdea[] =>
  Array.from({ length: 3 }, (_, index) => ({
    id: `${author}:${index}`,
    author,
    preview: '',
    kind: 'short',
    indexedAt: now - index,
    tags: index === 0 ? score : 0,
    replies: 0,
    reposts: 0,
    replyTo: null,
    isRepost: false,
  }));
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
async function cacheUser(id: string, followers = 9, deleted = false) {
  await details.put({ id, name: id, bio: '', image: null, status: null, links: null, indexed_at: now, deleted });
  await counts.put({
    id,
    followers,
    posts: 99,
    following: 0,
    friends: 0,
    replies: 0,
    collections: 0,
    tagged: 0,
    tags: 0,
    unique_tags: 0,
    bookmarks: 0,
  });
}
beforeEach(async () => {
  vi.clearAllMocks();
  muted.clear();
  await Promise.all([details.clear(), counts.clear()]);
  vi.mocked(UserController.getManyDetails).mockImplementation(async ({ userIds }) => {
    const rows = await details.bulkGet(userIds);
    return new Map(rows.filter((row) => row !== undefined).map((row) => [row.id, row]));
  });
  vi.mocked(UserController.getManyCounts).mockImplementation(async ({ userIds }) => {
    const rows = await counts.bulkGet(userIds);
    return new Map(rows.filter((row) => row !== undefined).map((row) => [row.id, row]));
  });
  vi.mocked(StreamUserController.fetchUsers).mockImplementation(async ({ userIds }) => {
    await Promise.all(userIds.map((id) => cacheUser(id)));
  });
  vi.mocked(useArenaProfileTag).mockReturnValue({ matchingIds: null, loading: false, error: null, retry: retryTags });
  setPage([]);
});

it('ranks combined original-post popularity, checks follower boundaries and hydrates only eligible missing authors', async () => {
  await Promise.all([
    cacheUser('cached', 9),
    cacheUser('ten', 10),
    cacheUser('negative', -1),
    cacheUser('deleted', 1, true),
  ]);
  setPage([
    ...originals('cached', 2),
    ...originals('new', 8),
    ...originals('ten', 100),
    ...originals('negative'),
    ...originals('deleted'),
    ...originals('quiet', 0),
    ...originals('short').slice(0, 2),
  ]);
  const errors: string[] = [];
  const { result } = renderHook(() => {
    const value = useArenaUndiscoveredPeople(options);
    if (value.error) errors.push(value.error);
    return value;
  });
  await waitFor(() => expect(result.current.users.map(({ id }) => id)).toEqual(['new', 'cached']));
  expect(errors).toEqual([]);
  expect(result.current.error).toBeNull();
  expect(result.current.users.map(({ id }) => id)).toEqual(['new', 'cached']);
  expect(result.current.users[0]).toMatchObject({ counts: { posts: 99 }, discovery: { posts: 3, score: 8 } });
  expect(StreamUserController.fetchUsers).toHaveBeenCalledExactlyOnceWith({ userIds: ['new'] });
  await act(async () => {
    await counts.update('new', { followers: 10 });
  });
  await waitFor(() => expect(result.current.users.map(({ id }) => id)).toEqual(['cached']));
});

it.each([TIMEFRAME.THIS_MONTH, TIMEFRAME.ALL_TIME])(
  'finishes scanning %s even with ten candidates and includes a later winner',
  async (timeframe) => {
    const first = Array.from({ length: 10 }, (_, i) => originals(`person${i}`, 2)).flat();
    setPage(first, { hasMore: true });
    const { result, rerender } = renderHook(() => useArenaUndiscoveredPeople({ ...options, timeframe }));
    expect(result.current.loading).toBe(true);
    expect(result.current.users).toEqual([]);
    expect(loadMore).toHaveBeenCalledOnce();
    expect(StreamUserController.fetchUsers).not.toHaveBeenCalled();
    setPage([...first, ...originals('winner', 40)]);
    rerender();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.users).toHaveLength(10);
    expect(result.current.users[0].id).toBe('winner');
  },
);

it('waits for post projection, stops at the period boundary and filters muted authors and old posts', async () => {
  muted.add('muted');
  const posts = [
    ...originals('inside'),
    ...originals('muted'),
    ...originals('old').map((post) => ({ ...post, indexedAt: now - 40 * 86400000 })),
  ];
  setPage([], { hasMore: true, reading: true });
  const { result, rerender } = renderHook(() => useArenaUndiscoveredPeople({ ...options, reach: REACH.NETWORK }));
  expect(result.current.loading).toBe(true);
  expect(loadMore).not.toHaveBeenCalled();
  setPage(posts, { hasMore: true });
  rerender();
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(loadMore).not.toHaveBeenCalled();
  expect(result.current.users.map(({ id }) => id)).toEqual(['inside']);
  expect(useStreamPagination).toHaveBeenLastCalledWith(
    expect.objectContaining({
      streamId: getArenaCandidateStreamId(null, 'newest', TIMEFRAME.THIS_MONTH, CONTENT.ALL, REACH.NETWORK),
    }),
  );
});

it('applies profile tags without changing the post stream and avoids scanning when no profiles match', async () => {
  setPage([...originals('match'), ...originals('other')]);
  vi.mocked(useArenaProfileTag).mockReturnValue({
    matchingIds: new Set(['match']),
    loading: false,
    error: null,
    retry: retryTags,
  });
  const { result, rerender } = renderHook(() => useArenaUndiscoveredPeople({ ...options, topic: 'design' }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.users.map(({ id }) => id)).toEqual(['match']);
  expect(useArenaProfileTag).toHaveBeenLastCalledWith('design');
  expect(useStreamPagination).toHaveBeenLastCalledWith(
    expect.objectContaining({
      streamId: getArenaCandidateStreamId(null, 'newest', TIMEFRAME.THIS_MONTH, CONTENT.ALL, REACH.ALL),
    }),
  );
  vi.mocked(useArenaProfileTag).mockReturnValue({
    matchingIds: new Set(),
    loading: false,
    error: null,
    retry: retryTags,
  });
  setPage(originals('other'), { hasMore: true });
  rerender();
  expect(result.current.users).toEqual([]);
  expect(result.current.loading).toBe(false);
  expect(loadMore).not.toHaveBeenCalled();
});

it('shows a retryable error instead of partial rankings when profiles are unavailable', async () => {
  await cacheUser('cached');
  setPage([...originals('cached'), ...originals('missing')]);
  vi.mocked(StreamUserController.fetchUsers).mockResolvedValueOnce(undefined);
  const { result } = renderHook(() => useArenaUndiscoveredPeople(options));
  await waitFor(() => expect(result.current.error).toBe('Could not load people.'));
  expect(result.current.users).toEqual([]);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBeNull();
  expect(result.current.users).toHaveLength(2);
  expect(refresh).toHaveBeenCalledOnce();
});

it('does not show a previous audience while loading a new one', async () => {
  await cacheUser('old');
  setPage(originals('old'));
  const { result, rerender } = renderHook(() => useArenaUndiscoveredPeople(options));
  await waitFor(() => expect(result.current.users).toHaveLength(1));
  const pending = Promise.withResolvers<void>();
  vi.mocked(StreamUserController.fetchUsers).mockReturnValue(pending.promise);
  setPage(originals('new'));
  rerender();
  expect(result.current.users).toEqual([]);
  expect(result.current.loading).toBe(true);
  await waitFor(() => expect(StreamUserController.fetchUsers).toHaveBeenCalledWith({ userIds: ['new'] }));
  await act(async () => {
    await cacheUser('new');
    pending.resolve();
  });
  await waitFor(() => expect(result.current.users.map(({ id }) => id)).toEqual(['new']));
});

it('exposes stream errors without fetching candidate profiles', () => {
  setPage(originals('candidate'), { hasMore: true, error: 'Could not load posts.' });
  const { result } = renderHook(() => useArenaUndiscoveredPeople(options));
  expect(result.current.error).toBe('Could not load posts.');
  expect(result.current.loading).toBe(false);
  expect(result.current.users).toEqual([]);
  expect(StreamUserController.fetchUsers).not.toHaveBeenCalled();
  expect(loadMore).not.toHaveBeenCalled();
});
