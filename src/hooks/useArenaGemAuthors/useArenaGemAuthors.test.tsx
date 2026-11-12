import { act, renderHook, waitFor } from '@testing-library/react';
import Dexie from 'dexie';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StreamUserController } from '@/controllers/stream/users/users';
import { UserController } from '@/controllers/user/user';
import type { ArenaIdea } from '@/libs/arena/arena';
import { rankArenaIdeas } from '@/libs/arena/arena';
import type { NexusUserCounts } from '@/services/nexus/nexus.types';
import { useArenaGemAuthors } from './useArenaGemAuthors';

vi.mock('@/controllers/user/user', () => ({ UserController: { getManyCounts: vi.fn() } }));
vi.mock('@/controllers/stream/users/users', () => ({ StreamUserController: { fetchUsers: vi.fn() } }));
const db = new Dexie('arena-gem-authors-test');
db.version(1).stores({ counts: 'id' });
const table = db.table<NexusUserCounts & { id: string }, string>('counts');
const counts = (followers: number): NexusUserCounts => ({
  followers,
  following: 0,
  friends: 0,
  posts: 0,
  replies: 0,
  collections: 0,
  tagged: 0,
  tags: 0,
  unique_tags: 0,
  bookmarks: 0,
});
const idea = (author: string, tags = 1): ArenaIdea => ({
  id: `${author}:post`,
  author,
  tags,
  replies: 0,
  reposts: 0,
  indexedAt: 1,
  kind: 'short',
  preview: '',
  replyTo: null,
});
beforeEach(async () => {
  vi.clearAllMocks();
  await table.clear();
  vi.mocked(UserController.getManyCounts).mockImplementation(async ({ userIds }) => {
    const rows = await table.bulkGet(userIds);
    return new Map(rows.filter((row) => row !== undefined).map((row) => [row.id, row]));
  });
  vi.mocked(StreamUserController.fetchUsers).mockImplementation(async ({ userIds }) => {
    await table.bulkPut(userIds.map((id) => ({ ...counts(9), id })));
  });
});
afterEach(async () => {
  await table.clear();
});

it('reuses cached counts, deduplicates authors and fetches only engaged missing authors', async () => {
  await table.put({ ...counts(12), id: 'cached' });
  const posts = [idea('cached'), idea('new'), { ...idea('new'), id: 'new:second' }, idea('quiet', 0)];
  const { result, unmount } = renderHook(() => useArenaGemAuthors(posts, true));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBe(false);
  expect(StreamUserController.fetchUsers).toHaveBeenCalledExactlyOnceWith({ userIds: ['new'] });
  expect(rankArenaIdeas(result.current.ideas, 'gems').map((post) => post.id)).toEqual(['new:post']);
  unmount();
});

it('does no follower work for other rankings', async () => {
  const posts = [idea('new')];
  const { result, unmount } = renderHook(() => useArenaGemAuthors(posts, false));
  expect(result.current.ideas).toBe(posts);
  await act(async () => {});
  expect(UserController.getManyCounts).not.toHaveBeenCalled();
  expect(StreamUserController.fetchUsers).not.toHaveBeenCalled();
  expect(result.current.loading).toBe(false);
  unmount();
});

it('reports unavailable counts instead of admitting unknown authors and retries', async () => {
  vi.mocked(StreamUserController.fetchUsers).mockResolvedValueOnce(undefined);
  const { result, unmount } = renderHook(() => useArenaGemAuthors([idea('missing')], true));
  await waitFor(() => expect(result.current.error).toBe(true));
  expect(rankArenaIdeas(result.current.ideas, 'gems')).toEqual([]);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.error).toBe(false);
  expect(rankArenaIdeas(result.current.ideas, 'gems')).toHaveLength(1);
  unmount();
});

it('does not reuse a previous audience while reading a new one', async () => {
  await table.put({ ...counts(2), id: 'old' });
  const pending = Promise.withResolvers<void>();
  vi.mocked(StreamUserController.fetchUsers).mockReturnValue(pending.promise);
  const { result, rerender, unmount } = renderHook(({ author }) => useArenaGemAuthors([idea(author)], true), {
    initialProps: { author: 'old' },
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  rerender({ author: 'new' });
  expect(result.current.loading).toBe(true);
  expect(rankArenaIdeas(result.current.ideas, 'gems')).toEqual([]);
  await waitFor(() => expect(StreamUserController.fetchUsers).toHaveBeenCalledWith({ userIds: ['new'] }));
  await act(async () => {
    await table.put({ ...counts(10), id: 'new' });
    pending.resolve();
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(rankArenaIdeas(result.current.ideas, 'gems')).toEqual([]);
  unmount();
});
