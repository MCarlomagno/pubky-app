import { describe, expect, it } from 'vitest';
import { focusedEdgeAlpha, focusedNodeAlpha, graphHoverFocus } from './SocialGraph.depth';

const edges = [
  { source: 'post', target: 'author' },
  { source: 'post', target: 'tag' },
  { source: 'tag', target: 'other-post' },
];

describe('graph hover focus', () => {
  it('highlights only the hovered node and its immediate neighbors', () => {
    const focus = graphHoverFocus(edges, new Map([['post', 1]]));
    expect([...focus.nodes.keys()].sort()).toEqual(['author', 'post', 'tag']);
    expect(focusedNodeAlpha(0.4, focus.strength, focus.nodes.get('author')!)).toBe(1);
    expect(focusedNodeAlpha(1, focus.strength, focus.nodes.get('other-post') ?? 0)).toBeCloseTo(0.4);
    expect(focusedEdgeAlpha(focus.strength, focus.centers.get('post')!)).toBe(1);
    expect(focusedEdgeAlpha(focus.strength, focus.centers.get('tag') ?? 0)).toBeCloseTo(0.2);
  });

  it('fades back to the original opacity and handles moving between nodes', () => {
    const fading = graphHoverFocus(edges, new Map([['post', 0.5]]));
    expect(focusedNodeAlpha(1, fading.strength, 0)).toBeCloseTo(0.7);
    const moved = graphHoverFocus(
      edges,
      new Map([
        ['post', 0.3],
        ['other-post', 0.7],
      ]),
    );
    expect(moved.nodes.get('tag')).toBe(0.7);
    expect(moved.nodes.get('author')).toBe(0.3);
    const idle = graphHoverFocus(edges, new Map());
    expect(focusedNodeAlpha(0.6, idle.strength, 0)).toBe(0.6);
    expect(focusedEdgeAlpha(idle.strength, 0)).toBe(1);
  });
});
