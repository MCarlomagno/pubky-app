import { COLORS } from '@/config/theme';
import type { SocialGraphVisualEdge } from '@/libs/graph/graph.utils';
import { hexToRgba } from '@/libs/utils/utils';

export const GRAPH_DEPTH_HOVER_SCALE = 1.12;
const SPRITE_SCALE = 2;
const PADDING = 40;
const CACHE_LIMIT = 96;
type DepthSprite = { resting: HTMLCanvasElement; raised: HTMLCanvasElement; lighting: HTMLCanvasElement };
const sprites = new Map<string, DepthSprite>();

/** Only shapes receive lighting; glyphs and labels are painted afterward. */
export function paintSurfaceLighting(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number | number[],
  light: string,
  surface: 'node' | 'chip' = 'node',
) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
  const isChip = surface === 'chip';
  const gradient = ctx.createLinearGradient(x, y, isChip ? x : x + width * 0.65, y + height);
  gradient.addColorStop(0, hexToRgba(light, isChip ? 0.07 : 0.16));
  gradient.addColorStop(0.48, hexToRgba(light, 0));
  gradient.addColorStop(1, hexToRgba(COLORS.background, isChip ? 0.06 : 0.18));
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);
  if (!isChip) {
    ctx.strokeStyle = hexToRgba(light, 0.12);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function depthSprite(width: number, height: number, radius: number, light: string): DepthSprite | null {
  if (typeof document === 'undefined') return null;
  const key = `${width}|${height}|${radius}|${light}`;
  const cached = sprites.get(key);
  if (cached) return cached;
  const canvases = Array.from({ length: 3 }, () => document.createElement('canvas'));
  for (const [index, canvas] of canvases.entries()) {
    canvas.width = Math.ceil((width + PADDING * 2) * SPRITE_SCALE);
    canvas.height = Math.ceil((height + PADDING * 2) * SPRITE_SCALE);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    if (index === 2) {
      paintSurfaceLighting(ctx, PADDING, PADDING, width, height, radius, light);
    } else {
      // Rasterize blur once, never per frame or on text.
      ctx.shadowColor = hexToRgba(COLORS.background, index === 0 ? 0.7 : 0.9);
      ctx.shadowBlur = (index === 0 ? 8 : 16) * SPRITE_SCALE;
      ctx.shadowOffsetY = (index === 0 ? 3 : 8) * SPRITE_SCALE;
      ctx.beginPath();
      ctx.roundRect(PADDING, PADDING, width, height, radius);
      ctx.fillStyle = COLORS.background;
      ctx.fill();
    }
  }
  const sprite = { resting: canvases[0], raised: canvases[1], lighting: canvases[2] };
  sprites.set(key, sprite);
  if (sprites.size > CACHE_LIMIT) sprites.delete(sprites.keys().next().value!);
  return sprite;
}

export function paintNodeDepth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  light: string,
  hover: number,
  layer: 'shadow' | 'lighting',
) {
  const sprite = depthSprite(width, height, radius, light);
  if (!sprite) return;
  const draw = (canvas: HTMLCanvasElement) =>
    ctx.drawImage(canvas, x - PADDING, y - PADDING, width + PADDING * 2, height + PADDING * 2);
  ctx.save();
  const alpha = ctx.globalAlpha;
  if (layer === 'lighting') {
    ctx.globalAlpha = alpha * (0.75 + hover * 0.25);
    draw(sprite.lighting);
  } else {
    ctx.globalAlpha = alpha * (1 - hover);
    draw(sprite.resting);
    if (hover > 0) {
      ctx.globalAlpha = alpha * hover;
      draw(sprite.raised);
    }
  }
  ctx.restore();
}

/** Retain fading-out neighborhoods so leaving a node eases back to the full graph. */
export function graphHoverFocus(
  edges: Pick<SocialGraphVisualEdge, 'source' | 'target'>[],
  amounts: ReadonlyMap<string, number>,
) {
  const nodes = new Map(amounts);
  let strength = 0;
  for (const amount of amounts.values()) strength = Math.max(strength, amount);
  for (const { source, target } of edges) {
    const from = amounts.get(source) ?? 0;
    const to = amounts.get(target) ?? 0;
    if (from > 0) nodes.set(target, Math.max(nodes.get(target) ?? 0, from));
    if (to > 0) nodes.set(source, Math.max(nodes.get(source) ?? 0, to));
  }
  return { strength, nodes, centers: amounts };
}

export function focusedNodeAlpha(base: number, strength: number, connected: number) {
  return base + (1 - base) * connected - base * 0.6 * Math.max(0, strength - connected);
}

export function focusedEdgeAlpha(strength: number, connected: number) {
  return 1 - 0.8 * Math.max(0, strength - connected);
}
