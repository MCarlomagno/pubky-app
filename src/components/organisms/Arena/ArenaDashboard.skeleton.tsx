import { Card } from '@/atoms/Card/Card';
import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { ARENA_DASHBOARD_INFLUENTIAL_LIMIT, ARENA_DASHBOARD_TOPICS_LIMIT } from '@/libs/arena/dashboard';
import { FullUserListItemSkeleton } from '@/organisms/FullUserListItemSkeleton/FullUserListItemSkeleton';
import { PostContentBaseSkeleton } from '@/organisms/PostContentBase/PostContentBase.skeleton';

export function ArenaDashboardTopicsSkeleton() {
  const widths = ['w-28', 'w-24', 'w-32', 'w-36', 'w-28'];
  return (
    <div role="status" aria-label="Loading topics" aria-busy="true">
      <ol aria-hidden="true" className="space-y-3 py-1">
        {Array.from({ length: ARENA_DASHBOARD_TOPICS_LIMIT }, (_, index) => (
          <li key={index} className="flex items-center gap-px">
            <Skeleton className="h-8 w-8 rounded-r-none" />
            <Skeleton className={`h-8 max-w-full rounded-l-none ${widths[index % widths.length]}`} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ArenaDashboardPeopleSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading rankings"
      aria-busy="true"
      className="[&_[data-slot=user-stats]>div]:w-12 [&_[data-slot=user-stats]>div]:items-end"
    >
      <ol aria-hidden="true" className="divide-y divide-border/50">
        {Array.from({ length: ARENA_DASHBOARD_INFLUENTIAL_LIMIT }, (_, index) => (
          <li key={index} className="py-2.5 first:pt-0 last:pb-0">
            <FullUserListItemSkeleton showTags={false} />
          </li>
        ))}
      </ol>
    </div>
  );
}

type ArenaSummaryPostSkeletonVariant = 'full' | 'article' | 'compact';

export function ArenaSummaryPostSkeleton({ variant = 'compact' }: { variant?: ArenaSummaryPostSkeletonVariant }) {
  return (
    <Card className="min-w-0 gap-3 rounded-md p-4 shadow-none" data-arena-post-skeleton aria-hidden="true">
      <div className="flex min-w-0 items-center gap-3">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Skeleton className="h-4 w-32 max-w-full" />
          <Skeleton className="h-3 w-16" />
        </div>
      </div>
      {variant === 'article' && <Skeleton className="h-5 w-4/5" />}
      <PostContentBaseSkeleton />
      {variant === 'full' && (
        <div className="pt-3">
          <PostContentBaseSkeleton />
        </div>
      )}
    </Card>
  );
}

export function ArenaDashboardPostsSkeleton({
  count,
  variant,
}: {
  count: number;
  variant: ArenaSummaryPostSkeletonVariant;
}) {
  return (
    <div role="status" aria-label="Loading posts" aria-busy="true">
      <ol aria-hidden="true" className="space-y-3">
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>
            <ArenaSummaryPostSkeleton variant={variant} />
          </li>
        ))}
      </ol>
    </div>
  );
}
