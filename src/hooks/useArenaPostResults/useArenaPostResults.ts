import { useEffect } from 'react';
import { useArenaGemAuthors } from '@/hooks/useArenaGemAuthors/useArenaGemAuthors';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import { useStreamPagination } from '@/hooks/useStreamPagination/useStreamPagination';
import {
  ARENA_PAGE_SIZE,
  ARENA_TIMEFRAME_PAGE_SIZE,
  ARENA_VISIBLE_IDEAS,
  type ArenaMetric,
  type ArenaTopicFilter,
  filterArenaIdeasByContent,
  filterArenaIdeasByTimeframe,
  getArenaCandidateStreamId,
  rankArenaIdeasForTimeframe,
  shouldLoadMoreArenaCandidates,
} from '@/libs/arena/arena';
import type { ContentType, ReachType } from '@/stores/home/home.types';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';

/** Candidate loading and ranking shared by Arena's floor, list and graph. */
export function useArenaPostResults({
  topic,
  metric,
  postWindow,
  content,
  reach,
  showMuted,
}: {
  topic: ArenaTopicFilter;
  metric: ArenaMetric;
  postWindow: { timeframe: TimeframeType; now: number };
  content: ContentType;
  reach: ReachType;
  showMuted: boolean;
}) {
  const { isMuted } = useMutedUsers();
  const streamId = getArenaCandidateStreamId(topic, metric, postWindow.timeframe, content, reach);
  const isBoundedTimeframe = postWindow.timeframe !== TIMEFRAME.ALL_TIME;
  const stream = useStreamPagination({
    streamId,
    limit: isBoundedTimeframe ? ARENA_TIMEFRAME_PAGE_SIZE : ARENA_PAGE_SIZE,
    initialLimit: ARENA_VISIBLE_IDEAS,
    includeMuted: true,
  });
  const { hasMore, loadMore, loading, loadingMore, postIds } = stream;
  // Retain muted candidates locally so the empty state can explain why posts are hidden.
  const { ideas, loading: readingIdeas, error } = useArenaIdeas(stream.postIds, { includeMuted: true });
  const matchingIdeas = filterArenaIdeasByContent(ideas, content);
  const gemAuthors = useArenaGemAuthors(
    filterArenaIdeasByTimeframe(matchingIdeas, postWindow.timeframe, postWindow.now),
    metric === 'gems',
  );
  const rankingError = error || (gemAuthors.error ? 'Could not load follower counts.' : null);
  const allRanked = rankArenaIdeasForTimeframe(gemAuthors.ideas, metric, postWindow.timeframe, postWindow.now);
  const hiddenByMute = allRanked.some((idea) => isMuted(idea.author));
  const ranked = showMuted
    ? allRanked
    : allRanked.filter((idea) => !isMuted(idea.author)).map((idea, index) => ({ ...idea, rank: index + 1 }));
  const needsMoreCandidates =
    postIds.length > 0 &&
    (isBoundedTimeframe
      ? ideas.length === 0 || shouldLoadMoreArenaCandidates(ideas, postWindow.timeframe, postWindow.now, content)
      : ranked.length < ARENA_PAGE_SIZE);
  // Show the first contenders promptly and keep them mounted while later pages refine the ranking.
  const updatingCandidates =
    !stream.error &&
    !rankingError &&
    (loadingMore || readingIdeas || gemAuthors.loading || (hasMore && needsMoreCandidates));
  const preparingCandidates = !stream.error && !rankingError && (loading || (!ranked.length && updatingCandidates));
  useEffect(() => {
    if (!loading && !loadingMore && !readingIdeas && !stream.error && !error && hasMore && needsMoreCandidates) {
      void loadMore();
    }
  }, [error, hasMore, loadMore, loading, loadingMore, needsMoreCandidates, readingIdeas, stream.error]);
  return {
    ranked,
    hiddenByMute,
    preparingCandidates,
    streamError: stream.error,
    error: rankingError,
    refresh: () => {
      gemAuthors.retry();
      return stream.refresh();
    },
  };
}
