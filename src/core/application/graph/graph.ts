import type { GraphFriendships, NexusGraph } from '@/libs/graph/graph.types';
import { type GraphPathParams, NexusGraphService } from '@/services/nexus/graph/graph';
import { NexusUserService } from '@/services/nexus/user/user';

export class GraphApplication {
  /** Check only visible pairs, in small batches; never load friends outside the ranking. */
  static async fetchFriendships(userIds: string[], signal?: AbortSignal): Promise<GraphFriendships> {
    const ids = [...new Set(userIds)].sort();
    const candidates = ids.flatMap((id, index) => ids.slice(index + 1).map((other): [string, string] => [id, other]));
    const result: GraphFriendships = { pairs: [], incomplete: false };
    for (let offset = 0; offset < candidates.length; offset += 4) {
      if (signal?.aborted) return { ...result, incomplete: true };
      const batch = candidates.slice(offset, offset + 4);
      const relationships = await Promise.allSettled(
        batch.map(([user_id, viewer_id]) => NexusUserService.relationship({ user_id, viewer_id })),
      );
      relationships.forEach((relationship, index) => {
        if (relationship.status === 'rejected') result.incomplete = true;
        else if (relationship.value.following === true && relationship.value.followed_by === true)
          result.pairs.push(batch[index]);
      });
    }
    return result;
  }

  static async fetchPath(params: GraphPathParams): Promise<NexusGraph> {
    return await NexusGraphService.path(params);
  }
}
