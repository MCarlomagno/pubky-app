'use client';

import { useState } from 'react';
import { StreamUserController } from '@/controllers/stream/users/users';
import { UserController } from '@/controllers/user/user';
import { useLocalFirstQuery } from '@/hooks/useLocalFirstQuery/useLocalFirstQuery';
import { type ArenaIdea, getArenaPopularityScore } from '@/libs/arena/arena';

/** Reuse cached follower counts; only engaged authors need a lookup. */
export function useArenaGemAuthors(ideas: ArenaIdea[], enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const idsKey = JSON.stringify(
    enabled
      ? [...new Set(ideas.filter((idea) => getArenaPopularityScore(idea) > 0).map((idea) => idea.author))].sort()
      : [],
  );
  const userIds: string[] = JSON.parse(idsKey);
  const active = enabled && userIds.length > 0;
  const counts = useLocalFirstQuery({
    enabled: active,
    deps: [idsKey, attempt],
    queryFn: async () => {
      const cached = await UserController.getManyCounts({ userIds });
      return userIds.every((id) => cached.has(id)) ? cached : null;
    },
    fetchFn: async () => {
      // Recheck before fetching: another ranking may have populated the cache meanwhile.
      const cached = await UserController.getManyCounts({ userIds });
      const missing = userIds.filter((id) => !cached.has(id));
      // Reuse the existing bulk user loader, including Nexus's 100-user batch limit.
      if (missing.length) await StreamUserController.fetchUsers({ userIds: missing });
    },
  });
  return {
    ideas: enabled
      ? ideas.map((idea) => ({ ...idea, authorFollowers: counts.data?.get(idea.author)?.followers }))
      : ideas,
    loading: active && counts.isLoading,
    error: active && !counts.isLoading && !counts.data,
    retry: () => setAttempt((value) => value + 1),
  };
}
