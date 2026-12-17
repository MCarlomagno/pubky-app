'use client';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import {
  Activity,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Gem,
  Layers,
  type LucideIcon,
  MessageCircle,
  Repeat,
  SlidersHorizontal,
  StickyNote,
  Tag as TagIcon,
  UsersRound,
} from 'lucide-react';
import { Button } from '@/atoms/Button/Button';
import { Card } from '@/atoms/Card/Card';
import { useArenaHistory } from '@/hooks/useArenaHistory/useArenaHistory';
import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';
import { useArenaPeople } from '@/hooks/useArenaPeople/useArenaPeople';
import { useArenaPostResults } from '@/hooks/useArenaPostResults/useArenaPostResults';
import { useArenaRecentPeople } from '@/hooks/useArenaRecentPeople/useArenaRecentPeople';
import { useArenaUndiscoveredPeople } from '@/hooks/useArenaUndiscoveredPeople/useArenaUndiscoveredPeople';
import { useArenaUndiscoveredTags } from '@/hooks/useArenaUndiscoveredTags/useArenaUndiscoveredTags';
import { useBulkUserAvatars } from '@/hooks/useBulkUserAvatars/useBulkUserAvatars';
import { useHotTags } from '@/hooks/useHotTags/useHotTags';
import { useIsMobile } from '@/hooks/useIsMobile/useIsMobile';
import { useMutedUsers } from '@/hooks/useMutedUsers/useMutedUsers';
import { useRequireAuth } from '@/hooks/useRequireAuth/useRequireAuth';
import { ARENA_TOPIC_LIMIT, type ArenaMetric, type ArenaTopicFilter } from '@/libs/arena/arena';
import { normalizeArenaFilters } from '@/libs/arena/filters';
import { ARENA_PEOPLE, type ArenaPeopleMetric } from '@/libs/arena/people';
import { ARENA_REACH_OPTIONS } from '@/libs/arena/reach';
import { scrollToArenaTarget } from '@/libs/arena/scrollToArenaTarget';
import type { ArenaTag } from '@/libs/arena/tags';
import type { GraphPosition } from '@/libs/graph/graph.types';
import { cn, formatPublicKey, generateRandomColor } from '@/libs/utils/utils';
import { AvatarGroup } from '@/molecules/AvatarGroup/AvatarGroup';
import { CONTENT_FILTER_OPTIONS } from '@/molecules/Filters/FilterContent/FilterContent.constants';
import { PostTag } from '@/molecules/PostTag/PostTag';
import { selectDisplayUserPubky } from '@/stores/auth/auth.selectors';
import { useAuthStore } from '@/stores/auth/auth.store';
import { CONTENT, type ContentType, REACH, type ReachType } from '@/stores/home/home.types';
import { useHotStore } from '@/stores/hot/hot.store';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';
import { ARENA_PLACEMENTS, getArenaPlacementStyle } from './Arena.constants';
import styles from './Arena.module.css';
import { ArenaAwardsSection } from './ArenaAwardsSection';
import { ArenaEmptyState } from './ArenaEmptyState';
import { ArenaFilterMenu } from './ArenaFilterMenu';
import { ArenaFloor, ArenaFloorSkeleton } from './ArenaFloor';
import { ArenaGraphLoading } from './ArenaGraphLoading';
import { ArenaMobileFilters } from './ArenaMobileFilters';
import { ArenaPeopleFloor } from './ArenaPeopleFloor';
import { ArenaPersonConversation } from './ArenaPersonConversation';
import { ArenaFullscreenLayer, ArenaPostDialog } from './ArenaPostDialog';
import { ARENA_REACH_MENU_OPTIONS, ArenaReachPicker } from './ArenaReachPicker';
import { ArenaResetButton } from './ArenaResetButton';
import { ArenaStage } from './ArenaStage';
import { ArenaStandings } from './ArenaStandings';
import { ArenaStat } from './ArenaStats';
import { ArenaTagPicker } from './ArenaTagPicker';
import { ARENA_TIMEFRAME_OPTIONS as WINDOWS, ArenaTimeframePicker } from './ArenaTimeframePicker';

const ArenaPostGraph = dynamic(() => import('./ArenaGraph').then((module) => module.ArenaPostGraph), {
  ssr: false,
  loading: () => <ArenaGraphLoading />,
});
const ArenaPeopleGraph = dynamic(() => import('./ArenaGraph').then((module) => module.ArenaPeopleGraph), {
  ssr: false,
  loading: () => <ArenaGraphLoading />,
});
const ArenaTagsGraph = dynamic(() => import('./ArenaGraph').then((module) => module.ArenaTagsGraph), {
  ssr: false,
  loading: () => <ArenaGraphLoading />,
});

const POST_CONTENT_OPTIONS = CONTENT_FILTER_OPTIONS.map(({ key, label, icon }) => ({
  value: key,
  label: key === CONTENT.ALL ? 'Content' : label,
  icon,
}));
const ARENA_TAGS = 'arena-tags';
const CONTENT_OPTIONS: { value: ArenaContent; label: string; icon: LucideIcon; nested?: boolean }[] = [
  { value: ARENA_TAGS, label: 'Tags', icon: TagIcon },
  { value: ARENA_PEOPLE, label: 'People', icon: UsersRound },
  ...POST_CONTENT_OPTIONS.map((option) => ({ ...option, nested: option.value !== CONTENT.ALL })),
];
type ArenaContent = ContentType | typeof ARENA_PEOPLE | typeof ARENA_TAGS;
type ArenaRanking = ArenaMetric | ArenaPeopleMetric;

const TOPIC_AVATAR_LIMIT = 3;
const CONTENT_INDICATOR = { label: 'Content', icon: Layers };
const PEOPLE_INDICATOR = { label: 'People', icon: UsersRound };

const RANK_OPTIONS = [
  {
    value: 'popular',
    label: 'Popular',
    icon: Flame,
    indicators: [CONTENT_INDICATOR, PEOPLE_INDICATOR, { label: 'Tags', icon: TagIcon }],
  },
  {
    value: 'gems',
    label: 'Undiscovered',
    icon: Gem,
    indicators: [CONTENT_INDICATOR, PEOPLE_INDICATOR, { label: 'Tags', icon: TagIcon }],
  },
  { value: 'active', label: 'Active', icon: Activity, indicators: [PEOPLE_INDICATOR] },
  { value: 'replies', label: 'Discussed', icon: MessageCircle, indicators: [CONTENT_INDICATOR, PEOPLE_INDICATOR] },
  { value: 'tags', label: 'Tagged', icon: TagIcon, indicators: [CONTENT_INDICATOR, PEOPLE_INDICATOR] },
  { value: 'posts', label: 'Posted', icon: StickyNote, indicators: [PEOPLE_INDICATOR] },
  { value: 'reposts', label: 'Reposted', icon: Repeat, indicators: [CONTENT_INDICATOR] },
  { value: 'newest', label: 'Recent', icon: Clock, indicators: [CONTENT_INDICATOR, PEOPLE_INDICATOR] },
] satisfies {
  value: ArenaRanking;
  label: string;
  icon: LucideIcon;
  indicators: { label: string; icon: LucideIcon }[];
}[];

type PostWindow = { timeframe: TimeframeType; now: number };

type StageProps = {
  renderEmptyState: (message: string) => ReactNode;
  allTopicsLabel: string;
  graphControlsTarget?: HTMLDivElement | null;
  graphPositions: Map<string, GraphPosition>;
  muteControlTarget: HTMLDivElement | null;
  topics: ArenaTag[];
  postWindow: PostWindow;
  topic: ArenaTopicFilter;
  onTopic: (topic: ArenaTopicFilter) => void;
  isList: boolean;
  isGraph: boolean;
  renderLimit?: number;
  metric: ArenaRanking;
  content: ArenaContent;
};

export function Arena({
  selectedView,
  controlsTarget,
  mobileFiltersOpen = false,
  onMobileFiltersOpenChange,
}: {
  selectedView?: 'arena' | 'graph';
  controlsTarget?: HTMLDivElement | null;
  mobileFiltersOpen?: boolean;
  onMobileFiltersOpenChange?: (open: boolean) => void;
} = {}) {
  const { reach, setReach, applyDefaultReach, timeframe, setTimeframe, hasUserSetReach } = useHotStore();
  const currentUserPubky = useAuthStore(selectDisplayUserPubky);
  const effectiveReach = currentUserPubky ? (hasUserSetReach ? reach : REACH.FRIENDS) : REACH.ALL;
  const { requireAuth } = useRequireAuth();
  const isPhone = useIsMobile({ breakpoint: 'sm' });
  const [chosenView, setView] = useState<'arena' | 'graph'>('arena');
  const view = selectedView ?? chosenView;
  const [graphPositions] = useState(() => new Map<string, GraphPosition>());
  const [graphControlsTarget, setGraphControlsTarget] = useState<HTMLDivElement | null>(null);
  const [muteControlTarget, setMuteControlTarget] = useState<HTMLDivElement | null>(null);
  const displayAsGraph = view === 'graph';
  const [resetCount, setResetCount] = useState(0);
  const [metric, setMetric] = useState<ArenaRanking>('popular');
  const [content, setContent] = useState<ArenaContent>(CONTENT.ALL);
  const contentIndicator = POST_CONTENT_OPTIONS.find((option) => option.value === content) ?? CONTENT_INDICATOR;
  const rankOptions = RANK_OPTIONS.map((option) => ({
    ...option,
    disabled: content === ARENA_TAGS && option.value !== 'popular' && option.value !== 'gems',
    indicators: option.indicators.map((indicator) => (indicator === CONTENT_INDICATOR ? contentIndicator : indicator)),
  }));
  const scope = `${effectiveReach}:${timeframe}:${currentUserPubky ?? 'guest'}`;
  const topics = useHotTags({
    reach: ARENA_REACH_OPTIONS.find((option) => option.value === effectiveReach)?.hotReach,
    timeframe,
    limit: ARENA_TOPIC_LIMIT,
  });
  const [chosenTopic, setChosenTopic] = useState<{ scope: string; label: ArenaTopicFilter } | null>(null);
  const topic = chosenTopic?.label === null || chosenTopic?.scope === scope ? chosenTopic.label : null;
  const navigateArena = useArenaHistory(
    { view, metric, content, reach: effectiveReach, timeframe, topic, defaultReach: !hasUserSetReach },
    restoreFilters,
    resolveHistoryReach,
  );
  function resolveHistoryReach(next: ArenaHistoryState) {
    return !currentUserPubky ? REACH.ALL : next.defaultReach ? REACH.FRIENDS : next.reach;
  }
  function restoreFilters(next: ArenaHistoryState) {
    const nextReach = resolveHistoryReach(next);
    setChosenTopic(
      next.topic === undefined
        ? null
        : { scope: `${nextReach}:${next.timeframe}:${currentUserPubky ?? 'guest'}`, label: next.topic },
    );
    setView(next.view === 'graph' ? 'graph' : 'arena');
    setMetric(next.metric);
    setContent(next.content);
    setTimeframe(next.timeframe);
    if (next.defaultReach) applyDefaultReach(nextReach);
    else setReach(next.reach);
  }
  function changeReach(value: ReachType) {
    const applyReach = () => navigateArena({ reach: value, defaultReach: false, topic });
    if (value === REACH.ALL) applyReach();
    else requireAuth(applyReach);
  }
  function changeMetric(value: ArenaRanking) {
    navigateArena(normalizeArenaFilters({ metric: value, content, timeframe }, 'metric'));
  }
  function changeContent(value: ArenaContent) {
    navigateArena(normalizeArenaFilters({ metric, content: value, timeframe }, 'content'));
  }
  function resetFilters() {
    setResetCount((count) => count + 1);
    navigateArena({
      topic: undefined,
      timeframe: TIMEFRAME.THIS_MONTH,
      metric: 'popular',
      content: CONTENT.ALL,
      reach: currentUserPubky ? REACH.FRIENDS : REACH.ALL,
      defaultReach: true,
      view,
    });
  }
  const filterControls = (
    <div className={styles.toolbar}>
      <div className={cn(styles.filters, 'font-medium')} role="group" aria-label="Arena filters">
        <div className={styles.filterClause} hidden={content === ARENA_TAGS}>
          <ArenaTagPicker
            key={topic}
            topic={topic}
            topics={topics.rawTags}
            timeframeLabel={WINDOWS.find((window) => window.value === timeframe)?.contextLabel ?? timeframe}
            onTopic={(label) => navigateArena({ topic: label })}
          />
        </div>{' '}
        <div className={styles.filterClause}>
          <ArenaFilterMenu label="Ranking" value={metric} options={rankOptions} onChange={changeMetric} />
        </div>{' '}
        <div className={styles.filterClause}>
          <ArenaFilterMenu
            label="Content"
            value={content}
            options={CONTENT_OPTIONS}
            onChange={changeContent}
            menuClassName="w-56"
          />
        </div>{' '}
        <div className={styles.viewActions}>
          <div className={styles.filterClause}>
            <ArenaTimeframePicker
              value={timeframe}
              available={content === ARENA_PEOPLE && metric === 'popular' ? [TIMEFRAME.ALL_TIME] : undefined}
              onChange={(value) => navigateArena({ timeframe: value })}
            />
          </div>{' '}
          <div className={styles.filterClause}>
            <ArenaReachPicker
              value={effectiveReach}
              options={ARENA_REACH_MENU_OPTIONS}
              onChange={changeReach}
              lowercase={false}
            />
          </div>
        </div>
        <ArenaResetButton onReset={resetFilters} />
        <div className={styles.toolbarUtilityRow}>
          <div className={styles.toolbarUtilityGroup}>
            {!isPhone && (
              <div className={cn(styles.toolbarActions, styles.toolbarUtilityControls)} ref={setGraphControlsTarget} />
            )}
            <div className={styles.toolbarActions} ref={setMuteControlTarget} />
          </div>
        </div>
      </div>
    </div>
  );
  const mobileSummary = [
    rankOptions.find((option) => option.value === metric)?.label,
    content !== ARENA_TAGS ? (topic === null ? 'all' : topic) : undefined,
    CONTENT_OPTIONS.find((option) => option.value === content)?.label.toLowerCase(),
    WINDOWS.find((window) => window.value === timeframe)?.label.toLowerCase(),
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={styles.arena} data-arena-view={view}>
      {!isPhone &&
        (controlsTarget
          ? createPortal(filterControls, controlsTarget)
          : controlsTarget === undefined
            ? filterControls
            : null)}
      <ArenaMobileFilters
        open={isPhone && mobileFiltersOpen}
        onOpenChange={(open) => onMobileFiltersOpenChange?.(open)}
        id="arena-mobile-filters"
        label="Arena configuration"
        title="Ranking"
      >
        {filterControls}
      </ArenaMobileFilters>
      <div data-arena-results inert={isPhone && mobileFiltersOpen}>
        {isPhone && (
          <p className="mb-4 text-center text-sm font-medium break-words text-muted-foreground">{mobileSummary}</p>
        )}
        <ArenaTopics
          graphControlsTarget={isPhone ? null : graphControlsTarget}
          graphPositions={graphPositions}
          muteControlTarget={muteControlTarget}
          key={`${scope}:${resetCount}`}
          reach={effectiveReach}
          timeframe={timeframe}
          renderEmptyState={(message) => (
            <ArenaEmptyState
              className={styles.status}
              message={message}
              filters={{ reach: effectiveReach, timeframe, topic: content === ARENA_TAGS ? null : topic }}
              availableTimeframes={content === ARENA_PEOPLE && metric === 'popular' ? [TIMEFRAME.ALL_TIME] : undefined}
              onChange={(changes) => navigateArena({ ...changes, ...(changes.reach ? { defaultReach: false } : {}) })}
            />
          )}
          data={topics}
          topic={topic}
          onTopic={(label) => {
            navigateArena({
              topic: label,
              ...(content === ARENA_TAGS ? { content: CONTENT.ALL, metric: 'popular' } : {}),
            });
          }}
          isList={false}
          isGraph={displayAsGraph}
          renderLimit={isPhone && !displayAsGraph ? 3 : undefined}
          metric={metric}
          content={content}
        />
        {isPhone && onMobileFiltersOpenChange && (
          <Button
            type="button"
            variant="secondary"
            size="default"
            className={cn('mt-6', !displayAsGraph && 'mt-24')}
            onClick={() => onMobileFiltersOpenChange(true)}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Configure Arena
          </Button>
        )}
      </div>
    </div>
  );
}

function ArenaTagsView({ topics, postWindow, ...props }: StageProps) {
  return (
    <ArenaStage {...props} topics={[]} topic={null} isList={props.isList} isGraph={props.isGraph}>
      {props.isGraph ? (
        <ArenaTagsGraph
          graphControlsTarget={props.graphControlsTarget}
          postWindow={postWindow}
          positions={props.graphPositions}
          topics={topics}
          metric={props.metric === 'gems' ? 'gems' : 'popular'}
          topic={null}
          onSelect={props.onTopic}
          onTopic={props.onTopic}
          renderLimit={props.renderLimit}
        />
      ) : (
        <ArenaTagsFloor topics={topics} onTopic={props.onTopic} isList={props.isList} renderLimit={props.renderLimit} />
      )}
    </ArenaStage>
  );
}

function ArenaUndiscoveredTags(props: StageProps & { reach: ReachType }) {
  const { topics, loading, error, retry } = useArenaUndiscoveredTags({ ...props.postWindow, reach: props.reach });
  if (error)
    return (
      <div className={styles.status} role="alert">
        Could not load tags.{' '}
        <Button variant="ghost" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  if (loading)
    return props.isGraph ? (
      <ArenaGraphLoading />
    ) : (
      <div className={styles.status} role="status">
        Loading tags…
      </div>
    );
  if (!topics.length) return props.renderEmptyState('No undiscovered tags found for these filters.');
  return <ArenaTagsView {...props} topics={topics} />;
}

function ArenaTopics({
  reach,
  timeframe,
  data,
  topic,
  onTopic,
  renderEmptyState,
  ...display
}: {
  reach: ReachType;
  timeframe: TimeframeType;
  data: ReturnType<typeof useHotTags>;
  topic?: ArenaTopicFilter;
  onTopic: StageProps['onTopic'];
  renderEmptyState: StageProps['renderEmptyState'];
} & Pick<
  StageProps,
  | 'isList'
  | 'isGraph'
  | 'metric'
  | 'content'
  | 'muteControlTarget'
  | 'graphPositions'
  | 'graphControlsTarget'
  | 'renderLimit'
>) {
  // The parent remounts this scope when its shared timeframe changes.
  const [now] = useState(Date.now);
  const { rawTags, isLoading, error, refetch } = data;
  const popularPeopleReach = display.content === ARENA_PEOPLE && display.metric === 'popular';
  const allTopicsLabel = [
    RANK_OPTIONS.find((option) => option.value === display.metric)?.label,
    popularPeopleReach && reach === REACH.FRIENDS
      ? 'friends'
      : popularPeopleReach && reach === REACH.NETWORK
        ? 'in my network'
        : CONTENT_OPTIONS.find((option) => option.value === display.content)?.label.toLowerCase(),
  ]
    .filter(Boolean)
    .join(' ');
  if (display.content === ARENA_TAGS && display.metric === 'gems') {
    return (
      <ArenaUndiscoveredTags
        {...display}
        renderEmptyState={renderEmptyState}
        allTopicsLabel={allTopicsLabel}
        topics={[]}
        topic={null}
        onTopic={onTopic}
        postWindow={{ timeframe, now }}
        reach={reach}
      />
    );
  }
  if (isLoading && (topic === undefined || display.content === ARENA_TAGS))
    return display.isGraph ? (
      <ArenaGraphLoading />
    ) : display.content === ARENA_TAGS ? (
      <div className={styles.status} role="status">
        Loading tags…
      </div>
    ) : (
      <ArenaLoading isList={display.isList} renderLimit={display.renderLimit} />
    );
  if (error && (topic === undefined || display.content === ARENA_TAGS))
    return (
      <div className={styles.status} role="alert">
        Could not load topics.{' '}
        <Button variant="ghost" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  if (display.content === ARENA_TAGS ? rawTags.length === 0 : topic === undefined)
    return renderEmptyState('No topics found for these filters.');
  if (display.content === ARENA_TAGS) {
    return (
      <ArenaTagsView
        {...display}
        renderEmptyState={renderEmptyState}
        allTopicsLabel={allTopicsLabel}
        topics={rawTags}
        topic={null}
        onTopic={onTopic}
        postWindow={{ timeframe, now }}
      />
    );
  }
  if (topic === undefined) return null;
  if (display.content === ARENA_PEOPLE) {
    return (
      <ArenaPeople
        key={JSON.stringify([topic, display.metric])}
        {...display}
        renderEmptyState={renderEmptyState}
        allTopicsLabel={allTopicsLabel}
        postWindow={{ timeframe, now }}
        topics={rawTags}
        topic={topic}
        onTopic={onTopic}
        reach={reach}
      />
    );
  }
  return (
    <ArenaTopic
      key={JSON.stringify([topic, display.content, display.metric])}
      {...display}
      renderEmptyState={renderEmptyState}
      allTopicsLabel={allTopicsLabel}
      metric={display.metric as ArenaMetric}
      content={display.content}
      postWindow={{ timeframe, now }}
      topics={rawTags}
      topic={topic}
      onTopic={onTopic}
      reach={reach}
    />
  );
}

function ArenaTagsFloor({
  topics,
  onTopic,
  isList,
  renderLimit,
}: Pick<StageProps, 'topics' | 'onTopic' | 'isList' | 'renderLimit'>) {
  const visible = topics.slice(0, renderLimit ?? ARENA_TOPIC_LIMIT);
  const { isMuted } = useMutedUsers();
  const previews = visible.map((tag) =>
    [...new Set(tag.taggers_id)].filter((id) => !isMuted(id)).slice(0, TOPIC_AVATAR_LIMIT),
  );
  const { getUsersWithAvatars } = useBulkUserAvatars([...new Set(previews.flat())]);
  return (
    <ArenaStandings
      isList={isList}
      itemIds={visible.map((tag) => tag.label)}
      className={styles.tagsFloor}
      aria-label="Tag standings"
      data-arena-floor
      data-arena-visible-count={visible.length}
    >
      {visible.map((tag, index) => {
        const placement = ARENA_PLACEMENTS[index];
        const color = generateRandomColor(tag.label);
        const TagContainer = isList ? Card : 'div';
        return (
          <li
            key={tag.label}
            className={cn(styles.orbitTag, isList && styles.gridTagCard)}
            style={isList ? undefined : getArenaPlacementStyle(placement, index, visible.length)}
            aria-label={`Rank ${index + 1}`}
          >
            <TagContainer className={isList ? styles.gridTagCardInner : undefined}>
              <div
                className={styles.topicControl}
                style={
                  {
                    '--arena-tag-scale': (29 - index) / 20,
                    '--arena-tag-rotation': `${placement.rotation * 2}deg`,
                    '--arena-tag-opacity': isList ? 1 - index / 18 : 1,
                    '--arena-topic-pill-color': color,
                  } as CSSProperties
                }
              >
                <div className={styles.topicTagGroup} data-arena-tag-node={tag.label}>
                  <span className={styles.topicRank} aria-hidden="true">
                    #{index + 1}
                  </span>
                  <div className={cn(styles.topicLabel, tag.score !== undefined && 'items-center gap-2')}>
                    <PostTag
                      label={tag.label}
                      maxLabelLength={14}
                      count={tag.tagged_count}
                      className={cn('max-w-none shrink-0', styles.topicTag)}
                      onClick={() => onTopic(tag.label)}
                    />
                    {tag.score !== undefined && <ArenaStat kind="popular" count={tag.score} />}
                    {previews[index].length > 0 && (
                      <div
                        className={styles.topicTaggers}
                        role="group"
                        aria-label={`${tag.label} post taggers`}
                        title="People who posted with this tag"
                      >
                        <AvatarGroup
                          items={getUsersWithAvatars(previews[index])}
                          totalCount={previews[index].length}
                          maxAvatars={TOPIC_AVATAR_LIMIT}
                          className={styles.topicAvatars}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </TagContainer>
          </li>
        );
      })}
    </ArenaStandings>
  );
}

function ArenaPeople(props: StageProps & { reach: ReachType }) {
  if (props.metric === 'gems') return <ArenaUndiscoveredPeople {...props} />;
  return props.metric === 'newest' ? <ArenaRecentPeople {...props} /> : <ArenaActivePeople {...props} />;
}

function ArenaUndiscoveredPeople(props: StageProps & { reach: ReachType }) {
  const people = useArenaUndiscoveredPeople({ ...props.postWindow, reach: props.reach, topic: props.topic });
  return <ArenaPeopleResults stage={props} people={people} />;
}

function ArenaRecentPeople(props: StageProps & { reach: ReachType }) {
  const people = useArenaRecentPeople({ ...props.postWindow, reach: props.reach, topic: props.topic });
  return <ArenaPeopleResults stage={props} people={people} />;
}

function ArenaActivePeople(props: StageProps & { reach: ReachType }) {
  const people = useArenaPeople({
    timeframe: props.postWindow.timeframe,
    reach: props.reach,
    topic: props.topic,
    metric: props.metric as Exclude<ArenaPeopleMetric, 'newest' | 'gems'>,
  });
  return <ArenaPeopleResults stage={props} people={people} />;
}

function ArenaPeopleResults({
  stage: props,
  people,
}: {
  stage: StageProps;
  people: ReturnType<typeof useArenaPeople>;
}) {
  const [conversationOpen, setConversationOpen] = useState(false);
  const [conversationTrigger, setConversationTrigger] = useState<HTMLElement | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const metric = props.metric as ArenaPeopleMetric;
  const { users, loading, error, retry } = people;
  const selected = !loading && !error ? (users.find((user) => user.id === chosen) ?? users[0]) : undefined;
  return (
    <>
      <ArenaStage {...props} paused={conversationOpen}>
        {error ? (
          <div className={styles.status} role="alert">
            Could not load people.{' '}
            <Button variant="ghost" onClick={retry}>
              Retry
            </Button>
          </div>
        ) : !loading && !users.length ? (
          props.renderEmptyState(
            metric === 'gems'
              ? 'No undiscovered people found for these filters.'
              : props.topic === null
                ? metric === 'newest'
                  ? 'No recent people found for these filters.'
                  : 'No active people found for these filters.'
                : metric === 'newest'
                  ? 'No recent people found with this profile tag.'
                  : 'No active people found with this profile tag.',
          )
        ) : props.isGraph ? (
          loading ? (
            <ArenaGraphLoading />
          ) : (
            <ArenaPeopleGraph
              postWindow={props.postWindow}
              graphControlsTarget={props.graphControlsTarget}
              topTags={props.topics}
              positions={props.graphPositions}
              users={users}
              renderLimit={props.renderLimit}
              metric={metric}
              topic={props.topic}
              onTopic={props.onTopic}
              selectedId={selected?.id}
              onSelect={setChosen}
            />
          )
        ) : (
          <ArenaPeopleFloor
            users={users}
            renderLimit={props.renderLimit}
            isList={props.isList}
            metric={metric}
            loading={loading}
            selectedId={selected?.id}
            onSelect={setChosen}
            onExpand={(id, trigger) => {
              setChosen(id);
              setConversationTrigger(trigger);
              setConversationOpen(true);
            }}
          />
        )}
      </ArenaStage>
      {selected && !props.isGraph && (
        <ArenaFullscreenLayer
          open={conversationOpen}
          onOpenChange={setConversationOpen}
          returnFocusTo={conversationTrigger}
          title={`Popular post by ${selected.name || formatPublicKey({ key: selected.id })}`}
        >
          <ArenaPersonConversation
            key={selected.id}
            eager
            author={selected.id}
            authorName={selected.name}
            postWindow={props.postWindow}
          />
        </ArenaFullscreenLayer>
      )}
    </>
  );
}

function ArenaTopic(
  props: Omit<StageProps, 'metric' | 'content'> & { reach: ReachType; metric: ArenaMetric; content: ContentType },
) {
  const [awardTarget, setAwardTarget] = useState<{ user: string; postId?: string; request: number }>();
  const [conversationOpen, setConversationOpen] = useState(false);
  const [conversationTrigger, setConversationTrigger] = useState<HTMLElement | null>(null);
  const [showMuted, setShowMuted] = useState(false);
  const { ranked, hiddenByMute, preparingCandidates, streamError, error, refresh } = useArenaPostResults({
    topic: props.topic,
    metric: props.metric,
    postWindow: props.postWindow,
    content: props.content,
    reach: props.reach,
    showMuted,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const selected = ranked.find((idea) => idea.id === chosen) ?? ranked[0];
  const rootId = selected?.replyTo ?? selected?.id;
  return (
    <>
      {showMuted &&
        props.muteControlTarget &&
        createPortal(
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-xs text-muted-foreground"
            aria-pressed={showMuted}
            onClick={() => setShowMuted(false)}
          >
            <EyeOff className="size-3.5" aria-hidden="true" />
            <span>Hide muted</span>
          </Button>,
          props.muteControlTarget,
        )}
      <ArenaStage {...props} paused={conversationOpen}>
        {!preparingCandidates && ranked.length > 0 && streamError && (
          <div role="alert" className="absolute inset-x-0 top-0 z-10 text-center text-xs text-muted-foreground">
            Could not finish updating the ranking.{' '}
            <Button onClick={() => void refresh()} variant="ghost" size="sm">
              Retry
            </Button>
          </div>
        )}
        {preparingCandidates ? (
          props.isGraph ? (
            <ArenaGraphLoading />
          ) : (
            <ArenaLoading compact isList={props.isList} renderLimit={props.renderLimit} />
          )
        ) : (streamError || error) && !ranked.length ? (
          <div className={styles.status} role="alert">
            Could not load ideas.{' '}
            <Button onClick={() => void refresh()} variant="ghost">
              Retry
            </Button>
          </div>
        ) : !ranked.length ? (
          hiddenByMute && !showMuted ? (
            <div className={styles.status} role="status">
              <p>Posts are hidden by your mute settings.</p>
              <Button className="mt-4" variant="secondary" onClick={() => setShowMuted(true)}>
                <Eye className="size-4" aria-hidden="true" />
                <span>Show Muted</span>
              </Button>
            </div>
          ) : (
            props.renderEmptyState(
              props.topic === null ? 'No posts found for these filters.' : 'No posts found for this tag.',
            )
          )
        ) : props.isGraph ? (
          <ArenaPostGraph
            contentLabel={CONTENT_OPTIONS.find((option) => option.value === props.content)?.label ?? 'Content'}
            postWindow={props.postWindow}
            graphControlsTarget={props.graphControlsTarget}
            topTags={props.topics}
            positions={props.graphPositions}
            ideas={ranked}
            renderLimit={props.renderLimit}
            metric={props.metric}
            topic={props.topic}
            onTopic={props.onTopic}
            selectedId={selected?.id}
            onSelect={setChosen}
          />
        ) : (
          <ArenaFloor
            onAwards={(user, postId) => {
              const existing = postId ? document.getElementById(`post-awards-${postId}`) : null;
              if (existing) {
                scrollToArenaTarget(existing);
                return;
              }
              setAwardTarget((previous) => ({ user, postId, request: (previous?.request ?? 0) + 1 }));
            }}
            ideas={ranked}
            renderLimit={props.renderLimit}
            selectedId={selected?.id}
            onSelect={setChosen}
            onExpand={(trigger) => {
              // Keep the actual opener; WebKit can move focus before the dialog mounts.
              setConversationTrigger(trigger ?? null);
              setConversationOpen(true);
            }}
            isList={props.isList}
            metric={props.metric}
            topic={props.topic}
            contentLabel={CONTENT_OPTIONS.find((option) => option.value === props.content)?.label ?? 'Content'}
            rotationKey={`${props.topic}:${props.content}:${props.reach}:${props.postWindow.timeframe}`}
          />
        )}
      </ArenaStage>
      {rootId && selected && !props.isGraph && (
        <ArenaPostDialog
          idea={selected}
          open={conversationOpen}
          onOpenChange={setConversationOpen}
          returnFocusTo={conversationTrigger}
          postWindow={props.postWindow}
          showMuted={showMuted}
        />
      )}
      {awardTarget && <ArenaAwardsSection {...awardTarget} />}
    </>
  );
}

function ArenaLoading({
  compact = false,
  isList = false,
  renderLimit,
}: {
  compact?: boolean;
  isList?: boolean;
  renderLimit?: number;
}) {
  return (
    <div
      className={cn(styles.arenaLoading, !compact && styles.initialArenaLoading)}
      role="status"
      aria-label="Loading Arena"
    >
      <ArenaFloorSkeleton isList={isList} renderLimit={renderLimit} />
      <span className="sr-only">Loading Arena…</span>
    </div>
  );
}
