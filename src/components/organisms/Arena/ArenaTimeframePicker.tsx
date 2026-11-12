'use client';

import { Calendar, CalendarRange, Clock, Star } from 'lucide-react';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';
import { ArenaFilterMenu } from './ArenaFilterMenu';

export const ARENA_TIMEFRAME_OPTIONS = [
  { value: TIMEFRAME.TODAY, label: 'Today', contextLabel: 'Today', icon: Star },
  { value: TIMEFRAME.THIS_WEEK, label: 'This week', contextLabel: 'This week', icon: CalendarRange },
  { value: TIMEFRAME.THIS_MONTH, label: 'This month', contextLabel: 'This month', icon: Calendar },
  { value: TIMEFRAME.ALL_TIME, label: 'All time', contextLabel: 'All time', icon: Clock },
];

export function ArenaTimeframePicker({
  value,
  onChange,
  available,
  lowercase = false,
}: {
  value: TimeframeType;
  onChange: (value: TimeframeType) => void;
  available?: readonly TimeframeType[];
  lowercase?: boolean;
}) {
  return (
    <ArenaFilterMenu
      label="Timeframe"
      value={value}
      options={ARENA_TIMEFRAME_OPTIONS.map((option) => ({
        ...option,
        disabled: available !== undefined && !available.includes(option.value),
      }))}
      onChange={onChange}
      lowercase={lowercase}
      menuClassName="w-56"
    />
  );
}
