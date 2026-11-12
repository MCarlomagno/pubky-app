import type { ArenaMetric } from '@/libs/arena/arena';
import { ARENA_PEOPLE, type ArenaPeopleMetric } from '@/libs/arena/people';
import { CONTENT, type ContentType } from '@/stores/home/home.types';
import { TIMEFRAME, type TimeframeType } from '@/stores/hot/hot.types';

interface ArenaFilters {
  metric: ArenaMetric | ArenaPeopleMetric;
  content: ContentType | typeof ARENA_PEOPLE | 'arena-tags';
  timeframe: TimeframeType;
}

/** Changing a control preserves that choice; restoring a URL repairs invalid combinations. */
export function normalizeArenaFilters<T extends ArenaFilters>(
  state: T,
  changed: 'metric' | 'content' | 'restore' = 'restore',
): T {
  let { metric, content, timeframe } = state;
  if (changed === 'metric') {
    if (metric === 'active' || metric === 'posts') content = ARENA_PEOPLE;
    else if (
      (content === ARENA_PEOPLE && metric === 'reposts') ||
      (metric === 'gems' && (content === ARENA_PEOPLE || content === 'arena-tags'))
    )
      content = CONTENT.ALL;
  } else if (changed === 'content') {
    if (content === 'arena-tags') metric = 'popular';
    else if (content === ARENA_PEOPLE && (metric === 'reposts' || metric === 'gems')) metric = 'active';
    else if (content !== ARENA_PEOPLE && (metric === 'active' || metric === 'posts')) metric = 'popular';
  } else {
    if (content === 'arena-tags') metric = 'popular';
    else if (metric === 'active' || metric === 'posts') content = ARENA_PEOPLE;
    else if (content === ARENA_PEOPLE && (metric === 'reposts' || metric === 'gems')) metric = 'popular';
  }
  if (content === ARENA_PEOPLE && metric === 'popular') timeframe = TIMEFRAME.ALL_TIME;
  return { ...state, metric, content, timeframe };
}
