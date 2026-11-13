import { expect, it } from 'vitest';
import type { ArenaIdea } from '@/libs/arena/arena';
import type { NexusTag } from '@/services/nexus/nexus.types';
import { hasCompleteArenaTags, rankArenaUndiscoveredTags } from './tags';

const post = (id: string, replies = 0): ArenaIdea => ({
  id,
  author: 'author',
  kind: 'short',
  preview: '',
  indexedAt: 0,
  tags: 1,
  replies,
  reposts: 0,
  replyTo: null,
});
const tag = (label: string): NexusTag => ({ label, taggers: ['one', 'two'], taggers_count: 2, relationship: false });

it('counts each post once and excludes tags on three posts even when their score is highest', () => {
  const first = post('one', 1);
  const ideas = [first, first, post('two', 2), post('three', 20)];
  const tags = new Map([
    ['one', [tag('rare'), tag('rare'), tag('common')]],
    ['two', [tag('rare'), tag('single'), tag('common')]],
    ['three', [tag('common')]],
  ]);
  expect(rankArenaUndiscoveredTags(ideas, tags)).toEqual([
    { label: 'rare', tagged_count: 2, score: 14, taggers_id: ['one', 'two'], taggers_count: 2 },
    { label: 'single', tagged_count: 1, score: 9, taggers_id: ['one', 'two'], taggers_count: 2 },
  ]);
});

it('uses stable label ordering for ties and limits results to ten', () => {
  const tags = Array.from({ length: 12 }, (_, i) => tag(`tag${String(i).padStart(2, '0')}`)).reverse();
  expect(rankArenaUndiscoveredTags([post('one')], new Map([['one', tags]])).map(({ label }) => label)).toEqual(
    [...tags]
      .reverse()
      .slice(0, 10)
      .map(({ label }) => label),
  );
});

it('requires all distinct labels, not a full list of people who applied them', () => {
  expect(hasCompleteArenaTags(null, 1)).toBe(false);
  expect(hasCompleteArenaTags({ id: 'one', tags: [tag('rare'), tag('rare')] }, 2)).toBe(false);
  expect(hasCompleteArenaTags({ id: 'one', tags: [tag('rare')] }, 1)).toBe(true);
});
