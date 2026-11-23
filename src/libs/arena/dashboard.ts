import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';
import { type ArenaIdea, rankArenaIdeas } from '@/libs/arena/arena';
import { CONTENT, REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export const ARENA_DASHBOARD_RANK_LIMIT = 3;
export const ARENA_DASHBOARD_POPULAR_LIMIT = 1;
export const ARENA_DASHBOARD_ARTICLES_LIMIT = 3;
export const ARENA_DASHBOARD_IMAGES_LIMIT = 6;
export const ARENA_DASHBOARD_INFLUENTIAL_LIMIT = 5;
export const ARENA_DASHBOARD_TOPICS_LIMIT = 5;
export const ARENA_DASHBOARD_POST_LIMITS = {
  popular: ARENA_DASHBOARD_POPULAR_LIMIT,
  gems: ARENA_DASHBOARD_RANK_LIMIT,
  articles: ARENA_DASHBOARD_ARTICLES_LIMIT,
  images: ARENA_DASHBOARD_IMAGES_LIMIT,
};
export type ArenaDashboardPostRanking = keyof typeof ARENA_DASHBOARD_POST_LIMITS;
export const ARENA_SNAPSHOT_TIMEFRAMES = [
  TIMEFRAME.TODAY,
  TIMEFRAME.THIS_WEEK,
  TIMEFRAME.THIS_MONTH,
  TIMEFRAME.ALL_TIME,
] as const;
export type ArenaSnapshotTimeframe = (typeof ARENA_SNAPSHOT_TIMEFRAMES)[number];
export const ARENA_SNAPSHOT_VERSION = 9;
export const ARENA_SNAPSHOT_DAYS = {
  [TIMEFRAME.TODAY]: 1,
  [TIMEFRAME.THIS_WEEK]: 7,
  [TIMEFRAME.THIS_MONTH]: 30,
};

export function getArenaSnapshotTimeframes(topic: string | null) {
  return topic ? ARENA_SNAPSHOT_TIMEFRAMES : ARENA_SNAPSHOT_TIMEFRAMES.filter((value) => value !== TIMEFRAME.ALL_TIME);
}

export function getArenaSnapshotStart(timeframe: ArenaSnapshotTimeframe, now: number) {
  return timeframe === TIMEFRAME.ALL_TIME ? 0 : now - ARENA_SNAPSHOT_DAYS[timeframe] * DAY_MS;
}

/** Public ranking metadata only. Post copy is read through local moderation. */
export interface ArenaSnapshotIdea extends ArenaIdea {
  /** All tag applications on this post, separate from the distinct labels used for popularity. */
  taggings: number;
  /** Complete labels on this post, reused from the tag attribution scan. */
  tagLabels?: string[];
  /** Current tag applications per person on this post; null/absent means incomplete attribution. */
  taggers?: ArenaContributor[] | null;
  /** Authors of replies to this post in the snapshot window. */
  repliers?: ArenaContributor[] | null;
}

export interface ArenaContributor {
  id: string;
  count: number;
}

export interface ArenaTopContributor extends ArenaContributor {
  tied: boolean;
}

function topContributor(counts: Map<string, number>): ArenaTopContributor | null {
  let top: ArenaTopContributor | null = null;
  for (const [id, count] of counts) {
    if (!top || count > top.count) {
      top = { id, count, tied: false };
    } else if (count === top.count) {
      top.tied = true;
      if (id.localeCompare(top.id) < 0) top.id = id;
    }
  }
  return top;
}

export interface ArenaSnapshot {
  generatedAt: number;
  ideas: ArenaSnapshotIdea[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC buckets preserve partial edges; all-time charts group history into at most 32 intervals. */
export function summarizeArenaSnapshot(
  snapshot: ArenaSnapshot,
  isMuted: (author: string) => boolean,
  timeframe: ArenaSnapshotTimeframe = TIMEFRAME.THIS_WEEK,
) {
  const end = snapshot.generatedAt;
  const start = getArenaSnapshotStart(timeframe, end);
  const chartStart =
    timeframe === TIMEFRAME.ALL_TIME
      ? snapshot.ideas.reduce(
          (earliest, idea) =>
            !isMuted(idea.author) && Number.isFinite(idea.indexedAt) && idea.indexedAt >= 0
              ? Math.min(earliest, idea.indexedAt)
              : earliest,
          end,
        )
      : start;
  const bucketMs =
    timeframe === TIMEFRAME.TODAY
      ? DAY_MS / 24
      : timeframe === TIMEFRAME.ALL_TIME
        ? Math.max(1, Math.ceil((end - chartStart) / DAY_MS / 30)) * DAY_MS
        : DAY_MS;
  const firstBucket = Math.floor(chartStart / bucketMs) * bucketMs;
  const lastBucket = Math.floor(end / bucketMs) * bucketMs;
  const daily = Array.from({ length: (lastBucket - firstBucket) / bucketMs + 1 }, (_, index) => {
    const date = firstBucket + index * bucketMs;
    return {
      date,
      end: Math.min(date + bucketMs, end),
      posts: 0,
      tags: 0,
      authors: new Set<string>(),
      partial: date < start || date + bucketMs > end,
    };
  });
  const authors = new Set<string>();
  const seen = new Set<string>();
  const posters = new Map<string, number>();
  const repliers = new Map<string, number>();
  const reposters = new Map<string, number>();
  const taggers = new Map<string, number>();
  let completeTaggers = true;
  let completeRepliers = true;
  let completeReposts = true;
  let posts = 0;
  let tags = 0;
  let withReplies = 0;
  let withTags = 0;
  let withReposts = 0;
  for (const idea of snapshot.ideas) {
    if (
      seen.has(idea.id) ||
      isMuted(idea.author) ||
      !Number.isFinite(idea.indexedAt) ||
      idea.indexedAt < start ||
      idea.indexedAt > end
    )
      continue;
    seen.add(idea.id);
    posts++;
    tags += idea.taggings;
    authors.add(idea.author);
    posters.set(idea.author, (posters.get(idea.author) ?? 0) + 1);
    if (idea.isRepost === undefined) completeReposts = false;
    if (idea.isRepost) reposters.set(idea.author, (reposters.get(idea.author) ?? 0) + 1);
    if (idea.replies > 0 && !idea.repliers) completeRepliers = false;
    for (const replier of idea.repliers ?? []) {
      if (!isMuted(replier.id)) repliers.set(replier.id, (repliers.get(replier.id) ?? 0) + replier.count);
    }
    if (idea.taggings > 0 && !idea.taggers) completeTaggers = false;
    for (const tagger of idea.taggers ?? []) {
      if (!isMuted(tagger.id)) taggers.set(tagger.id, (taggers.get(tagger.id) ?? 0) + tagger.count);
    }
    if (idea.replies > 0) withReplies++;
    if (idea.taggings > 0) withTags++;
    if (idea.reposts > 0) withReposts++;
    const day = daily[Math.floor((idea.indexedAt - firstBucket) / bucketMs)];
    day.posts++;
    day.tags += idea.taggings;
    day.authors.add(idea.author);
  }
  return {
    posts,
    tags,
    authors: authors.size,
    topPoster: topContributor(posters),
    topReplier: completeRepliers ? topContributor(repliers) : null,
    topReposter: completeReposts ? topContributor(reposters) : null,
    topTagger: completeTaggers ? topContributor(taggers) : null,
    withReplies,
    replyRate: posts ? Math.round((withReplies / posts) * 100) : 0,
    withTags,
    tagRate: posts ? Math.round((withTags / posts) * 100) : 0,
    withReposts,
    repostRate: posts ? Math.round((withReposts / posts) * 100) : 0,
    daily: daily.map((day) => ({ ...day, authors: day.authors.size })),
  };
}

const weekly = {
  view: 'arena',
  metric: 'popular',
  content: CONTENT.ALL,
  reach: REACH.ALL,
  timeframe: TIMEFRAME.THIS_WEEK,
  topic: null,
  defaultReach: false,
} satisfies ArenaHistoryState;

export const ARENA_DASHBOARD_PRESETS = {
  topics: { ...weekly, content: 'arena-tags' },
  influential: { ...weekly, view: 'graph', content: 'people', metric: 'active', timeframe: TIMEFRAME.THIS_MONTH },
  popular: weekly,
  conversations: { ...weekly, metric: 'replies' },
  gems: { ...weekly, metric: 'gems' },
  articles: { ...weekly, content: CONTENT.LONG },
  images: { ...weekly, content: CONTENT.IMAGES },
  followed: { ...weekly, content: 'people', timeframe: TIMEFRAME.ALL_TIME },
} satisfies Record<string, ArenaHistoryState>;

export function selectArenaDashboardPosts(
  ideas: ArenaIdea[],
  isMuted: (author: string) => boolean,
  ranking: ArenaDashboardPostRanking,
) {
  const kind = ranking === 'images' ? 'image' : ranking === 'articles' ? 'long' : undefined;
  const eligible = ideas.filter((idea) => !isMuted(idea.author) && (!kind || idea.kind === kind));
  return rankArenaIdeas(eligible, ARENA_DASHBOARD_PRESETS[ranking].metric).slice(
    0,
    ARENA_DASHBOARD_POST_LIMITS[ranking],
  );
}

/** Related labels are counted once per matching post, not once per tagger. */
export function selectArenaRelatedTopics(snapshot: ArenaSnapshot, topic: string, isMuted: (author: string) => boolean) {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const idea of snapshot.ideas) {
    if (isMuted(idea.author) || seen.has(idea.id)) continue;
    seen.add(idea.id);
    if (idea.tags > 0 && !idea.tagLabels) return null;
    for (const label of new Set(idea.tagLabels ?? [])) {
      if (label !== topic) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort(([a, ac], [b, bc]) => bc - ac || a.localeCompare(b))
    .slice(0, ARENA_DASHBOARD_TOPICS_LIMIT)
    .map(([label, tagged_count]) => ({ label, tagged_count }));
}
