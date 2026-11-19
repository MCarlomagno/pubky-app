import { buildUri, ValidationError } from 'pubky-social-specs';
import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import type { NexusGraph } from '@/libs/graph/graph.types';
import type { SocialGraphVisualEdge } from '@/libs/graph/graph.utils';
import { streamToGraph } from '@/libs/graph/streamToGraph';
import { canonicalizeTagLabel } from '@/libs/utils/utils';
import { parseCompositeId } from '@/models/models.utils';
import type { GraphNodeAnnotation } from '@/organisms/SocialGraph/SocialGraph.types';
import type { RankedArenaIdea } from './arena';
import type { ArenaPeopleMetric, ArenaPerson } from './people';
import { arenaPeopleStats } from './stats';

export type ArenaGraphData = Omit<NexusGraph, 'edges'> & { edges: SocialGraphVisualEdge[] };

export interface ArenaGraphMetadata {
  authors: Map<string, { name: string; image: string | null }>;
  postTags: Map<string, string[]>;
  reposts: Map<string, string | null>;
  profileTags: Map<string, string[]>;
}

export function arenaPostsToGraph(
  ideas: RankedArenaIdea[],
  metadata: ArenaGraphMetadata,
  topic: string | null,
  friendships: [string, string][] = [],
): ArenaGraphData {
  const graph: ArenaGraphData = streamToGraph(
    ideas.map((idea) => ({
      compositeId: idea.id,
      // Arena's preview already respects content warnings. Never copy raw post text to canvas.
      details: { content: idea.preview, kind: idea.kind, indexed_at: idea.indexedAt, author: idea.author },
      repliedUri: idea.replyTo ? postUri(idea.replyTo) : null,
      repostedUri: metadata.reposts.get(idea.id) ?? null,
      tagLabels: [...(metadata.postTags.get(idea.id) ?? []), ...(topic === null ? [] : [topic])],
    })),
    metadata.authors,
    { includeOutsideParents: false, pinnedTag: topic, minTagCount: 2, includeRepresentativeTags: topic === null },
  );
  addFriendships(graph, friendships);
  return graph;
}

function postUri(id: string) {
  const { pubky, id: postId } = parseCompositeId(id);
  try {
    return buildUri(pubky, 'post', postId);
  } catch (error) {
    if (error instanceof ValidationError) return null;
    throw error;
  }
}

function addFriendships(graph: ArenaGraphData, friendships: [string, string][]) {
  const visibleIds = new Set(graph.nodes.filter((node) => node.kind === 'user').map((node) => node.pubky));
  const seen = new Set<string>();
  for (const pair of friendships) {
    const [a, b] = [...pair].sort();
    const key = JSON.stringify([a, b]);
    if (a === b || !visibleIds.has(a) || !visibleIds.has(b) || seen.has(key)) continue;
    seen.add(key);
    graph.edges.push({ source: `user:${a}`, target: `user:${b}`, type: 'FRIEND' });
  }
}

export function arenaPeopleToGraph(
  users: UserStreamUser[],
  metadata: ArenaGraphMetadata,
  topic: string | null,
  friendships: [string, string][] = [],
): ArenaGraphData {
  const graph: ArenaGraphData = {
    nodes: users.map((user) => ({
      kind: 'user',
      id: `user:${user.id}`,
      pubky: user.id,
      name: user.name,
      image: user.image,
    })),
    edges: [],
  };
  addFriendships(graph, friendships);
  const members = new Map<string, string[]>();
  const selectedTag = topic === null ? null : canonicalizeTagLabel(topic);
  for (const user of users) {
    const labels = new Set(
      [...(metadata.profileTags.get(user.id) ?? user.tags ?? []), ...(topic === null ? [] : [topic])]
        .map(canonicalizeTagLabel)
        .filter(Boolean),
    );
    for (const label of labels) members.set(label, [...(members.get(label) ?? []), user.id]);
  }
  const hubs = [...members]
    .filter(([label, ids]) => label === selectedTag || ids.length > 1)
    .sort(
      (a, b) =>
        Number(b[0] === selectedTag) - Number(a[0] === selectedTag) ||
        b[1].length - a[1].length ||
        a[0].localeCompare(b[0]),
    )
    .slice(0, 8);
  for (const [label, ids] of hubs) {
    const id = `tag:${label}`;
    graph.nodes.push({ kind: 'tag', id, label, count: ids.length });
    for (const userId of ids) graph.edges.push({ source: id, target: `user:${userId}`, type: 'TAGGED', label });
  }
  return graph;
}

export function arenaPersonAnnotation(
  user: ArenaPerson,
  index: number,
  metric: ArenaPeopleMetric,
): GraphNodeAnnotation {
  const rank = index + 1;
  if (metric === 'gems') {
    const stats = arenaPeopleStats(user.counts, metric).map(({ kind, count }) => ({
      kind,
      value: count?.toLocaleString('en-US') ?? '…',
    }));
    return {
      rank,
      title: user.name || user.id.slice(0, 8),
      stats,
      metric: stats.map(({ kind, value }) => `${value} ${kind}`).join(', '),
    };
  }
  const kind = metric === 'popular' ? 'followers' : metric;
  const labels = { followers: 'followers', posts: 'posts', replies: 'replies written', tags: 'tags applied' };
  const value = kind === 'active' || kind === 'newest' ? undefined : user.counts?.[kind];
  return {
    rank,
    title: user.name || user.id.slice(0, 8),
    stats: [
      {
        kind: kind === 'newest' ? 'time' : kind,
        value:
          kind === 'active'
            ? 'Most active'
            : kind === 'newest'
              ? 'Most recent'
              : (value?.toLocaleString('en-US') ?? '…'),
      },
    ],
    metric:
      kind === 'active'
        ? 'Most active'
        : kind === 'newest'
          ? 'Most recent'
          : `${value?.toLocaleString('en-US') ?? '…'} ${labels[kind]}`,
  };
}
