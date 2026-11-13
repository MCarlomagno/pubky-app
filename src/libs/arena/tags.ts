import { ARENA_TOPIC_LIMIT, type ArenaIdea, getArenaPopularityScore } from '@/libs/arena/arena';
import type { TagCollectionModelSchema } from '@/models/shared/tag/tag.schema';
import type { NexusHotTag, NexusTag } from '@/services/nexus/nexus.types';

export type ArenaTag = NexusHotTag & { score?: number };

/** A stream preview is sufficient when it contains every distinct label. */
export function hasCompleteArenaTags(record: TagCollectionModelSchema<string> | null, count: number) {
  return Boolean(
    record &&
    ((record.cache?.initialized !== false && record.cache?.exhausted) ||
      new Set(record.tags.map((tag) => tag.label)).size >= count),
  );
}

export function rankArenaUndiscoveredTags(ideas: ArenaIdea[], tagsByPost: Map<string, NexusTag[]>): ArenaTag[] {
  const tags = new Map<string, { posts: number; score: number; taggers: Set<string> }>();
  for (const idea of new Map(ideas.map((post) => [post.id, post])).values()) {
    const labels = new Set<string>();
    for (const tag of tagsByPost.get(idea.id) ?? []) {
      const entry = tags.get(tag.label) ?? { posts: 0, score: 0, taggers: new Set<string>() };
      if (!labels.has(tag.label)) {
        entry.posts += 1;
        entry.score += getArenaPopularityScore(idea);
        labels.add(tag.label);
      }
      for (const id of tag.taggers) entry.taggers.add(id);
      tags.set(tag.label, entry);
    }
  }
  return [...tags]
    .filter(([, tag]) => tag.posts < 3)
    .sort(([a, left], [b, right]) => right.score - left.score || a.localeCompare(b))
    .slice(0, ARENA_TOPIC_LIMIT)
    .map(([label, tag]) => ({
      label,
      tagged_count: tag.posts,
      score: tag.score,
      // Only previews are needed for the avatar group, not every tagger on every post.
      taggers_id: [...tag.taggers],
      taggers_count: tag.taggers.size,
    }));
}
