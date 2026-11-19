import { describe, expect, it, vi } from 'vitest';
import { resolveArenaPostTaggers } from './taggers';

const tag = (label: string, taggers: string[], count = taggers.length) => ({ label, taggers, taggers_count: count });
const input = { author: 'author', postId: 'post', total: 3, preview: [tag('one', ['a', 'b']), tag('two', ['a'])] };

describe('tag attribution on selected posts', () => {
  it('reuses complete previews and counts different labels separately', async () => {
    const request = vi.fn();
    expect(await resolveArenaPostTaggers({ ...input, request })).toEqual([
      { id: 'a', count: 2 },
      { id: 'b', count: 1 },
    ]);
    expect(request).not.toHaveBeenCalled();
  });
  it('loads omitted labels with a single expanded request', async () => {
    const request = vi.fn().mockResolvedValue(input.preview);
    expect(await resolveArenaPostTaggers({ ...input, preview: input.preview.slice(0, 1), request })).toEqual([
      { id: 'a', count: 2 },
      { id: 'b', count: 1 },
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('v0/post/author/post/tags?limit_tags=100&limit_taggers=100&skip_tags=0');
  });
  it('paginates tags and taggers instead of counting the capped sample as complete', async () => {
    const ids = Array.from({ length: 101 }, (_, i) => `person-${i}`);
    const labels = Array.from({ length: 100 }, (_, i) => tag(`label-${i}`, ['a']));
    const request = vi
      .fn()
      .mockResolvedValueOnce(labels)
      .mockResolvedValueOnce([tag('a/b & c', ids.slice(0, 100), 101)])
      .mockResolvedValueOnce({ users: ids.slice(0, 100) })
      .mockResolvedValueOnce({ users: ids.slice(100) });
    const result = await resolveArenaPostTaggers({ ...input, total: 201, preview: [], request });
    expect(result?.find(({ id }) => id === 'a')?.count).toBe(100);
    expect(result?.find(({ id }) => id === 'person-100')?.count).toBe(1);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      'v0/post/author/post/tags?limit_tags=100&limit_taggers=100&skip_tags=0',
      'v0/post/author/post/tags?limit_tags=100&limit_taggers=100&skip_tags=100',
      'v0/post/author/post/taggers/a%2Fb%20%26%20c?limit=100&skip=0',
      'v0/post/author/post/taggers/a%2Fb%20%26%20c?limit=100&skip=100',
    ]);
  });
  it.each([[], [tag('one', ['a'])], [tag('one', ['a', 'b']), tag('one', ['a'])], { malformed: true }])(
    'does not return a partial or inconsistent attribution: %j',
    async (page) => {
      const request = vi.fn().mockResolvedValue(page);
      expect(await resolveArenaPostTaggers({ ...input, preview: [], request })).toBeNull();
    },
  );
  it('makes no request for untagged posts', async () => {
    const request = vi.fn();
    expect(await resolveArenaPostTaggers({ ...input, total: 0, request })).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });
});
