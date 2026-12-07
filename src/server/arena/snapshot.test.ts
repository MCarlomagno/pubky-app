import { afterEach, describe, expect, it, vi } from 'vitest';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { scanArenaSnapshot } from './snapshot';

vi.mock('next/cache', () => ({ unstable_cache: (fn: (...args: string[]) => Promise<unknown>) => fn }));
const now = 1_800_000_000_000;
const post = (id: string, options: Record<string, unknown> = {}) => ({
  details: {
    author: 'author',
    id,
    kind: 'short',
    indexed_at: now - 10,
    content: 'Private-to-preview content',
    ...options,
  },
  counts: { unique_tags: 2, tags: 99, replies: 0, reposts: 1 },
  tags: [
    { label: 'one', taggers_count: 50, taggers: Array.from({ length: 50 }, (_, i) => `tagger-${i}`) },
    { label: 'two', taggers_count: 49, taggers: Array.from({ length: 49 }, (_, i) => `tagger-${i}`) },
  ],
});
function responses(...pages: unknown[]) {
  const fetch = vi.fn();
  pages.forEach((page) => fetch.mockResolvedValueOnce(Response.json(page)));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe('Arena weekly server snapshot', () => {
  it('scans a selected tag across its full history with the existing request budgets', async () => {
    const old = now - 730 * 24 * 60 * 60 * 1000;
    const fetch = responses({ post_keys: ['author:old', 'author:recent'], last_post_score: old }, [
      post('old', { indexed_at: old }),
      post('recent'),
    ]);
    const result = await scanArenaSnapshot('https://nexus.example', now, TIMEFRAME.ALL_TIME, undefined, 'bitcoin');
    expect(result.ideas.map(({ id }) => id)).toEqual(['author:old', 'author:recent']);
    const params = new URL(fetch.mock.calls[0][0]).searchParams;
    expect(params.get('end')).toBe('0');
    expect(params.get('tags')).toBe('bitcoin');
    expect(params.get('limit')).toBe('50');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects an untagged all-time scan before making any requests', async () => {
    const fetch = responses();
    await expect(scanArenaSnapshot('https://nexus.example', now, TIMEFRAME.ALL_TIME)).rejects.toThrow('Select a tag');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fails an all-time scan when the refresh budget is exhausted instead of returning partial rankings', async () => {
    const fetch = responses();
    const clockNow = Date.now();
    const clock = vi
      .spyOn(Date, 'now')
      .mockReturnValueOnce(clockNow)
      .mockReturnValue(clockNow + 26_000);
    try {
      await expect(
        scanArenaSnapshot('https://nexus.example', now, TIMEFRAME.ALL_TIME, undefined, 'bitcoin'),
      ).rejects.toThrow('Rankings could not be refreshed');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
    }
  });

  it('reads the current Nexus API and normalizes stored post kinds for Arena', async () => {
    const fetch = responses({ post_keys: ['author:note', 'author:article'], last_post_score: now - 10 }, [
      post('note', { kind: 'note' }),
      post('article', { kind: 'article' }),
    ]);
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas.map(({ kind }) => kind)).toEqual(['short', 'long']);
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      '/v1/stream/posts/keys',
      '/v1/stream/posts/by_ids',
    ]);
  });

  it('attributes authored reposts from existing hydration without extra requests', async () => {
    const fetch = responses(
      { post_keys: ['author:original', 'author:repost', 'author:quote', 'author:unknown'], last_post_score: now - 10 },
      [
        { ...post('original'), relationships: { reposted: null } },
        { ...post('repost', { content: '' }), relationships: { reposted: 'pubky://other/pub/pubky.app/posts/source' } },
        { ...post('quote'), relationships: { reposted: 'pubky://other/pub/pubky.app/posts/source' } },
        post('unknown'),
      ],
    );
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas.map(({ isRepost }) => isRepost)).toEqual([false, true, true, undefined]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('retains public lock references from the existing hydration without extra requests', async () => {
    const lock = 'pubky://creator/pub/locks/item';
    const fetch = responses({ post_keys: ['author:locked', 'author:regular'], last_post_score: now - 10 }, [
      post('locked', { lock }),
      post('regular'),
    ]);
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas.map(({ id, lock }) => ({ id, lock }))).toEqual([
      { id: 'author:locked', lock },
      { id: 'author:regular', lock: null },
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result)).not.toContain('Private-to-preview');
  });

  it('uses a bounded anonymous timeline and returns metadata without post copy', async () => {
    const fetch = responses(
      { post_keys: ['author:one', 'author:deleted', 'author:collection'], last_post_score: now - 10 },
      [post('one'), post('deleted', { deleted: true }), post('collection', { kind: 'collection' })],
    );
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.generatedAt).toBe(now);
    expect(result.ideas).toHaveLength(1);
    expect(result.ideas[0]).toMatchObject({ id: 'author:one', tags: 2, taggings: 99, replies: 0, preview: '' });
    expect(JSON.stringify(result)).not.toContain('Private-to-preview');
    expect(result.ideas[0].taggers?.find(({ id }) => id === 'tagger-0')?.count).toBe(2);
    expect(fetch).toHaveBeenCalledTimes(2);
    const url = new URL(fetch.mock.calls[0][0]);
    expect(url.searchParams.get('end')).toBe(String(now - 7 * 86400000));
    expect(url.searchParams.has('viewer_id')).toBe(false);
    expect(fetch.mock.calls[0][1]).toMatchObject({ cache: 'no-store', redirect: 'error' });
  });
  it('uses the Nexus cursor when edited detail timestamps are newer', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => String(i));
    const cursor = now - 1000;
    const fetch = responses(
      { post_keys: ids.map((id) => `author:${id}`), last_post_score: cursor },
      ids.map((id) => post(id)),
      { post_keys: [], last_post_score: null },
    );
    expect((await scanArenaSnapshot('https://nexus.example', now)).ideas).toHaveLength(50);
    expect(new URL(fetch.mock.calls[2][0]).searchParams.get('start')).toBe(String(cursor));
  });
  it('rejects partial hydration instead of caching incomplete winners', async () => {
    responses({ post_keys: ['author:one', 'author:missing'], last_post_score: now - 10 }, [post('one')]);
    await expect(scanArenaSnapshot('https://nexus.example', now)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
  });
  it('rejects malformed upstream data', async () => {
    responses({ post_keys: 'wrong' });
    await expect(scanArenaSnapshot('https://nexus.example', now)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
  });
  it('rejects a nonadvancing cursor instead of looping', async () => {
    const ids = Array.from({ length: 50 }, (_, i) => String(i));
    responses(
      { post_keys: ids.map((id) => `author:${id}`), last_post_score: now + 1 },
      ids.map((id) => post(id)),
    );
    await expect(scanArenaSnapshot('https://nexus.example', now)).rejects.toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
    });
  });
  it('accepts an empty complete week', async () => {
    responses({ post_keys: [], last_post_score: null });
    await expect(scanArenaSnapshot('https://nexus.example', now)).resolves.toEqual({ generatedAt: now, ideas: [] });
  });
  it('keeps post totals when optional tag attribution fails', async () => {
    responses({ post_keys: ['author:one'], last_post_score: now - 10 }, [{ ...post('one'), tags: [] }], {
      invalid: true,
    });
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas[0]).toMatchObject({ taggings: 99, taggers: null });
  });
  it('counts reply authors from paginated keys without hydrating replies', async () => {
    const parent = post('one');
    const keys = Array.from({ length: 50 }, (_, i) => `replier:${i}`);
    const fetch = responses(
      { post_keys: ['author:one'], last_post_score: now - 10 },
      [{ ...parent, counts: { ...parent.counts, replies: 51 } }],
      { post_keys: keys, last_post_score: now - 100 },
      { post_keys: [keys[49], 'other:reply'], last_post_score: now - 200 },
    );
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas[0].repliers).toEqual([
      { id: 'replier', count: 50 },
      { id: 'other', count: 1 },
    ]);
    expect(fetch).toHaveBeenCalledTimes(4);
    const params = new URL(fetch.mock.calls[2][0]).searchParams;
    expect(params.get('source')).toBe('post_replies');
    expect(params.get('author_id')).toBe('author');
    expect(params.get('post_id')).toBe('one');
    expect(params.get('end')).toBe(String(now - 7 * 86400000));
    expect(new URL(fetch.mock.calls[3][0]).searchParams.get('start')).toBe(String(now - 100));
  });
  it.each([
    { post_keys: ['malformed'], last_post_score: null },
    { post_keys: Array.from({ length: 50 }, (_, i) => `replier:${i}`), last_post_score: now + 1 },
  ])('keeps post totals when reply attribution is invalid', async (page) => {
    const parent = post('one');
    responses(
      { post_keys: ['author:one'], last_post_score: now - 10 },
      [{ ...parent, counts: { ...parent.counts, replies: 51 } }],
      page,
    );
    const result = await scanArenaSnapshot('https://nexus.example', now);
    expect(result.ideas[0]).toMatchObject({ replies: 51, repliers: null, taggings: 99 });
  });
});

it.each([
  [TIMEFRAME.TODAY, 1],
  [TIMEFRAME.THIS_MONTH, 30],
] as const)('bounds %s scans to %i days', async (timeframe, days) => {
  const fetch = responses({ post_keys: ['author:inside', 'author:outside'], last_post_score: now - 10 }, [
    post('inside'),
    post('outside', { indexed_at: now - (days + 1) * 86400000 }),
  ]);
  const result = await scanArenaSnapshot('https://nexus.example', now, timeframe);
  expect(new URL(fetch.mock.calls[0][0]).searchParams.get('end')).toBe(String(now - days * 86400000));
  expect(result.ideas.map((idea) => idea.id)).toEqual(['author:inside']);
});

it.each(['friends', 'following', 'network'] as const)('scopes %s snapshots to the selected observer', async (reach) => {
  const fetch = responses({ post_keys: [], last_post_score: null });
  await scanArenaSnapshot('https://nexus.example', now, TIMEFRAME.THIS_WEEK, { reach, observerId: 'a'.repeat(52) });
  const params = new URL(fetch.mock.calls[0][0]).searchParams;
  expect(params.get('source')).toBe(reach === 'network' ? 'wot' : reach);
  expect(params.get('observer_id')).toBe('a'.repeat(52));
  expect(params.has('viewer_id')).toBe(false);
});

it('filters every timeline page by tag before ranking and reuses complete labels', async () => {
  const ids = Array.from({ length: 50 }, (_, index) => String(index));
  const fetch = responses(
    { post_keys: ids.map((id) => `author:${id}`), last_post_score: now - 1000 },
    ids.map((id) => post(id)),
    { post_keys: [], last_post_score: null },
  );
  const snapshot = await scanArenaSnapshot(
    'https://nexus.example',
    now,
    TIMEFRAME.THIS_MONTH,
    { reach: 'friends', observerId: 'viewer' },
    'bitcoin',
  );
  for (const index of [0, 2]) {
    const params = new URL(fetch.mock.calls[index][0]).searchParams;
    expect(params.get('tags')).toBe('bitcoin');
    expect(params.get('source')).toBe('friends');
    expect(params.get('observer_id')).toBe('viewer');
    expect(params.get('end')).toBe(String(now - 30 * 86400000));
  }
  expect(snapshot.ideas.every((idea) => idea.tagLabels?.join(',') === 'one,two')).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(3);
});
