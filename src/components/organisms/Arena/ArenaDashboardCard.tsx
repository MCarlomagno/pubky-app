'use client';

import { ArrowRight, Clock, Info } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Badge } from '@/atoms/Badge/Badge';
import { Button } from '@/atoms/Button/Button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/atoms/Card/Card';
import { Link } from '@/atoms/Link/Link';
import { Popover, PopoverContent, PopoverTrigger } from '@/atoms/Popover/Popover';
import { GRID_FEED_COLUMNS_CLASS } from '@/config/feed';
import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';
import { getArenaUrl } from '@/libs/arena/url';
import { cn } from '@/libs/utils/utils';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';
import { ArenaShorterTimeframe } from './ArenaShorterTimeframe';

export function ArenaDashboardRow({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-arena-dashboard-row
      className={cn(
        'col-span-full grid min-w-0 items-stretch [&>*]:border-border/50 max-md:[&>:not(:first-child)]:border-t xl:[&>:not(:first-child)]:border-l md:max-xl:[&>:nth-child(even)]:border-l md:max-xl:[&>:nth-child(n+3)]:border-t',
        GRID_FEED_COLUMNS_CLASS,
        className,
      )}
      {...props}
    />
  );
}

export function ArenaDashboardCard({
  title,
  titleContent,
  info,
  allTime = false,
  headerAction,
  description,
  className,
  contentClassName,
  preset,
  linkLabel,
  children,
}: {
  title: string;
  titleContent?: ReactNode;
  info?: ReactNode;
  allTime?: boolean;
  headerAction?: ReactNode;
  description?: string;
  className?: string;
  contentClassName?: string;
  preset: ArenaHistoryState;
  linkLabel?: string;
  children: ReactNode;
}) {
  const destination = linkLabel ?? (preset.view === 'graph' ? 'Explore Graph' : 'Explore Arena');
  return (
    <Card
      className={cn('min-w-0 gap-0 rounded-none bg-transparent shadow-none', className)}
      role="region"
      aria-label={title}
    >
      <CardHeader className="pb-3">
        <CardTitle className="flex min-w-0 items-center gap-1">
          <h2 className={cn('text-lg font-bold', titleContent && 'flex flex-wrap items-center gap-2')}>
            {titleContent ?? title}
          </h2>
          {info && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={`About ${title}`}
                >
                  <Info className="size-4" aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                sideOffset={8}
                collisionPadding={16}
                aria-label={`About ${title}`}
                className="mx-0 w-80 max-w-[calc(100vw-32px)] space-y-2 rounded-xl p-4 text-sm leading-5 font-medium"
              >
                {info}
              </PopoverContent>
            </Popover>
          )}
        </CardTitle>
        {headerAction ? (
          <CardAction>{headerAction}</CardAction>
        ) : (
          allTime && (
            <CardAction>
              <Badge variant="secondary" className="h-8 gap-2 rounded-full border-0 bg-transparent px-3 text-sm">
                <Clock aria-hidden="true" /> All time
              </Badge>
            </CardAction>
          )
        )}
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className={cn('min-w-0 flex-1', contentClassName)}>{children}</CardContent>
      <CardFooter className="pt-6">
        <Button size="sm" variant="outline" asChild>
          <Link href={getArenaUrl(preset)} prefetch={false} overrideDefaults aria-label={`${destination}: ${title}`}>
            {destination} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}

export function ArenaDashboardCardState({
  loading,
  error,
  empty,
  retry,
  children,
  loadingFallback,
  emptyState,
  timeframe,
}: {
  timeframe?: TimeframeType;
  loadingFallback: ReactNode;
  emptyState: ReactNode;
  loading: boolean;
  error: boolean;
  empty: boolean;
  retry: () => void;
  children: ReactNode;
}) {
  if (loading) return loadingFallback;
  if (error && empty)
    return (
      <div className="space-y-3 text-sm text-muted-foreground">
        <p>Couldn’t load rankings.</p>
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
        {timeframe === TIMEFRAME.ALL_TIME && <ArenaShorterTimeframe />}
      </div>
    );
  if (empty) return emptyState;
  return (
    <>
      {children}
      {error && <p className="mt-3 text-xs text-muted-foreground">Showing the previous rankings.</p>}
      {error && timeframe === TIMEFRAME.ALL_TIME && <ArenaShorterTimeframe />}
    </>
  );
}
