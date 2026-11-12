'use client';

import { useHotTags } from '@/hooks/useHotTags/useHotTags';
import { ARENA_TOPIC_LIMIT } from '@/libs/arena/arena';
import type { ArenaSnapshotTimeframe } from '@/libs/arena/dashboard';
import { ARENA_REACH_OPTIONS, type ArenaReach } from '@/libs/arena/reach';
import { ArenaTagPicker } from './ArenaTagPicker';
import type { ArenaTagPickerProps } from './ArenaTagPicker.types';
import { ARENA_TIMEFRAME_OPTIONS } from './ArenaTimeframePicker';

export function ArenaDashboardTagPicker({
  timeframe,
  reach,
  ...props
}: Pick<ArenaTagPickerProps, 'topic' | 'onTopic'> & { timeframe: ArenaSnapshotTimeframe; reach: ArenaReach }) {
  const { rawTags } = useHotTags({
    timeframe,
    reach: ARENA_REACH_OPTIONS.find((option) => option.value === reach)?.hotReach,
    limit: ARENA_TOPIC_LIMIT,
  });
  return (
    <ArenaTagPicker
      {...props}
      topics={rawTags}
      timeframeLabel={ARENA_TIMEFRAME_OPTIONS.find((option) => option.value === timeframe)?.label ?? 'This month'}
    />
  );
}
