import { describe, expect, it } from 'vitest';
import { packGraphComponents } from './SocialGraph.layout';

describe('disconnected graph composition', () => {
  const nodes = Array.from({ length: 6 }, (_, index) => ({
    id: String(index),
    bounds: { left: index * 1000, right: index * 1000 + 100, top: 0, bottom: 100 },
  }));

  it('packs isolated groups into the available aspect ratio without overlap', () => {
    for (const [width, height] of [
      [600, 300],
      [300, 600],
    ]) {
      const offsets = packGraphComponents(nodes, [], width, height);
      const rects = nodes.map(({ id, bounds }) => {
        const offset = offsets.get(id)!;
        return {
          left: bounds.left + offset.x,
          right: bounds.right + offset.x,
          top: bounds.top + offset.y,
          bottom: bounds.bottom + offset.y,
        };
      });
      const w = Math.max(...rects.map((rect) => rect.right)) - Math.min(...rects.map((rect) => rect.left));
      const h = Math.max(...rects.map((rect) => rect.bottom)) - Math.min(...rects.map((rect) => rect.top));
      expect(width > height ? w > h : h > w).toBe(true);
      expect(w).toBeLessThan(width);
      expect(h).toBeLessThan(height);
      for (let i = 0; i < rects.length; i++) {
        for (const other of rects.slice(i + 1)) {
          const rect = rects[i];
          expect(
            rect.right + 32 <= other.left ||
              other.right + 32 <= rect.left ||
              rect.bottom + 32 <= other.top ||
              other.bottom + 32 <= rect.top,
          ).toBe(true);
        }
      }
    }
  });

  it('moves connected nodes together and leaves a single component alone', () => {
    const edges = [{ source: '0', target: '1' }];
    const offsets = packGraphComponents(nodes, edges, 800, 600);
    expect(offsets.get('0')).toEqual(offsets.get('1'));
    expect(packGraphComponents(nodes.slice(0, 2), edges, 800, 600).size).toBe(0);
    expect(packGraphComponents([], [], 800, 600).size).toBe(0);
  });
});
