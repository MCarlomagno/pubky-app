'use client';

import { ArrowRight, Clock } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Badge } from '@/atoms/Badge/Badge';
import { Button } from '@/atoms/Button/Button';
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/atoms/Card/Card';
import { Link } from '@/atoms/Link/Link';
import { GRID_FEED_COLUMNS_CLASS } from '@/config/feed';
import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';
import { getArenaUrl } from '@/libs/arena/url';
import { cn } from '@/libs/utils/utils';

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
  allTime = false,
  headerAction,
  description,
  className,
  contentClassName,
  preset,
  children,
}: {
  title: string;
  titleContent?: ReactNode;
  allTime?: boolean;
  headerAction?: ReactNode;
  description?: string;
  className?: string;
  contentClassName?: string;
  preset: ArenaHistoryState;
  children: ReactNode;
}) {
  return (
    <Card
      className={cn('min-w-0 gap-0 rounded-none bg-transparent shadow-none', className)}
      role="region"
      aria-label={title}
    >
      <CardHeader className="pb-3">
        <CardTitle className="min-w-0">
          <h2 className={cn('text-lg font-bold', titleContent && 'flex flex-wrap items-center gap-2')}>
            {titleContent ?? title}
          </h2>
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
          <Link href={getArenaUrl(preset)} prefetch={false} overrideDefaults aria-label={`More: ${title}`}>
            More <ArrowRight className="size-4" aria-hidden="true" />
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
}: {
  loadingFallback: ReactNode;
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
      </div>
    );
  if (empty) return <p className="text-sm text-muted-foreground">Nothing here yet.</p>;
  return (
    <>
      {children}
      {error && <p className="mt-3 text-xs text-muted-foreground">Showing the previous rankings.</p>}
    </>
  );
}
