import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { ARENA_SNAPSHOT_DAYS, type ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import { TIMEFRAME } from '@/stores/hot/hot.types';

export function ArenaSummaryCardSkeleton({
  metric,
  timeframe,
}: {
  metric: 'posts' | 'tags' | 'replies';
  timeframe: ArenaSnapshotTimeframe;
}) {
  const buckets =
    timeframe === TIMEFRAME.TODAY ? 25 : timeframe === TIMEFRAME.ALL_TIME ? 31 : ARENA_SNAPSHOT_DAYS[timeframe] + 1;
  const heights = [25, 65, 40, 80, 55, 95, 70, 35];
  return (
    <div role="status" aria-label="Loading activity" aria-busy="true" className="flex w-full items-center gap-4">
      <div className="min-w-0 flex-1 space-y-2" aria-hidden="true">
        <Skeleton className="h-12 w-32 max-w-full" />
        <Skeleton className="h-3 w-32 max-w-full" />
      </div>
      {metric === 'replies' ? (
        <div className="flex size-16 shrink-0 items-center justify-center" aria-hidden="true">
          <Skeleton className="size-16 rounded-full border-8 border-muted bg-transparent" />
        </div>
      ) : (
        <div className="min-w-0 flex-1" aria-hidden="true">
          <div className="flex h-16 items-end justify-between gap-1">
            {Array.from({ length: buckets }, (_, index) => (
              <Skeleton
                key={index}
                className="min-w-0 flex-1 rounded-t-sm rounded-b-none"
                style={{ height: `${heights[index % heights.length]}%` }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
