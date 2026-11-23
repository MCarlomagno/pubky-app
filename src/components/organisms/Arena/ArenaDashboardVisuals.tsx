'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { useArenaPostResults } from '@/hooks/useArenaPostResults/useArenaPostResults';
import { useHotTags } from '@/hooks/useHotTags/useHotTags';
import { useViewportObserver } from '@/hooks/useViewportObserver/useViewportObserver';
import { ARENA_TOPIC_LIMIT, type ArenaTopicFilter, type RankedArenaIdea } from '@/libs/arena/arena';
import {
  ARENA_DASHBOARD_PRESETS,
  ARENA_DASHBOARD_RANK_LIMIT,
  type ArenaSnapshotTimeframe,
} from '@/libs/arena/dashboard';
import { ARENA_REACH_OPTIONS, type ArenaReach } from '@/libs/arena/reach';
import { cn } from '@/libs/utils/utils';
import type { NexusHotTag } from '@/services/nexus/nexus.types';
import { CONTENT } from '@/stores/home/home.types';
import styles from './Arena.module.css';
import { ArenaDashboardCard, ArenaDashboardCardState } from './ArenaDashboardCard';
import { ArenaDashboardVisualsSkeleton } from './ArenaDashboardVisuals.skeleton';
import { ArenaFloor } from './ArenaFloor';
import { ArenaPostDialog } from './ArenaPostDialog';
import { ArenaStage } from './ArenaStage';

type VisualProps = {
  timeframe: ArenaSnapshotTimeframe;
  reach: ArenaReach;
  selectedTopic?: string | null;
  emptyState: ReactNode;
};

function ConversationFloor({
  ideas,
  topic,
  topics,
  postWindow,
}: {
  ideas: RankedArenaIdea[];
  topic: ArenaTopicFilter;
  topics: NexusHotTag[];
  postWindow: { timeframe: ArenaSnapshotTimeframe; now: number };
}) {
  const [selected, setSelected] = useState<RankedArenaIdea>();
  return (
    <>
      <ArenaStage compact topics={topics} topic={topic} isList={false} isGraph={false}>
        <ArenaFloor
          ideas={ideas}
          metric="replies"
          topic={topic}
          isList={false}
          renderLimit={ARENA_DASHBOARD_RANK_LIMIT}
          rotationKey={String(postWindow.now)}
          onSelect={(id) => setSelected(ideas.find((idea) => idea.id === id))}
        />
      </ArenaStage>
      {selected && (
        <ArenaPostDialog
          idea={selected}
          open
          onOpenChange={(open) => {
            if (!open) setSelected(undefined);
          }}
          postWindow={postWindow}
        />
      )}
    </>
  );
}

function MostDiscussed({
  timeframe,
  reach,
  topic,
  topics,
  emptyState,
}: VisualProps & {
  topic: ArenaTopicFilter;
  topics: NexusHotTag[];
}) {
  const [openedAt] = useState(Date.now);
  const postWindow = { timeframe, now: openedAt };
  // Use the same local-first tag stream and reply ranking as the full Arena.
  const results = useArenaPostResults({
    topic,
    metric: 'replies',
    postWindow,
    content: CONTENT.ALL,
    reach,
    showMuted: false,
  });
  return (
    <ArenaDashboardCardState
      timeframe={timeframe}
      loading={results.preparingCandidates}
      error={Boolean(results.error || results.streamError)}
      empty={!results.ranked.length}
      emptyState={emptyState}
      retry={() => void results.refresh()}
      loadingFallback={<ArenaDashboardVisualsSkeleton />}
    >
      <ConversationFloor
        ideas={results.ranked.slice(0, ARENA_DASHBOARD_RANK_LIMIT)}
        topic={topic}
        topics={topics}
        postWindow={postWindow}
      />
    </ArenaDashboardCardState>
  );
}

function MostDiscussedCard({ timeframe, reach, selectedTopic, emptyState }: VisualProps) {
  const topics = useHotTags({
    timeframe,
    reach: ARENA_REACH_OPTIONS.find((option) => option.value === reach)?.hotReach,
    limit: ARENA_TOPIC_LIMIT,
  });
  const topic = selectedTopic ?? null;
  return (
    <ArenaDashboardCard
      title="Conversation starters"
      info={<p>Posts from the selected period, ranked by how many replies they have.</p>}
      titleContent={topic ? `Conversation starters in #${topic}` : undefined}
      contentClassName="px-0"
      preset={{ ...ARENA_DASHBOARD_PRESETS.conversations, view: 'arena', topic, timeframe, reach }}
    >
      <div className={cn('h-135', styles.arena)}>
        <MostDiscussed
          key={JSON.stringify(topic)}
          timeframe={timeframe}
          reach={reach}
          topic={topic}
          topics={topics.rawTags}
          emptyState={emptyState}
        />
      </div>
    </ArenaDashboardCard>
  );
}

export function ArenaDashboardVisuals({
  timeframe,
  reach,
  topic,
  emptyState,
}: Omit<VisualProps, 'selectedTopic'> & { topic?: string | null }) {
  const { ref, isVisible } = useViewportObserver();
  const [activated, setActivated] = useState(false);
  useEffect(() => {
    if (isVisible) setActivated(true);
  }, [isVisible]);
  const ready = activated || isVisible;
  return (
    <div ref={ref} data-arena-dashboard-visuals className="min-w-0 xl:col-span-2">
      {ready ? (
        <MostDiscussedCard
          key={JSON.stringify([timeframe, reach, topic])}
          timeframe={timeframe}
          reach={reach}
          selectedTopic={topic}
          emptyState={emptyState}
        />
      ) : (
        <ArenaDashboardCard
          title="Conversation starters"
          info={<p>Posts from the selected period, ranked by how many replies they have.</p>}
          titleContent={topic ? `Conversation starters in #${topic}` : undefined}
          contentClassName="px-0"
          preset={{ ...ARENA_DASHBOARD_PRESETS.conversations, view: 'arena', timeframe, reach, topic: topic ?? null }}
        >
          <ArenaDashboardVisualsSkeleton />
        </ArenaDashboardCard>
      )}
    </div>
  );
}
