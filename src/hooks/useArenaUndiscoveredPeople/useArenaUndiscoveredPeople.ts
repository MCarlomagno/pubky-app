'use client';

import { useEffect, useState } from 'react';
import { FileController } from '@/controllers/file/file';
import { StreamUserController } from '@/controllers/stream/users/users';
import { UserController } from '@/controllers/user/user';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useArenaProfileTag } from '@/hooks/useArenaProfileTag/useArenaProfileTag';
import { useLocalFirstQuery } from '@/hooks/useLocalFirstQuery/useLocalFirstQuery';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import { useStreamPagination } from '@/hooks/useStreamPagination/useStreamPagination';
import {
  ARENA_GEMS_FOLLOWER_LIMIT,
  ARENA_TIMEFRAME_PAGE_SIZE,
  filterArenaIdeasByTimeframe,
  getArenaCandidateStreamId,
  shouldLoadMoreArenaTimeframe,
} from '@/libs/arena/arena';
import { ARENA_PEOPLE_LIMIT, type ArenaPerson, getArenaUndiscoveredCandidates } from '@/libs/arena/people';
import { isUserDeleted } from '@/libs/utils/utils';
import { CONTENT, type ReachType } from '@/stores/home/home.types';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';

export function useArenaUndiscoveredPeople({
  timeframe,
  now,
  reach,
  topic,
}: {
  timeframe: TimeframeType;
  now: number;
  reach: ReachType;
  topic: string | null;
}) {
  const stream = useStreamPagination({
    // People topics filter profiles, rather than tags on their posts.
    streamId: getArenaCandidateStreamId(null, 'newest', timeframe, CONTENT.ALL, reach),
    limit: ARENA_TIMEFRAME_PAGE_SIZE,
    includeMuted: true,
  });
  const { ideas, loading: readingIdeas, error: ideasError } = useArenaIdeas(stream.postIds, { includeMuted: true });
  const { isMuted } = useMutedUsers();
  const profileTag = useArenaProfileTag(topic);
  const sourceError = stream.error || ideasError || profileTag.error;
  const needsMore =
    !profileTag.loading &&
    (topic === null || Boolean(profileTag.matchingIds?.size)) &&
    (timeframe === TIMEFRAME.ALL_TIME || ideas.length === 0 || shouldLoadMoreArenaTimeframe(ideas, timeframe, now));
  const { loading, loadingMore, hasMore, loadMore } = stream;
  useEffect(() => {
    if (!loading && !loadingMore && !readingIdeas && !sourceError && hasMore && needsMore) void loadMore();
  }, [loading, loadingMore, readingIdeas, sourceError, hasMore, needsMore, loadMore]);

  // Combined scores require the entire period, even if ten eligible people were already found.
  const scanning = loading || loadingMore || readingIdeas || profileTag.loading || (hasMore && needsMore);
  const candidates = getArenaUndiscoveredCandidates(
    filterArenaIdeasByTimeframe(ideas, timeframe, now).filter(
      (idea) => !isMuted(idea.author) && (topic === null || profileTag.matchingIds?.has(idea.author)),
    ),
  );
  const idsKey = JSON.stringify(scanning || sourceError ? [] : candidates.map(({ id }) => id).sort());
  const userIds: string[] = JSON.parse(idsKey);
  const [attempt, setAttempt] = useState(0);
  const [failedProfiles, setFailedProfiles] = useState(() => new Set<string>());
  const profileQueryKey = JSON.stringify([idsKey, attempt]);
  const recordProfileFailure = (failed: boolean) =>
    setFailedProfiles((previous) => {
      const next = new Set(previous);
      if (failed) next.add(profileQueryKey);
      else next.delete(profileQueryKey);
      return next;
    });
  const readProfiles = async () => {
    const [details, counts] = await Promise.all([
      UserController.getManyDetails({ userIds }),
      UserController.getManyCounts({ userIds }),
    ]);
    return userIds.every((id) => details.has(id) && (isUserDeleted(details.get(id)) || counts.has(id)))
      ? { details, counts }
      : null;
  };
  const profiles = useLocalFirstQuery({
    enabled: userIds.length > 0,
    deps: [idsKey, attempt],
    queryFn: readProfiles,
    fetchFn: async () => {
      try {
        const [details, counts] = await Promise.all([
          UserController.getManyDetails({ userIds }),
          UserController.getManyCounts({ userIds }),
        ]);
        const missing = userIds.filter(
          (id) => !details.has(id) || (!isUserDeleted(details.get(id)) && !counts.has(id)),
        );
        // The existing bulk loader batches at Nexus's limit and persists the local entities.
        if (missing.length) await StreamUserController.fetchUsers({ userIds: missing });
        // Persistence can finish before the reactive read catches up. Only report
        // an error when profiles are actually missing after the fetch settles.
        recordProfileFailure(!(await readProfiles()));
      } catch (error) {
        recordProfileFailure(true);
        throw error;
      }
    },
  });
  const profileError =
    userIds.length > 0 && !profiles.data && failedProfiles.has(profileQueryKey) ? 'Could not load people.' : null;
  const error = sourceError || profileError;
  const users: ArenaPerson[] = [];
  if (!scanning && !error && profiles.data) {
    for (const candidate of candidates) {
      const profile = profiles.data.details.get(candidate.id);
      const counts = profiles.data.counts.get(candidate.id);
      if (
        !profile ||
        isUserDeleted(profile) ||
        !counts ||
        !Number.isFinite(counts.followers) ||
        counts.followers < 0 ||
        counts.followers >= ARENA_GEMS_FOLLOWER_LIMIT
      )
        continue;
      users.push({
        id: candidate.id,
        name: profile.name,
        bio: profile.bio,
        image: profile.image,
        avatarUrl: profile.image ? FileController.getAvatarUrl(candidate.id) : null,
        status: profile.status,
        counts: {
          posts: counts.posts,
          tags: counts.tagged,
          replies: counts.replies,
          followers: counts.followers,
          following: counts.following,
        },
        discovery: { posts: candidate.posts, score: candidate.score },
      });
      if (users.length === ARENA_PEOPLE_LIMIT) break;
    }
  }
  return {
    users,
    loading: !error && (scanning || (userIds.length > 0 && !profiles.data)),
    error,
    retry: () => {
      setAttempt((value) => value + 1);
      profileTag.retry();
      void stream.refresh();
    },
  };
}
