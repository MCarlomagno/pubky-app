import { describe, expect, it } from 'vitest';
import { ARENA_PEOPLE } from '@/libs/arena/people';
import { CONTENT } from '@/stores/home/home.types';
import { TIMEFRAME } from '@/stores/hot/hot.types';
import { normalizeArenaFilters } from './filters';

describe('Arena filter transitions', () => {
  it.each([
    ['metric', 'active', CONTENT.ALL, 'active', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['metric', 'posts', 'arena-tags', 'posts', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['metric', 'reposts', ARENA_PEOPLE, 'reposts', CONTENT.ALL, TIMEFRAME.THIS_MONTH],
    ['metric', 'gems', ARENA_PEOPLE, 'gems', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['metric', 'gems', 'arena-tags', 'gems', 'arena-tags', TIMEFRAME.THIS_MONTH],
    ['content', 'gems', ARENA_PEOPLE, 'gems', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['content', 'gems', 'arena-tags', 'gems', 'arena-tags', TIMEFRAME.THIS_MONTH],
    ['restore', 'gems', 'arena-tags', 'gems', 'arena-tags', TIMEFRAME.THIS_MONTH],
    ['restore', 'gems', ARENA_PEOPLE, 'gems', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['content', 'reposts', ARENA_PEOPLE, 'active', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['content', 'posts', CONTENT.ALL, 'popular', CONTENT.ALL, TIMEFRAME.THIS_MONTH],
    ['content', 'active', 'arena-tags', 'popular', 'arena-tags', TIMEFRAME.THIS_MONTH],
    ['restore', 'reposts', ARENA_PEOPLE, 'popular', ARENA_PEOPLE, TIMEFRAME.ALL_TIME],
    ['restore', 'active', CONTENT.ALL, 'active', ARENA_PEOPLE, TIMEFRAME.THIS_MONTH],
    ['restore', 'active', 'arena-tags', 'popular', 'arena-tags', TIMEFRAME.THIS_MONTH],
  ] as const)(
    '%s: %s with %s preserves a valid selection',
    (changed, metric, content, nextMetric, nextContent, timeframe) => {
      const state = { metric, content, timeframe: TIMEFRAME.THIS_MONTH, topic: 'pubky' };
      expect(normalizeArenaFilters(state, changed)).toEqual({
        metric: nextMetric,
        content: nextContent,
        timeframe,
        topic: 'pubky',
      });
      expect(state.timeframe).toBe(TIMEFRAME.THIS_MONTH);
    },
  );

  it.each(['metric', 'content', 'restore'] as const)('uses all time for popular people through %s', (changed) => {
    expect(
      normalizeArenaFilters({ metric: 'popular', content: ARENA_PEOPLE, timeframe: TIMEFRAME.TODAY }, changed)
        .timeframe,
    ).toBe(TIMEFRAME.ALL_TIME);
  });
});
