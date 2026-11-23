'use client';

import { type ReactNode, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Radio } from 'lucide-react';
import { Badge } from '@/atoms/Badge/Badge';
import { GRID_FEED_COLUMNS_CLASS } from '@/config/feed';
import { useArenaGemAuthors } from '@/hooks/useArenaGemAuthors/useArenaGemAuthors';
import { useArenaIdeas } from '@/hooks/useArenaIdeas/useArenaIdeas';
import { useArenaPeople } from '@/hooks/useArenaPeople/useArenaPeople';
import { useArenaSnapshot } from '@/hooks/useArenaSnapshot/useArenaSnapshot';
import { useBulkUserAvatars } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars';
import type { UserWithAvatar } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars.types';
import { useFollowUser } from '@/hooks/useFollowUser/useFollowUser';
import { useHotTags } from '@/hooks/useHotTags/useHotTags';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import { usePostDetails } from '@/hooks/usePostDetails/usePostDetails';
import type { UserStreamUser } from '@/hooks/useUserStream/useUserStream.types';
import type { ArenaMetric, RankedArenaIdea } from '@/libs/arena/arena';
import {
  ARENA_DASHBOARD_INFLUENTIAL_LIMIT,
  ARENA_DASHBOARD_POST_LIMITS,
  ARENA_DASHBOARD_PRESETS,
  ARENA_DASHBOARD_TOPICS_LIMIT,
  type ArenaDashboardPostRanking,
  type ArenaSnapshotTimeframe,
  getArenaSnapshotTimeframes,
  selectArenaDashboardPosts,
  selectArenaRelatedTopics,
} from '@/libs/arena/dashboard';
import { ARENA_REACH_OPTIONS, type ArenaReach } from '@/libs/arena/reach';
import { getArenaTabUrl, getArenaUrl } from '@/libs/arena/url';
import { cn } from '@/libs/utils/utils';
import { ArenaPeopleGraphSkeleton } from '@/organisms/ArenaPeopleGraphSkeleton/ArenaPeopleGraphSkeleton';
import { VisualTimelinePosts } from '@/organisms/Timeline/Feed/TimelineFeed/VisualTimelinePosts';
import { VisualTimelinePostsSkeleton } from '@/organisms/Timeline/Feed/TimelineFeed/VisualTimelinePosts.skeleton';
import { UserListItem } from '@/organisms/UserListItem/UserListItem';
import { useAuthStore } from '@/stores/auth/auth.store';
import { REACH } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import {
  ArenaDashboardPeopleSkeleton,
  ArenaDashboardPostsSkeleton,
  ArenaDashboardTopicsSkeleton,
  ArenaSummaryPostSkeleton,
} from './ArenaDashboard.skeleton';
import {
  ArenaDashboardCard as DashboardCard,
  ArenaDashboardCardState as CardState,
  ArenaDashboardRow,
} from './ArenaDashboardCard';
import { ArenaDashboardPeopleGraph } from './ArenaDashboardPeopleGraph';
import { ArenaDashboardVisuals } from './ArenaDashboardVisuals';
import { type ArenaEmptyFilters, ArenaEmptyState } from './ArenaEmptyState';
import { ArenaPostCard } from './ArenaPostCard';
import { ArenaPostDialog } from './ArenaPostDialog';
import { ArenaRankedTag } from './ArenaRankedTag';
import { type ArenaPostCoverage, ArenaSummaryCards } from './ArenaSummaryCards';
import { useArenaPostImages } from './useArenaPostImages';

function PeopleRows({ users, loading = false }: { users: UserStreamUser[]; loading?: boolean }) {
  const currentUserPubky = useAuthStore((state) => state.currentUserPubky);
  const { toggleFollow, isUserLoading } = useFollowUser();
  return (
    <ol className="divide-y divide-border/50">
      {users.slice(0, ARENA_DASHBOARD_INFLUENTIAL_LIMIT).map((user, index) => (
        <li key={user.id} className="py-2.5 first:pt-0 last:pb-0">
          <UserListItem
            user={user}
            variant="full"
            showTags={false}
            className="[&_[data-slot=user-stat-label]]:text-xs [&_[data-slot=user-stat-label]]:tracking-normal [&_[data-slot=user-stat-label]]:normal-case [&_[data-slot=user-stats]]:text-right [&_[data-slot=user-stats]]:tabular-nums [&_[data-slot=user-stats]>div]:w-12 [&_[data-slot=user-stats]>div]:items-end"
            statsDisplay="activity"
            avatarBadge={
              <span
                className="rounded-sm bg-background px-0.5 text-xs leading-4 font-bold text-brand"
                aria-label={`Rank ${index + 1}`}
              >
                #{index + 1}
              </span>
            }
            isCurrentUser={currentUserPubky === user.id}
            isLoading={isUserLoading(user.id)}
            isStatusLoading={loading}
            onFollowClick={toggleFollow}
          />
        </li>
      ))}
    </ol>
  );
}

/** Read post copy through the normal local-first and moderation path. */
function SummaryPost({
  candidate,
  metric,
  user,
  onOpen,
  previewLines,
}: {
  candidate: RankedArenaIdea;
  metric: ArenaMetric;
  user?: UserWithAvatar;
  onOpen: (idea: RankedArenaIdea) => void;
  previewLines?: number;
}) {
  const { postDetails, isLoading } = usePostDetails(candidate.id);
  const { ideas, loading } = useArenaIdeas([candidate.id]);
  const local = ideas[0];
  const images = useArenaPostImages(local && !postDetails?.is_blurred ? [local] : []);
  if (isLoading || loading)
    return (
      <div role="status" aria-label="Loading post" aria-busy="true">
        <ArenaSummaryPostSkeleton
          variant={previewLines === 8 ? 'full' : candidate.kind === 'long' ? 'article' : 'compact'}
        />
      </div>
    );
  if (!postDetails || !local) return <p className="text-sm text-muted-foreground">Post unavailable.</p>;
  const idea = {
    ...local,
    rank: candidate.rank,
    score: candidate.score,
    tags: candidate.tags,
    replies: candidate.replies,
    reposts: candidate.reposts,
  };
  return (
    <ArenaPostCard
      idea={idea}
      user={user}
      image={postDetails.is_blurred ? undefined : images.get(candidate.id)}
      metric={metric}
      presentation="summary"
      previewLines={previewLines}
      onOpen={() => onOpen(idea)}
    />
  );
}

function PostRankingCard({
  title,
  cardKey,
  timeframe,
  reach,
  topic,
  emptyState,
}: {
  title: string;
  cardKey: ArenaDashboardPostRanking;
  timeframe: ArenaSnapshotTimeframe;
  reach: ArenaReach;
  topic: string | null;
  emptyState: ReactNode;
}) {
  const effectiveReach = cardKey === 'gems' ? REACH.ALL : reach;
  const snapshot = useArenaSnapshot(timeframe, effectiveReach, topic);
  const { isMuted } = useMutedUsers();
  const gemAuthors = useArenaGemAuthors(
    cardKey === 'gems' ? (snapshot.data?.ideas ?? []).filter((idea) => !isMuted(idea.author)) : [],
    cardKey === 'gems' && !snapshot.loading && !snapshot.error,
  );
  const posts = selectArenaDashboardPosts(
    cardKey === 'gems' ? gemAuthors.ideas : (snapshot.data?.ideas ?? []),
    isMuted,
    cardKey,
  );
  const { usersMap } = useBulkUserAvatars(cardKey === 'images' ? [] : posts.map((idea) => idea.author));
  const [selected, setSelected] = useState<RankedArenaIdea>();
  const [openedAt] = useState(Date.now);
  return (
    <>
      <DashboardCard
        title={title}
        titleContent={
          cardKey === 'gems' ? (
            <span>
              Undiscovered<span className="hidden sm:inline"> gems</span>
            </span>
          ) : undefined
        }
        info={
          cardKey === 'popular' ? (
            <p>
              The post with the highest popularity score ranks first. Replies add 4 points, Reposts 3, Each unique tag
              1.
            </p>
          ) : cardKey === 'gems' ? (
            <>
              <p>Posts by people with fewer than 10 followers, with at least one tag, reply or repost.</p>
              <p className="text-muted-foreground">Ranked by popularity across everyone.</p>
            </>
          ) : (
            <p>
              {cardKey === 'articles'
                ? 'Articles from the selected period, ranked by popularity score.'
                : 'Image posts from the selected period, ranked by popularity score.'}
            </p>
          )
        }
        preset={{ ...ARENA_DASHBOARD_PRESETS[cardKey], timeframe, reach: effectiveReach, topic }}
        linkLabel={cardKey === 'popular' ? 'Popular content' : 'See more'}
        headerAction={
          cardKey === 'gems' ? (
            <Badge variant="secondary" className="h-8 gap-2 rounded-full border-0 bg-transparent px-3 text-sm">
              <Radio aria-hidden="true" /> Everyone
            </Badge>
          ) : undefined
        }
      >
        <CardState
          timeframe={timeframe}
          loading={snapshot.loading || gemAuthors.loading}
          error={snapshot.error || gemAuthors.error}
          empty={!posts.length}
          emptyState={emptyState}
          retry={() => {
            snapshot.retry();
            gemAuthors.retry();
          }}
          loadingFallback={
            cardKey === 'images' ? (
              <div role="status" aria-label="Loading hot images" aria-busy="true">
                <VisualTimelinePostsSkeleton compact />
              </div>
            ) : (
              <ArenaDashboardPostsSkeleton
                count={ARENA_DASHBOARD_POST_LIMITS[cardKey]}
                variant={cardKey === 'popular' ? 'full' : cardKey === 'articles' ? 'article' : 'compact'}
              />
            )
          }
        >
          {cardKey === 'images' ? (
            <VisualTimelinePosts
              postIds={posts.map((post) => post.id)}
              loading={false}
              loadingMore={false}
              error={null}
              hasMore={false}
              loadMore={snapshot.retry}
              showEndMessage={false}
              maxRows={4}
              compact
              openImagesInLightbox
              emptyState={emptyState}
              onPostClick={(postId) => setSelected(posts.find((post) => post.id === postId))}
            />
          ) : (
            <ol className="space-y-3">
              {posts.map((idea) => (
                <li key={idea.id}>
                  <SummaryPost
                    candidate={idea}
                    metric={ARENA_DASHBOARD_PRESETS[cardKey].metric}
                    user={usersMap.get(idea.author)}
                    onOpen={setSelected}
                    previewLines={cardKey === 'popular' ? 8 : undefined}
                  />
                </li>
              ))}
            </ol>
          )}
        </CardState>
      </DashboardCard>
      {selected && (
        <ArenaPostDialog
          idea={selected}
          open
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
          postWindow={{ timeframe, now: snapshot.data?.generatedAt ?? openedAt }}
        />
      )}
    </>
  );
}

export function ArenaDashboard({
  timeframe = TIMEFRAME.THIS_MONTH,
  reach = REACH.ALL,
  topic = null,
  coverage,
  onCoverageChange,
}: {
  timeframe?: ArenaSnapshotTimeframe;
  reach?: ArenaReach;
  topic?: string | null;
  coverage?: ArenaPostCoverage;
  onCoverageChange?: (coverage: ArenaPostCoverage) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  function changeFilters(changes: Partial<ArenaEmptyFilters>) {
    const params = new URLSearchParams(searchParams.toString());
    if (changes.reach !== undefined) params.set('reach', changes.reach);
    if (changes.timeframe !== undefined) params.set('timeframe', changes.timeframe);
    if (changes.topic !== undefined) params.set('tag', changes.topic ?? '');
    if (changes.topic === null && timeframe === TIMEFRAME.ALL_TIME) params.set('timeframe', TIMEFRAME.THIS_MONTH);
    router.push(getArenaTabUrl('dashboard', params), { scroll: false });
  }
  function renderEmptyState(message: string, overrides: Partial<ArenaEmptyFilters> = {}) {
    return (
      <ArenaEmptyState
        message={message}
        filters={{ reach, timeframe, topic, ...overrides }}
        availableTimeframes={getArenaSnapshotTimeframes(topic)}
        onChange={changeFilters}
        className="px-6 py-4 text-center"
      />
    );
  }
  const topics = useHotTags({
    timeframe,
    reach: ARENA_REACH_OPTIONS.find((option) => option.value === reach)?.hotReach,
    limit: ARENA_DASHBOARD_TOPICS_LIMIT,
  });
  const influential = useArenaPeople({
    timeframe,
    reach,
    topic,
    metric: 'active',
    includeRelationships: true,
  });
  const followed = useArenaPeople({
    timeframe: TIMEFRAME.ALL_TIME,
    reach,
    topic,
    metric: 'popular',
    includeRelationships: true,
  });
  const { isMuted } = useMutedUsers();
  const snapshot = useArenaSnapshot(timeframe, reach, topic);
  const related = topic && snapshot.data ? selectArenaRelatedTopics(snapshot.data, topic, isMuted) : null;
  const displayedTopics = topic ? (related ?? []) : topics.rawTags;
  const topicPrefix = topic ? `${topic} ` : '';
  const peopleScope = {
    [REACH.ALL]: `${topicPrefix}people`,
    [REACH.FRIENDS]: `${topicPrefix}friends`,
    [REACH.FOLLOWING]: `${topicPrefix}people I follow`,
    [REACH.NETWORK]: topic ? `${topicPrefix}people in my network` : 'in my network',
  }[reach];
  return (
    <>
      <div
        data-arena-dashboard
        className={cn('grid w-full items-stretch divide-y divide-border/50 py-6', GRID_FEED_COLUMNS_CLASS)}
      >
        <ArenaSummaryCards
          isMuted={isMuted}
          timeframe={timeframe}
          reach={reach}
          topic={topic}
          coverage={coverage}
          onCoverageChange={onCoverageChange}
        />
        <ArenaDashboardRow>
          <DashboardCard
            title={topic ? 'Related topics' : 'Hot topics'}
            linkLabel="See more"
            info={
              <p>
                {topic
                  ? 'Other tags used on posts with the selected tag, ranked by the number of posts they share.'
                  : 'Tags ranked by the number of tagged posts in the selected period.'}
              </p>
            }
            preset={{
              ...(topic ? { ...ARENA_DASHBOARD_PRESETS.popular, view: 'graph' } : ARENA_DASHBOARD_PRESETS.topics),
              timeframe,
              reach,
              topic,
            }}
          >
            <CardState
              timeframe={timeframe}
              loading={topic ? snapshot.loading : topics.isLoading}
              error={topic ? snapshot.error || Boolean(snapshot.data && related === null) : Boolean(topics.error)}
              empty={!displayedTopics.length}
              emptyState={renderEmptyState(topic ? 'No related topics found.' : 'No topics found for these filters.')}
              retry={topic ? snapshot.retry : () => void topics.refetch()}
              loadingFallback={<ArenaDashboardTopicsSkeleton />}
            >
              <ol className="space-y-3 py-1" data-arena-topic-columns>
                {displayedTopics.slice(0, ARENA_DASHBOARD_TOPICS_LIMIT).map((tag, index) => (
                  <li key={tag.label} aria-label={`Rank ${index + 1}: ${tag.label}`}>
                    <ArenaRankedTag
                      label={tag.label}
                      count={tag.tagged_count}
                      rank={index + 1}
                      onClick={() =>
                        router.push(
                          getArenaUrl({
                            ...ARENA_DASHBOARD_PRESETS.popular,
                            timeframe,
                            reach,
                            topic: tag.label,
                          }),
                        )
                      }
                    />
                  </li>
                ))}
              </ol>
            </CardState>
          </DashboardCard>
          <DashboardCard
            title={`Active ${peopleScope}`}
            info={
              <>
                <p>Ranked by posts written, tags added and new followers during the selected period.</p>
                <p className="text-muted-foreground">The Tags and Posts totals shown are all time.</p>
              </>
            }
            preset={{ ...ARENA_DASHBOARD_PRESETS.influential, timeframe, reach, topic }}
            linkLabel="See more"
          >
            <CardState
              timeframe={timeframe}
              loading={influential.loading}
              error={Boolean(influential.error)}
              empty={!influential.users.length}
              emptyState={renderEmptyState('No active people found for these filters.')}
              retry={influential.retry}
              loadingFallback={<ArenaDashboardPeopleSkeleton />}
            >
              <PeopleRows users={influential.users} loading={influential.loading} />
            </CardState>
          </DashboardCard>
          <PostRankingCard
            title="Most popular post"
            cardKey="popular"
            timeframe={timeframe}
            reach={reach}
            topic={topic}
            emptyState={renderEmptyState('No posts found for these filters.')}
          />
        </ArenaDashboardRow>
        <ArenaDashboardRow>
          <ArenaDashboardVisuals
            timeframe={timeframe}
            reach={reach}
            topic={topic}
            emptyState={renderEmptyState('No conversations found for these filters.')}
          />
          <DashboardCard
            title={`Popular ${peopleScope}`}
            info={<p>Ranked by total followers, across all time.</p>}
            preset={{ ...ARENA_DASHBOARD_PRESETS.followed, view: 'graph', reach, topic }}
            contentClassName="px-0"
            allTime
          >
            <CardState
              loading={followed.loading}
              error={Boolean(followed.error)}
              empty={!followed.users.length}
              emptyState={renderEmptyState('No people found for these filters.', { timeframe: TIMEFRAME.ALL_TIME })}
              retry={followed.retry}
              loadingFallback={<ArenaPeopleGraphSkeleton />}
            >
              <ArenaDashboardPeopleGraph users={followed.users} reach={reach} topic={topic} />
            </CardState>
          </DashboardCard>
        </ArenaDashboardRow>
        <ArenaDashboardRow>
          <PostRankingCard
            title="Undiscovered gems"
            cardKey="gems"
            timeframe={timeframe}
            reach={reach}
            topic={topic}
            emptyState={renderEmptyState('No undiscovered gems found for these filters.', { reach: REACH.ALL })}
          />
          <PostRankingCard
            title="Popular articles"
            cardKey="articles"
            timeframe={timeframe}
            reach={reach}
            topic={topic}
            emptyState={renderEmptyState('No articles found for these filters.')}
          />
          <PostRankingCard
            title="Hot images"
            cardKey="images"
            timeframe={timeframe}
            reach={reach}
            topic={topic}
            emptyState={renderEmptyState('No images found for these filters.')}
          />
        </ArenaDashboardRow>
      </div>
    </>
  );
}
