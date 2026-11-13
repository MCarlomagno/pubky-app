import { describe, expect, it } from 'vitest';
import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import type { ArenaIdea } from '@/libs/arena/arena';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { getArenaPeopleStreamId, getArenaUndiscoveredCandidates, rankArenaPeople } from './people';

const users: UserStreamUser[] = [
  {
    id: 'active',
    name: 'Active',
    bio: '',
    image: null,
    avatarUrl: null,
    status: null,
    counts: { posts: 2, replies: 12, tags: 9, followers: 1, following: 0 },
  },
  {
    id: 'popular',
    name: 'Popular',
    bio: '',
    image: null,
    avatarUrl: null,
    status: null,
    counts: { posts: 3, replies: 20, tags: 1, followers: 20, following: 0 },
  },
  {
    id: 'poster',
    name: 'Poster',
    bio: '',
    image: null,
    avatarUrl: null,
    status: null,
    counts: { posts: 30, replies: 5, tags: 1, followers: 20, following: 0 },
  },
];

describe('Arena people ranking', () => {
  it('qualifies three original posts with engagement on one and ranks combined popularity', () => {
    const post = (author: string, index: number, patch: Partial<ArenaIdea> = {}): ArenaIdea => ({
      id: `${author}:${index}`,
      author,
      indexedAt: 1,
      kind: 'short',
      preview: '',
      replyTo: null,
      isRepost: false,
      tags: 0,
      replies: 0,
      reposts: 0,
      ...patch,
    });
    const posts = [
      post('one', 1, { replies: 2 }),
      post('one', 2),
      post('one', 3),
      post('two', 1, { tags: 1 }),
      post('two', 2, { replies: 1 }),
      post('two', 3, { reposts: 2 }),
      post('quiet', 1),
      post('quiet', 2),
      post('quiet', 3),
      post('short', 1, { replies: 100 }),
      post('short', 1, { replies: 100 }),
      post('short', 2),
      post('short', 3, { replyTo: 'parent' }),
      post('short', 4, { isRepost: true }),
      post('short', 5, { isRepost: undefined }),
      post('short', 6, { kind: 'collection' }),
    ];
    expect(getArenaUndiscoveredCandidates(posts)).toEqual([
      { id: 'two', posts: 3, score: 11 },
      { id: 'one', posts: 3, score: 8 },
    ]);
    expect(getArenaUndiscoveredCandidates(posts.toReversed())).toEqual(getArenaUndiscoveredCandidates(posts));
    const ties = ['z', 'a'].flatMap((author) => [post(author, 1, { tags: 1 }), post(author, 2), post(author, 3)]);
    expect(getArenaUndiscoveredCandidates(ties).map(({ id }) => id)).toEqual(['a', 'z']);
  });
  it('uses the homepage stream with the selected window and maps network to WoT', () => {
    expect(getArenaPeopleStreamId(TIMEFRAME.THIS_WEEK, REACH.NETWORK)).toBe('influencers:this_week:wot');
    expect(getArenaPeopleStreamId(TIMEFRAME.TODAY, REACH.FRIENDS)).toBe('influencers:today:friends');
    expect(getArenaPeopleStreamId(TIMEFRAME.ALL_TIME, REACH.ALL)).toBe('influencers:all_time:all');
  });
  it('preserves the existing activity order', () => {
    expect(rankArenaPeople(users, 'active')).toEqual(users);
  });
  it('maps popular to followers and breaks count ties in activity order without mutating input', () => {
    expect(rankArenaPeople(users, 'popular').map(({ id }) => id)).toEqual(['popular', 'poster', 'active']);
    expect(users[0].id).toBe('active');
  });
  it('ranks by the same tags and posts counts displayed on the homepage', () => {
    expect(rankArenaPeople(users, 'tags')[0].id).toBe('active');
    expect(rankArenaPeople(users, 'posts')[0].id).toBe('poster');
    expect(rankArenaPeople(users, 'replies')[0].id).toBe('popular');
  });
});
