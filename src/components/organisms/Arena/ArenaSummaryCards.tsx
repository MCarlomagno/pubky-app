'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, MessageCircle, Repeat2, Tag } from 'lucide-react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { getUserProfileUrl } from '@/app/routes';
import { Button } from '@/atoms/Button/Button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/atoms/Card/Card';
import { Link } from '@/atoms/Link/Link';
import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { Tooltip, TooltipContent, TooltipPortal, TooltipProvider, TooltipTrigger } from '@/atoms/Tooltip/Tooltip';
import { useArenaSnapshot } from '@/hooks/useArenaSnapshot/useArenaSnapshot';
import { useUserProfile } from '@/hooks/useUserProfile/useUserProfile';
import { type ArenaSnapshotTimeframe, type ArenaTopContributor, summarizeArenaSnapshot } from '@/libs/arena/dashboard';
import type { ArenaReach } from '@/libs/arena/reach';
import { cn, formatPublicKey } from '@/libs/utils/utils';
import { AvatarWithFallback } from '@/organisms/AvatarWithFallback/AvatarWithFallback';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { ArenaDashboardRow } from './ArenaDashboardCard';
import { ArenaFilterMenu } from './ArenaFilterMenu';
import { ArenaShorterTimeframe } from './ArenaShorterTimeframe';
import { ArenaSummaryCardSkeleton } from './ArenaSummaryCards.skeleton';
import { ARENA_TIMEFRAME_OPTIONS } from './ArenaTimeframePicker';

function SummaryLeader({
  leader,
  metric,
}: {
  leader: ArenaTopContributor;
  metric: 'posts' | 'tags' | 'replies' | 'reposts';
}) {
  const { profile, isLoading } = useUserProfile(leader.id);
  const name = profile?.name ?? formatPublicKey({ key: leader.id });
  const label = `${leader.tied ? 'Joint top' : 'Top'} ${metric === 'tags' ? 'tagger' : metric === 'replies' ? 'commenter' : metric === 'reposts' ? 'reposter' : 'poster'}`;
  const unit = leader.count === 1 ? (metric === 'replies' ? 'reply' : metric.slice(0, -1)) : metric;
  const count = `${leader.count.toLocaleString()} ${unit}`;
  const description = `${label} ${metric === 'posts' || metric === 'reposts' ? 'in this timeframe' : 'on these posts'}: ${name} · ${count}`;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={getUserProfileUrl(leader.id)}
            prefetch={false}
            overrideDefaults
            aria-label={description}
            className="flex items-center gap-2 rounded-sm text-right transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="text-xs">
              <span className="block text-muted-foreground">{label}</span>
              <span className="block font-bold">{count}</span>
            </span>
            {isLoading ? (
              <Skeleton className="size-8 rounded-full" />
            ) : (
              <AvatarWithFallback avatarUrl={profile?.avatarUrl} name={name} fallbackSeed={leader.id} size="md" />
            )}
          </Link>
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent side="top">{name}</TooltipContent>
        </TooltipPortal>
      </Tooltip>
    </TooltipProvider>
  );
}

function AnimatedMetric({ value, suffix = '' }: { value: number; suffix?: string }) {
  const reduceMotion = useReducedMotion();
  const counter = useMotionValue(reduceMotion ? value : 0);
  const display = useTransform(counter, (current) => `${Math.round(current).toLocaleString()}${suffix}`);
  useEffect(() => {
    if (reduceMotion) {
      counter.set(value);
      return;
    }
    const animation = animate(counter, value, { duration: 0.8, ease: [0.22, 1, 0.36, 1] });
    return () => animation.stop();
  }, [counter, value, reduceMotion]);
  return (
    <p className="text-5xl font-bold tabular-nums">
      <span className="sr-only">
        {value.toLocaleString()}
        {suffix}
      </span>
      <motion.span aria-hidden="true">{display}</motion.span>
    </p>
  );
}

function DailyBars({
  daily,
  metric,
  timeframe,
}: {
  daily: ReturnType<typeof summarizeArenaSnapshot>['daily'];
  metric: 'posts' | 'tags';
  timeframe: ArenaSnapshotTimeframe;
}) {
  const reduceMotion = useReducedMotion();
  const max = Math.max(1, ...daily.map((day) => day[metric]));
  const formatDate = (date: number) =>
    new Date(date).toLocaleString(
      'en-US',
      timeframe === TIMEFRAME.TODAY
        ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }
        : {
            month: 'short',
            day: 'numeric',
            ...(timeframe === TIMEFRAME.ALL_TIME ? { year: 'numeric' as const } : {}),
            timeZone: 'UTC',
          },
    );
  const pitch = 240 / daily.length;
  const unit = timeframe === TIMEFRAME.TODAY ? 'hour' : timeframe === TIMEFRAME.ALL_TIME ? 'period' : 'day';
  const formatBucket = (day: (typeof daily)[number]) =>
    timeframe === TIMEFRAME.ALL_TIME
      ? `${formatDate(day.date)} – ${formatDate(Math.max(day.date, day.end - 1))}`
      : formatDate(day.date);
  const descriptions = daily.map(
    (day) =>
      `${formatBucket(day)}: ${day[metric]} ${metric === 'posts' ? 'posts' : `tags on posts from this ${unit}`}${day.partial ? ` (partial ${unit})` : ''}`,
  );
  return (
    <TooltipProvider delayDuration={0}>
      <div className="min-w-0 flex-1">
        <svg
          viewBox="0 0 240 80"
          preserveAspectRatio="none"
          role="group"
          aria-label={`${metric === 'tags' ? 'Tags' : 'Posts'} by ${unit}`}
          className="h-16 w-full text-brand"
        >
          <path d="M0 79H240" className="stroke-border" />
          {daily.map((day, index) => {
            const height = (day[metric] / max) * 78;
            return (
              <Tooltip key={day.date} delayDuration={0}>
                <TooltipTrigger asChild>
                  <g role="img" aria-label={descriptions[index]} tabIndex={0} className="group outline-none">
                    <motion.rect
                      x={(index + 1 / 6) * pitch}
                      width={(pitch * 2) / 3}
                      rx={Math.min(3, pitch / 6)}
                      fill="currentColor"
                      className={cn(
                        'group-hover:fill-white group-hover:opacity-100 group-focus:fill-white group-focus:stroke-foreground group-focus:opacity-100',
                        day.partial ? 'opacity-50' : 'opacity-85',
                      )}
                      initial={reduceMotion ? false : { y: 79, height: 0 }}
                      animate={{ y: 79 - height, height }}
                      transition={{
                        duration: reduceMotion ? 0 : 0.5,
                        delay: reduceMotion ? 0 : index * 0.012,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <rect
                      x={index * pitch}
                      y={79 - Math.max(6, height)}
                      width={pitch}
                      height={Math.max(6, height)}
                      fill="transparent"
                    />
                  </g>
                </TooltipTrigger>
                <TooltipPortal>
                  <TooltipContent side="top" sideOffset={6} variant="accent" className="text-center">
                    <div className="font-bold">
                      {day[metric].toLocaleString()} {metric}
                    </div>
                    <div className="text-muted-foreground">
                      {formatBucket(day)}
                      {day.partial ? ` (partial ${unit})` : ''}
                    </div>
                  </TooltipContent>
                </TooltipPortal>
              </Tooltip>
            );
          })}
        </svg>
      </div>
    </TooltipProvider>
  );
}

export type ArenaPostCoverage = 'replies' | 'tags' | 'reposts';

function SummaryCard({
  title,
  metric,
  timeframe,
  summary,
  loading,
  error,
  retry,
  coverage,
  onCoverageChange,
}: {
  title: string;
  metric: 'posts' | 'tags' | 'replies';
  timeframe: ArenaSnapshotTimeframe;
  summary: ReturnType<typeof summarizeArenaSnapshot> | undefined;
  loading: boolean;
  error: boolean;
  retry: () => void;
  coverage: ArenaPostCoverage;
  onCoverageChange: (coverage: ArenaPostCoverage) => void;
}) {
  const reduceMotion = useReducedMotion();
  const coverageCount =
    coverage === 'tags' ? summary?.withTags : coverage === 'reposts' ? summary?.withReposts : summary?.withReplies;
  const coverageRate =
    coverage === 'tags' ? summary?.tagRate : coverage === 'reposts' ? summary?.repostRate : summary?.replyRate;
  const heading = metric === 'replies' ? `Posts with ${coverage}` : title;
  const value = metric === 'posts' ? summary?.posts : metric === 'tags' ? summary?.tags : coverageRate;
  const leaderMetric = metric === 'replies' ? coverage : metric;
  const leader =
    leaderMetric === 'posts'
      ? summary?.topPoster
      : leaderMetric === 'tags'
        ? summary?.topTagger
        : leaderMetric === 'replies'
          ? summary?.topReplier
          : summary?.topReposter;
  const tagDescriptions = {
    [TIMEFRAME.TODAY]: 'Added to posts today',
    [TIMEFRAME.THIS_WEEK]: 'Added to posts this week',
    [TIMEFRAME.THIS_MONTH]: 'Added to posts this month',
    [TIMEFRAME.ALL_TIME]: 'Added to posts across all time',
  };
  const description =
    metric === 'posts'
      ? ARENA_TIMEFRAME_OPTIONS.find((option) => option.value === timeframe)?.label
      : metric === 'tags'
        ? tagDescriptions[timeframe]
        : `${coverageCount?.toLocaleString() ?? '—'} of ${summary?.posts.toLocaleString() ?? '—'} posts`;
  return (
    <Card role="region" aria-label={heading} className="min-w-0 gap-4 rounded-none bg-transparent shadow-none">
      <CardHeader className="min-h-8 items-center">
        <CardTitle className="min-w-0">
          <h2 className="text-lg font-bold">
            {metric === 'replies' ? (
              <ArenaFilterMenu
                label="Post coverage"
                value={coverage}
                onChange={onCoverageChange}
                options={[
                  { value: 'replies', label: 'Replies', icon: MessageCircle },
                  { value: 'tags', label: 'Tags', icon: Tag },
                  { value: 'reposts', label: 'Reposts', icon: Repeat2 },
                ]}
                menuClassName="w-44"
                trigger={
                  <Button
                    variant="ghost"
                    className="h-auto gap-2 rounded-sm p-0 text-lg font-bold hover:bg-transparent has-[>svg]:px-0"
                  >
                    {heading}
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </Button>
                }
              />
            ) : (
              heading
            )}
          </h2>
        </CardTitle>
        {(leader || (!summary && loading)) && (
          <CardAction className="self-center">
            {leader ? (
              <SummaryLeader key={leader.id} leader={leader} metric={leaderMetric} />
            ) : (
              <div aria-hidden="true" className="flex items-center gap-2">
                <div className="space-y-1">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="ml-auto h-3 w-10" />
                </div>
                <Skeleton className="size-8 rounded-full" />
              </div>
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex min-h-16 items-center gap-4">
        {!summary ? (
          error ? (
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>Couldn’t load activity.</p>
              <Button size="sm" variant="secondary" onClick={retry}>
                Try again
              </Button>
              {timeframe === TIMEFRAME.ALL_TIME && <ArenaShorterTimeframe />}
            </div>
          ) : (
            <ArenaSummaryCardSkeleton metric={metric} timeframe={timeframe} />
          )
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <AnimatedMetric value={value ?? 0} suffix={metric === 'replies' ? '%' : ''} />
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            </div>
            {metric !== 'replies' ? (
              <DailyBars daily={summary.daily} metric={metric} timeframe={timeframe} />
            ) : (
              <svg
                viewBox="7 7 86 86"
                role="img"
                aria-label={`${coverageCount} posts with ${coverage}, ${summary.posts - (coverageCount ?? 0)} without ${coverage}`}
                className="size-16 shrink-0 -rotate-90 text-brand"
              >
                <circle cx="50" cy="50" r="38" fill="none" strokeWidth="10" className="stroke-muted" />
                <motion.circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  strokeWidth="10"
                  stroke="currentColor"
                  pathLength="100"
                  strokeDasharray="100 100"
                  initial={reduceMotion ? false : { strokeDashoffset: 100 }}
                  animate={{ strokeDashoffset: 100 - (coverageRate ?? 0) }}
                  transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
            )}
          </>
        )}
      </CardContent>
      {summary && error && !loading && <p className="px-6 text-xs text-muted-foreground">Showing previous activity.</p>}
    </Card>
  );
}

export function ArenaSummaryCards({
  isMuted,
  timeframe,
  reach,
  topic = null,
  coverage,
  onCoverageChange,
}: {
  isMuted: (author: string) => boolean;
  timeframe: ArenaSnapshotTimeframe;
  reach: ArenaReach;
  topic?: string | null;
  coverage?: ArenaPostCoverage;
  onCoverageChange?: (coverage: ArenaPostCoverage) => void;
}) {
  const [localCoverage, setLocalCoverage] = useState<ArenaPostCoverage>('replies');
  const { data: snapshot, loading, error, retry } = useArenaSnapshot(timeframe, reach, topic);
  const summary = snapshot ? summarizeArenaSnapshot(snapshot, isMuted, timeframe) : undefined;
  const shared = {
    timeframe,
    summary,
    loading,
    error,
    retry,
    coverage: coverage ?? localCoverage,
    onCoverageChange: onCoverageChange ?? setLocalCoverage,
  };
  return (
    <ArenaDashboardRow data-arena-summaries>
      <SummaryCard title={topic ? `Tag ${topic}` : 'Tags'} metric="tags" {...shared} />
      <SummaryCard title="Posts" metric="posts" {...shared} />
      <SummaryCard title="Posts with replies" metric="replies" {...shared} />
    </ArenaDashboardRow>
  );
}
