import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import { type ArenaIdea, getArenaPopularityScore } from '@/libs/arena/arena';
import { type UserStreamId, UserStreamTypes } from '@/models/stream/user/userStream.types';
import { REACH, type ReachType } from '@/stores/home/home.types';
import type { TimeframeType } from '@/stores/hot/hot.types';

export const ARENA_PEOPLE = 'people' as const;
export const ARENA_PEOPLE_LIMIT = 10;
export const ARENA_PEOPLE_PAGE_SIZE = 20;
export type ArenaPeopleMetric = 'active' | 'popular' | 'tags' | 'posts' | 'replies' | 'newest' | 'gems';

export interface ArenaPerson extends UserStreamUser {
  discovery?: { posts: number; score: number };
}

/** Group eligible originals before any follower/profile requests. */
export function getArenaUndiscoveredCandidates(ideas: ArenaIdea[]) {
  const authors = new Map<string, { id: string; posts: number; score: number }>();
  const seen = new Set<string>();
  for (const idea of ideas) {
    if (seen.has(idea.id) || idea.replyTo !== null || idea.isRepost !== false || idea.kind === 'collection') continue;
    seen.add(idea.id);
    const author = authors.get(idea.author) ?? { id: idea.author, posts: 0, score: 0 };
    author.posts++;
    author.score += getArenaPopularityScore(idea);
    authors.set(idea.author, author);
  }
  return [...authors.values()]
    .filter(({ posts, score }) => posts >= 3 && score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export function getArenaPeopleStreamId(
  timeframe: TimeframeType,
  reach: ReachType,
  metric: Exclude<ArenaPeopleMetric, 'gems'> = 'active',
): UserStreamId {
  if (metric === 'popular' && reach === REACH.ALL) return UserStreamTypes.MOST_FOLLOWED;
  return `influencers:${timeframe}:${reach === REACH.NETWORK ? 'wot' : reach}` as UserStreamId;
}

/** Preserve Nexus's active-user order for activity and ties; counts match the homepage. */
export function rankArenaPeople(
  users: UserStreamUser[],
  metric: Exclude<ArenaPeopleMetric, 'newest' | 'gems'>,
): UserStreamUser[] {
  if (metric === 'active') return users;
  const count = metric === 'popular' ? 'followers' : metric;
  return [...users].sort((a, b) => (b.counts?.[count] ?? 0) - (a.counts?.[count] ?? 0));
}
