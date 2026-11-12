import type { GraphBounds } from './SocialGraph.camera';

/** Translate whole connected components, preserving every real link and local layout. */
export function packGraphComponents(
  nodes: { id: string; bounds: GraphBounds }[],
  edges: { source: string; target: string }[],
  width: number,
  height: number,
  gap = 32,
): Map<string, { x: number; y: number }> {
  const neighbors = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  for (const { source, target } of edges) {
    if (!neighbors.has(source) || !neighbors.has(target)) continue;
    neighbors.get(source)!.add(target);
    neighbors.get(target)!.add(source);
  }
  const remaining = new Map(nodes.map((node) => [node.id, node.bounds]));
  const groups: { ids: string[]; bounds: GraphBounds }[] = [];
  for (const { id } of nodes) {
    if (!remaining.has(id)) continue;
    const bounds = { ...remaining.get(id)! };
    const ids: string[] = [];
    const pending = [id];
    while (pending.length) {
      const next = pending.pop()!;
      const rect = remaining.get(next);
      if (!rect) continue;
      remaining.delete(next);
      ids.push(next);
      bounds.left = Math.min(bounds.left, rect.left);
      bounds.right = Math.max(bounds.right, rect.right);
      bounds.top = Math.min(bounds.top, rect.top);
      bounds.bottom = Math.max(bounds.bottom, rect.bottom);
      pending.push(...neighbors.get(next)!);
    }
    groups.push({ ids, bounds });
  }
  if (groups.length < 2 || width <= 0 || height <= 0) return new Map();
  groups.sort((a, b) => b.bounds.bottom - b.bounds.top - (a.bounds.bottom - a.bounds.top));
  const widest = Math.max(...groups.map(({ bounds }) => bounds.right - bounds.left));
  const fullWidth = groups.reduce((sum, { bounds }) => sum + bounds.right - bounds.left + gap, -gap);
  let bestScore = Infinity;
  let best = new Map<string, { x: number; y: number }>();
  // Try shelf widths and choose the composition that fits at the largest scale.
  // Small Arena graphs make this bounded search inexpensive and deterministic.
  for (let step = 0; step <= 32; step++) {
    const rowWidth = widest + ((fullWidth - widest) * step) / 32;
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let usedWidth = 0;
    const offsets = new Map<string, { x: number; y: number }>();
    for (const { ids, bounds } of groups) {
      const w = bounds.right - bounds.left;
      const h = bounds.bottom - bounds.top;
      if (x > 0 && x + w > rowWidth) {
        x = 0;
        y += rowHeight + gap;
        rowHeight = 0;
      }
      for (const id of ids) offsets.set(id, { x: x - bounds.left, y: y - bounds.top });
      usedWidth = Math.max(usedWidth, x + w);
      rowHeight = Math.max(rowHeight, h);
      x += w + gap;
    }
    const usedHeight = y + rowHeight;
    const score = Math.max(usedWidth / width, usedHeight / height);
    if (score >= bestScore) continue;
    bestScore = score;
    best = new Map(
      [...offsets].map(([id, offset]) => [id, { x: offset.x - usedWidth / 2, y: offset.y - usedHeight / 2 }]),
    );
  }
  return best;
}
