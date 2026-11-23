import { describe, expect, it } from 'vitest';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import {
  ARENA_DASHBOARD_PRESETS,
  type ArenaSnapshotIdea,
  selectArenaDashboardPosts,
  selectArenaRelatedTopics,
  summarizeArenaSnapshot,
} from './dashboard';
import { getArenaUrl, hasArenaFilters } from './url';

const idea = (id: string, options: Partial<ArenaSnapshotIdea> = {}): ArenaSnapshotIdea => ({
  id,
  author: id,
  preview: '',
  kind: 'short',
  indexedAt: 1,
  tags: 0,
  taggings: 0,
  replies: 0,
  reposts: 0,
  replyTo: null,
  isRepost: false,
  ...options,
});

describe('Arena weekly summary', () => {
  const day = 24 * 60 * 60 * 1000;
  const generatedAt = Date.UTC(2026, 10, 11, 12);
  it('counts people once across days, deduplicates posts, and excludes muted or out-of-window posts', () => {
    const first = idea('first', { author: 'one', indexedAt: generatedAt - day, replies: 3, tags: 2, taggings: 10 });
    const result = summarizeArenaSnapshot(
      {
        generatedAt,
        ideas: [
          first,
          first,
          idea('second', { author: 'one', indexedAt: generatedAt - 2 * day, tags: 1, taggings: 4 }),
          idea('third', { author: 'two', indexedAt: generatedAt, replies: 1, reposts: 7 }),
          idea('hidden', { author: 'muted', indexedAt: generatedAt, taggings: 100 }),
          idea('old', { indexedAt: generatedAt - 7 * day - 1, taggings: 100 }),
          idea('future', { indexedAt: generatedAt + 1 }),
          idea('invalid', { indexedAt: NaN }),
        ],
      },
      (author) => author === 'muted',
    );
    expect(result.posts).toBe(3);
    expect(result.tags).toBe(14);
    expect(result.daily.reduce((sum, bucket) => sum + bucket.tags, 0)).toBe(14);
    expect(result.authors).toBe(2);
    expect(result.withReplies).toBe(2);
    expect(result.replyRate).toBe(67);
    expect(result.withTags).toBe(2);
    expect(result.tagRate).toBe(67);
    expect(result.withReposts).toBe(1);
    expect(result.repostRate).toBe(33);
    expect(result.daily.reduce((sum, bucket) => sum + bucket.posts, 0)).toBe(3);
    expect(result.daily.reduce((sum, bucket) => sum + bucket.authors, 0)).toBe(3);
  });
  it('keeps zero days and both partial calendar days across a month boundary', () => {
    const end = Date.UTC(2026, 10, 3, 12);
    const result = summarizeArenaSnapshot(
      {
        generatedAt: end,
        ideas: [idea('edge', { indexedAt: end - 7 * day }), idea('midnight', { indexedAt: Date.UTC(2026, 10, 1) })],
      },
      () => false,
    );
    expect(result.daily).toHaveLength(8);
    expect(result.daily[0]).toEqual({
      date: Date.UTC(2026, 9, 27),
      end: Date.UTC(2026, 9, 28),
      posts: 1,
      tags: 0,
      authors: 1,
      partial: true,
    });
    expect(result.daily[5]).toEqual({
      date: Date.UTC(2026, 10, 1),
      end: Date.UTC(2026, 10, 2),
      posts: 1,
      tags: 0,
      authors: 1,
      partial: false,
    });
    expect(result.daily[7]).toEqual({ date: Date.UTC(2026, 10, 3), end, posts: 0, tags: 0, authors: 0, partial: true });
  });
  it('includes older tagged history in bounded all-time charts without losing totals', () => {
    const result = summarizeArenaSnapshot(
      {
        generatedAt,
        ideas: [
          idea('old', { indexedAt: generatedAt - 1500 * day, taggings: 4 }),
          idea('recent', { indexedAt: generatedAt - day, taggings: 2 }),
          idea('muted', { indexedAt: 0, taggings: 100 }),
          idea('future', { indexedAt: generatedAt + day }),
          idea('invalid', { indexedAt: NaN }),
        ],
      },
      (id) => id === 'muted',
      TIMEFRAME.ALL_TIME,
    );
    expect(result.posts).toBe(2);
    expect(result.tags).toBe(6);
    expect(result.daily.length).toBeLessThanOrEqual(32);
    expect(result.daily.reduce((sum, bucket) => sum + bucket.posts, 0)).toBe(2);
    expect(result.daily.reduce((sum, bucket) => sum + bucket.tags, 0)).toBe(6);
    expect(result.daily[0].date).toBeLessThanOrEqual(generatedAt - 1500 * day);
    expect(result.daily.at(-1)?.end).toBe(generatedAt);
  });
  it('keeps an empty all-time chart finite with zero totals', () => {
    const result = summarizeArenaSnapshot({ generatedAt, ideas: [] }, () => false, TIMEFRAME.ALL_TIME);
    expect(result.posts).toBe(0);
    expect(result.daily).toHaveLength(1);
    expect(result.daily[0].posts).toBe(0);
    expect(Number.isFinite(result.daily[0].date)).toBe(true);
  });
  it('returns actual zero totals for a complete empty week', () => {
    const result = summarizeArenaSnapshot({ generatedAt, ideas: [] }, () => false);
    expect(result).toMatchObject({
      posts: 0,
      tags: 0,
      authors: 0,
      withReplies: 0,
      replyRate: 0,
      withTags: 0,
      tagRate: 0,
      withReposts: 0,
      repostRate: 0,
    });
    expect(result.daily.every((bucket) => bucket.posts === 0 && bucket.authors === 0)).toBe(true);
  });
  it('ranks contributions on eligible posts, excluding muted authors and taggers', () => {
    const first = idea('first', {
      author: 'writer',
      indexedAt: generatedAt,
      taggings: 4,
      taggers: [
        { id: 'tagger', count: 3 },
        { id: 'other', count: 1 },
      ],
    });
    const result = summarizeArenaSnapshot(
      {
        generatedAt,
        ideas: [
          first,
          first,
          idea('second', {
            author: 'writer',
            replies: 2,
            repliers: [
              { id: 'replier', count: 1 },
              { id: 'muted', count: 1 },
            ],
            indexedAt: generatedAt,
            taggings: 2,
            taggers: [
              { id: 'other', count: 1 },
              { id: 'muted', count: 1 },
            ],
          }),
          idea('third', { author: 'other', indexedAt: generatedAt }),
          idea('hidden', { author: 'muted', indexedAt: generatedAt, taggings: 100 }),
          idea('old', { indexedAt: generatedAt - 8 * day, taggings: 100 }),
        ],
      },
      (id) => id === 'muted',
    );
    expect(result.topPoster).toEqual({ id: 'writer', count: 2, tied: false });
    expect(result.topReplier).toEqual({ id: 'replier', count: 1, tied: false });
    expect(result.topTagger).toEqual({ id: 'tagger', count: 3, tied: false });
  });
  it('marks ties and uses a stable person rather than flickering with post order', () => {
    const posts = ['z', 'a'].map((author) => idea(author, { author, indexedAt: generatedAt }));
    const result = summarizeArenaSnapshot({ generatedAt, ideas: posts }, () => false);
    expect(result.topPoster).toEqual({ id: 'a', count: 1, tied: true });
    expect(result.topTagger).toBeNull();
  });
  it('ranks people by reposts they authored, not reposts received, within the eligible snapshot', () => {
    const repost = idea('first', { author: 'sharer', indexedAt: generatedAt, isRepost: true });
    const snapshot = {
      generatedAt,
      ideas: [
        repost,
        repost,
        idea('second', { author: 'sharer', indexedAt: generatedAt, isRepost: true }),
        idea('third', { author: 'other', indexedAt: generatedAt, isRepost: true }),
        idea('popular', { author: 'writer', indexedAt: generatedAt, reposts: 100 }),
        idea('hidden', { author: 'muted', indexedAt: generatedAt, isRepost: undefined }),
        idea('old', { author: 'other', indexedAt: generatedAt - 8 * day, isRepost: true }),
        idea('future', { author: 'other', indexedAt: generatedAt + 1, isRepost: true }),
      ],
    };
    const summary = summarizeArenaSnapshot(snapshot, (id) => id === 'muted');
    expect(summary.topReposter).toEqual({ id: 'sharer', count: 2, tied: false });
    expect(summary.withReposts).toBe(1);
    expect(summarizeArenaSnapshot(snapshot, (id) => ['muted', 'sharer'].includes(id)).topReposter).toEqual({
      id: 'other',
      count: 1,
      tied: false,
    });
  });
  it('marks repost ties and withholds the leader when repost metadata is incomplete', () => {
    const posts = ['z', 'a'].map((author) => idea(author, { author, indexedAt: generatedAt, isRepost: true }));
    for (const ideas of [posts, posts.toReversed()]) {
      expect(summarizeArenaSnapshot({ generatedAt, ideas }, () => false).topReposter).toEqual({
        id: 'a',
        count: 1,
        tied: true,
      });
    }
    expect(
      summarizeArenaSnapshot(
        { generatedAt, ideas: [...posts, idea('unknown', { indexedAt: generatedAt, isRepost: undefined })] },
        () => false,
      ).topReposter,
    ).toBeNull();
    expect(summarizeArenaSnapshot({ generatedAt, ideas: [] }, () => false).topReposter).toBeNull();
  });
  it('clears an earlier tie when a higher contributor wins, independently of input order', () => {
    const posts = ['z', 'a', 'winner', 'winner'].map((author, index) =>
      idea(String(index), { author, indexedAt: generatedAt }),
    );
    for (const ideas of [posts, posts.toReversed()]) {
      expect(summarizeArenaSnapshot({ generatedAt, ideas }, () => false).topPoster).toEqual({
        id: 'winner',
        count: 2,
        tied: false,
      });
    }
  });
  it('withholds a tagger winner if any eligible attribution is incomplete', () => {
    const result = summarizeArenaSnapshot(
      {
        generatedAt,
        ideas: [
          idea('known', { indexedAt: generatedAt, taggings: 2, taggers: [{ id: 'a', count: 2 }] }),
          idea('missing', { indexedAt: generatedAt, taggings: 3, taggers: null }),
        ],
      },
      () => false,
    );
    expect(result.tags).toBe(5);
    expect(result.topTagger).toBeNull();
    expect(result.topPoster).not.toBeNull();
  });
  it('withholds a replier winner if any eligible reply attribution is incomplete', () => {
    const result = summarizeArenaSnapshot(
      {
        generatedAt,
        ideas: [
          idea('known', { indexedAt: generatedAt, replies: 2, repliers: [{ id: 'a', count: 2 }] }),
          idea('missing', { indexedAt: generatedAt, replies: 3, repliers: null }),
        ],
      },
      () => false,
    );
    expect(result.withReplies).toBe(2);
    expect(result.topReplier).toBeNull();
    expect(result.topPoster).not.toBeNull();
  });
});

describe('Arena dashboard presets and rankings', () => {
  it('includes all topics and the exact dropdown selection for every card', () => {
    for (const preset of Object.values(ARENA_DASHBOARD_PRESETS)) {
      const params = new URL(getArenaUrl(preset), 'https://example.test').searchParams;
      expect(params.get('tag')).toBe('');
      expect(params.get('reach')).toBe('all');
      expect(params.get('content')).toBe(preset.content);
      expect(params.get('ranking')).toBe(preset.metric);
      expect(params.get('timeframe')).toBe(preset.timeframe);
    }
  });
  it('distinguishes the dashboard, old filtered links and automatic topic selection', () => {
    expect(hasArenaFilters(new URLSearchParams('utm_source=test'))).toBe(false);
    expect(hasArenaFilters(new URLSearchParams('tag='))).toBe(true);
    expect(hasArenaFilters(new URLSearchParams('ranking=replies'))).toBe(true);
    expect(getArenaUrl({ ...ARENA_DASHBOARD_PRESETS.popular, topic: undefined })).not.toContain('tag=');
    expect(
      new URL(
        getArenaUrl({ ...ARENA_DASHBOARD_PRESETS.popular, topic: 'a & 🐦' }),
        'https://example.test',
      ).searchParams.get('tag'),
    ).toBe('a & 🐦');
  });
  it('retains Arena weights, selects gems, filters articles and removes muted users before limiting', () => {
    const posts = [
      idea('muted', { replies: 100 }),
      idea('tagged', { tags: 12 }),
      idea('conversation', { replies: 4, authorFollowers: 9 }),
      idea('reposted', { reposts: 6 }),
      idea('article', { kind: 'long', tags: 1 }),
    ];
    const isMuted = (author: string) => author === 'muted';
    const popular = selectArenaDashboardPosts(posts, isMuted, 'popular');
    expect(popular.map(({ id }) => id)).toEqual(['reposted']);
    expect(popular[0].score).toBe(18);
    expect(selectArenaDashboardPosts(posts, isMuted, 'gems')[0].id).toBe('conversation');
    expect(selectArenaDashboardPosts(posts, isMuted, 'articles').map(({ id }) => id)).toEqual(['article']);
  });
});

it('summarizes month and today using the selected window and UTC bucket size', () => {
  const day = 86400000;
  const generatedAt = Date.UTC(2026, 10, 11, 12, 30);
  const snapshot = {
    generatedAt,
    ideas: [
      idea('today', { indexedAt: generatedAt - 3600000 }),
      idea('month', { indexedAt: generatedAt - 20 * day }),
      idea('old', { indexedAt: generatedAt - 31 * day }),
    ],
  };
  const today = summarizeArenaSnapshot(snapshot, () => false, TIMEFRAME.TODAY);
  const month = summarizeArenaSnapshot(snapshot, () => false, TIMEFRAME.THIS_MONTH);
  expect(today.posts).toBe(1);
  expect(today.daily).toHaveLength(25);
  expect(today.daily[1].date - today.daily[0].date).toBe(3600000);
  expect(month.posts).toBe(2);
  expect(month.daily).toHaveLength(31);
  expect(month.daily[1].date - month.daily[0].date).toBe(day);
});

it('selects six image posts by popularity, excluding muted authors before ranking', () => {
  const posts = Array.from({ length: 8 }, (_, index) => idea(`image-${index}`, { kind: 'image', tags: index }));
  const result = selectArenaDashboardPosts(
    [...posts, idea('muted-image', { kind: 'image', tags: 100 }), idea('video', { kind: 'video', tags: 100 })],
    (author) => author === 'muted-image',
    'images',
  );
  expect(result.map(({ id }) => id)).toEqual(['image-7', 'image-6', 'image-5', 'image-4', 'image-3', 'image-2']);
  expect(result.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5, 6]);
});

it('keeps article ranks contiguous and stable for ties, and limits gems to three distinct eligible authors', () => {
  const posts = [
    idea('article-z', { kind: 'long', tags: 2 }),
    idea('article-a', { kind: 'long', tags: 2 }),
    ...['a', 'b', 'c', 'd'].map((author) => idea(author, { tags: 4, authorFollowers: 9 })),
    idea('same-author', { author: 'a', tags: 3, authorFollowers: 9 }),
    idea('too-many-followers', { tags: 100, authorFollowers: 10 }),
    idea('unknown-followers', { tags: 100 }),
  ];
  const articles = selectArenaDashboardPosts(posts, () => false, 'articles');
  expect(articles.map(({ id, rank }) => ({ id, rank }))).toEqual([
    { id: 'article-a', rank: 1 },
    { id: 'article-z', rank: 2 },
  ]);
  const gems = selectArenaDashboardPosts(posts, () => false, 'gems');
  expect(gems.map(({ id }) => id)).toEqual(['a', 'b', 'c']);
  expect(selectArenaDashboardPosts(posts.toReversed(), () => false, 'gems')).toEqual(gems);
});

it('ranks related topics by distinct posts, excluding the selected tag and muted authors', () => {
  const first = idea('first', { tags: 3, tagLabels: ['bitcoin', 'pubky', 'pubky', 'art'] });
  const snapshot = {
    generatedAt: 1,
    ideas: [
      first,
      first,
      idea('second', { tags: 2, tagLabels: ['bitcoin', 'pubky'] }),
      idea('muted', { tags: 1, tagLabels: ['hidden'] }),
    ],
  };
  expect(selectArenaRelatedTopics(snapshot, 'bitcoin', (id) => id === 'muted')).toEqual([
    { label: 'pubky', tagged_count: 2 },
    { label: 'art', tagged_count: 1 },
  ]);
  snapshot.ideas.push(idea('incomplete', { tags: 1 }));
  expect(selectArenaRelatedTopics(snapshot, 'bitcoin', (id) => id === 'muted')).toBeNull();
});
