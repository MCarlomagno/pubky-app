import { Skeleton } from '@/atoms/Skeleton/Skeleton';
import { ARENA_DASHBOARD_RANK_LIMIT } from '@/libs/arena/dashboard';
import { cn } from '@/libs/utils/utils';
import styles from './Arena.module.css';
import { ArenaFloorSkeleton } from './ArenaFloor';

export function ArenaDashboardVisualsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading conversation starters"
      aria-busy="true"
      className={cn('h-135', styles.arena)}
    >
      <div className={cn(styles.stage, styles.compactStage)} aria-hidden="true">
        <svg className="absolute inset-0 size-full stroke-border" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M50 35V54L22 69M50 54L73 83" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        <ArenaFloorSkeleton renderLimit={ARENA_DASHBOARD_RANK_LIMIT} showMedia />
        <div className={styles.topics}>
          <div className={styles.topic}>
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      </div>
    </div>
  );
}
