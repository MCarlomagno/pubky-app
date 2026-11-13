'use client';

import { useEffect, useRef, useState } from 'react';
import { TagCacheController } from '@/controllers/tag/tag-cache';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useLocalFirstQuery } from '@/hooks/useLocalFirstQuery/useLocalFirstQuery';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import { useStreamPagination } from '@/hooks/useStreamPagination/useStreamPagination';
import {
  ARENA_TIMEFRAME_PAGE_SIZE,
  filterArenaIdeasByTimeframe,
  getArenaCandidateStreamId,
  shouldLoadMoreArenaTimeframe,
} from '@/libs/arena/arena';
import { hasCompleteArenaTags, rankArenaUndiscoveredTags } from '@/libs/arena/tags';
import { getTagCursor } from '@/models/shared/tag/tag.utils';
import type { NexusTag } from '@/services/nexus/nexus.types';
import { useAuthStore } from '@/stores/auth/auth.store';
import { CONTENT, type ReachType } from '@/stores/home/home.types';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';

/** Mounted only for Undiscovered + Tags. Other rankings never start this scan. */
export function useArenaUndiscoveredTags({
  timeframe,
  now,
  reach,
}: {
  timeframe: TimeframeType;
  now: number;
  reach: ReachType;
}) {
  const viewerId = useAuthStore((state) => state.currentUserPubky);
  const stream = useStreamPagination({
    streamId: getArenaCandidateStreamId(null, 'newest', timeframe, CONTENT.ALL, reach),
    limit: ARENA_TIMEFRAME_PAGE_SIZE,
    includeMuted: true,
  });
  const { ideas, loading: readingIdeas, error: ideasError } = useArenaIdeas(stream.postIds, { includeMuted: true });
  const { isMuted } = useMutedUsers();
  const sourceError = stream.error || ideasError;
  const needsMore =
    timeframe === TIMEFRAME.ALL_TIME || ideas.length === 0 || shouldLoadMoreArenaTimeframe(ideas, timeframe, now);
  const { loading, loadingMore, hasMore, loadMore } = stream;
  useEffect(() => {
    if (!loading && !loadingMore && !readingIdeas && !sourceError && hasMore && needsMore) void loadMore();
  }, [loading, loadingMore, readingIdeas, sourceError, hasMore, needsMore, loadMore]);

  // A third occurrence anywhere in the selected window makes a tag ineligible.
  const scanning = loading || loadingMore || readingIdeas || (hasMore && needsMore);
  const posts = filterArenaIdeasByTimeframe(ideas, timeframe, now).filter(
    (post) => !isMuted(post.author) && post.tags > 0,
  );
  const idsKey = JSON.stringify(
    scanning || sourceError
      ? []
      : [...new Map(posts.map((post) => [post.id, post.tags])).entries()].sort(([a], [b]) => a.localeCompare(b)),
  );
  const entries: [string, number][] = JSON.parse(idsKey);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const queryKey = JSON.stringify([reach, timeframe, viewerId, idsKey, attempt]);
  const active = useRef<string | null>(null);
  useEffect(() => {
    active.current = queryKey;
    return () => {
      active.current = null;
    };
  }, [queryKey]);

  const readTags = async () => {
    const rows = await Promise.all(
      entries.map(async ([id, count]) => {
        const record = await TagCacheController.get({ kind: 'post', id });
        return hasCompleteArenaTags(record, count) ? ([id, record!.tags] as const) : null;
      }),
    );
    return rows.every((row) => row !== null) ? new Map<string, NexusTag[]>(rows) : null;
  };
  const tags = useLocalFirstQuery({
    enabled: entries.length > 0,
    deps: [queryKey],
    queryFn: readTags,
    fetchFn: async () => {
      let index = 0;
      let incomplete = false;
      const worker = async () => {
        while (active.current === queryKey && index < entries.length) {
          const [id, count] = entries[index++];
          const request = { kind: 'post' as const, id, viewerId: viewerId ?? undefined };
          let record = await TagCacheController.get(request);
          if (hasCompleteArenaTags(record, count)) continue;
          if (active.current !== queryKey) return;
          await TagCacheController.getOrFetch(request);
          record = await TagCacheController.get(request);
          while (active.current === queryKey && !hasCompleteArenaTags(record, count)) {
            const cursor = getTagCursor(record);
            await TagCacheController.getOrFetchNext(request);
            record = await TagCacheController.get(request);
            if (getTagCursor(record) <= cursor) break;
          }
          if (!hasCompleteArenaTags(record, count)) incomplete = true;
        }
      };
      // Reuse cached previews; expand only missing labels, at most four posts at once.
      const outcomes = await Promise.allSettled(Array.from({ length: Math.min(4, entries.length) }, worker));
      if (active.current === queryKey) {
        setFailed(incomplete || outcomes.some((outcome) => outcome.status === 'rejected') ? queryKey : null);
      }
    },
  });
  const error =
    sourceError || (entries.length > 0 && !tags.data && failed === queryKey ? 'Could not load tags.' : null);
  return {
    topics: !scanning && !error && tags.data ? rankArenaUndiscoveredTags(posts, tags.data) : [],
    loading: !error && (scanning || (entries.length > 0 && !tags.data)),
    error,
    retry: () => {
      setAttempt((value) => value + 1);
      void stream.refresh();
    },
  };
}
