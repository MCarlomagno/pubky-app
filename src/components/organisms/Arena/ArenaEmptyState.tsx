'use client';

import { Button } from '@/atoms/Button/Button';
import type { ArenaHistoryState } from '@/hooks/useArenaHistory/useArenaHistory.types';
import { cn } from '@/libs/utils/utils';
import { REACH } from '@/stores/home/home.types';
import type { TimeframeType } from '@/stores/hot/hot.types';
import { ARENA_TIMEFRAME_OPTIONS } from './ArenaTimeframePicker';

export type ArenaEmptyFilters = Pick<ArenaHistoryState, 'reach' | 'timeframe' | 'topic'>;

export function ArenaEmptyState({
  message,
  filters,
  onChange,
  availableTimeframes,
  className,
}: {
  message: string;
  filters: ArenaEmptyFilters;
  onChange: (changes: Partial<ArenaEmptyFilters>) => void;
  availableTimeframes?: readonly TimeframeType[];
  className?: string;
}) {
  const currentIndex = ARENA_TIMEFRAME_OPTIONS.findIndex((option) => option.value === filters.timeframe);
  const widerTimeframe = ARENA_TIMEFRAME_OPTIONS.find(
    (option, index) => index > currentIndex && (!availableTimeframes || availableTimeframes.includes(option.value)),
  );
  const canBroaden = filters.reach !== REACH.ALL || widerTimeframe || filters.topic;

  return (
    <div className={cn('space-y-3 text-sm text-muted-foreground', className)}>
      <div role="status" className="space-y-1">
        <p>{message}</p>
        <p className="text-xs">
          {canBroaden ? 'Try broadening a filter to explore more.' : 'Check back as new activity appears.'}
        </p>
      </div>
      {canBroaden && (
        <div className="flex flex-wrap justify-center gap-2 text-foreground">
          {filters.reach !== REACH.ALL && (
            <Button variant="outline" size="sm" onClick={() => onChange({ reach: REACH.ALL })}>
              Try Everyone
            </Button>
          )}
          {widerTimeframe && (
            <Button
              variant="outline"
              size="sm"
              title={`Show ${widerTimeframe.label.toLowerCase()}`}
              onClick={() => onChange({ timeframe: widerTimeframe.value })}
            >
              Expand timeframe
            </Button>
          )}
          {filters.topic && (
            <Button variant="outline" size="sm" onClick={() => onChange({ topic: null })}>
              Clear topic
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
