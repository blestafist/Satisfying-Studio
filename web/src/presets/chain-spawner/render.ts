import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { COLOR_BUCKETS, TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { ChainSpawnerParameters } from './schema.ts';

function buildPalette(name: string): readonly string[] {
  if (name === 'vivid') {
    return Array.from({ length: COLOR_BUCKETS }, (_, i) => {
      const base = ['#ff4d2e', '#ffbe0b', '#2ec4b6', '#3a86ff', '#8338ec', '#ff006e'];
      return base[i % base.length]!;
    });
  }
  if (name === 'neon') {
    return Array.from({ length: COLOR_BUCKETS }, (_, i) => {
      const base = ['#39ff14', '#00f0ff', '#ff2fd6', '#fff200', '#ff6b00', '#a855f7'];
      return base[i % base.length]!;
    });
  }
  if (name === 'pastel') {
    return Array.from({ length: COLOR_BUCKETS }, (_, i) => `hsl(${Math.round((i / COLOR_BUCKETS) * 360)} 85% 78%)`);
  }
  return Array.from({ length: COLOR_BUCKETS }, (_, i) => `hsl(${Math.round((i / COLOR_BUCKETS) * 360)} 95% 58%)`);
}

const paletteCache = new Map<string, readonly string[]>();

function getPalette(name: string): readonly string[] {
  let cached = paletteCache.get(name);
  if (!cached) {
    cached = buildPalette(name);
    paletteCache.set(name, cached);
  }
  return cached;
}

// Pre-allocated per-bucket index storage reused every frame (avoids GC pressure).
// Sized for the maximum allowed dots (checked/grown lazily).
let _bucketData: Uint16Array | null = null;        // flat [bucket0 indices … | bucket1 indices … | …]
let _bucketCounts = new Uint16Array(COLOR_BUCKETS); // how many entries in each bucket this frame
let _bucketCapacity = 0;                            // total slots in _bucketData

function ensureBucketCapacity(n: number): Uint16Array {
  if (_bucketData === null || n > _bucketCapacity) {
    _bucketCapacity = n + 128; // over-allocate slightly
    _bucketData = new Uint16Array(COLOR_BUCKETS * _bucketCapacity);
  }
  return _bucketData;
}

export function drawChainSpawner(
  ctx: CanvasRenderingContext2D,
  world: ReturnType<typeof createWorld>,
  physics: ChainSpawnerParameters,
  visual: Parameters,
  _frameTick: number,
  background?: BackgroundImage | null,
) {
  const { width, height } = ctx.canvas;
  const extent = physics.outsideMode === 'clamp' ? physics.arena * 1.06 + 44 : physics.arena + 44;
  const scale = Math.min(width, height) / (2 * extent);
  const palette = getPalette(String(visual.palette));
  const arenaColor = String(visual.arenaColor);
  const hunterColor = String(visual.hunterColor);
  const centerAlpha = Number(visual.centerRingAlpha);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  // O(N) single pass: sort dot indices into per-color buckets, then draw each bucket in one path.
  const n = world.count;
  const r = physics.dotRadius;
  const { xs, ys, colors } = world;

  const bucketData = ensureBucketCapacity(n);
  _bucketCounts.fill(0);

  // Single O(N) pass — assign each dot index to its bucket
  for (let i = 0; i < n; i++) {
    const c = colors[i]!;
    const slot = c * _bucketCapacity + _bucketCounts[c]!;
    bucketData[slot] = i;
    _bucketCounts[c]!++;
  }

  // Draw each non-empty bucket as a single filled path
  for (let c = 0; c < COLOR_BUCKETS; c++) {
    const cnt = _bucketCounts[c]!;
    if (cnt === 0) continue;
    const base = c * _bucketCapacity;
    ctx.beginPath();
    for (let j = 0; j < cnt; j++) {
      const i = bucketData[base + j]!;
      const x = xs[i]!;
      const y = ys[i]!;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, TAU);
    }
    ctx.fillStyle = palette[c]!;
    ctx.fill();
  }

  // Translucent spawn circle in the center.
  ctx.save();
  ctx.globalAlpha = centerAlpha * 0.25;
  ctx.fillStyle = arenaColor;
  ctx.beginPath();
  ctx.arc(0, 0, physics.spawnRadius, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = centerAlpha;
  ctx.strokeStyle = arenaColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Large outer white circle.
  ctx.strokeStyle = arenaColor;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena, 0, TAU);
  ctx.stroke();

  // Large white hunter ball.
  ctx.fillStyle = hunterColor;
  ctx.beginPath();
  ctx.arc(world.hunter.x, world.hunter.y, world.hunter.r, 0, TAU);
  ctx.fill();

  // Counter above the circle (skip on tiny thumbnails).
  if (visual.showCounter === 'yes' && width >= 240) {
    ctx.fillStyle = arenaColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = '700 38px system-ui, sans-serif';
    ctx.fillText(`Number of balls : ${n}`, 0, -physics.arena - 26);
  }

  ctx.restore();
}
