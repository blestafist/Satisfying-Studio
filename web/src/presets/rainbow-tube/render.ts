import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP, TICKS_PER_SECOND } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { TAU } from './physics.ts';
import type { TrailSample, createWorld } from './physics.ts';
import type { TubeParameters } from './schema.ts';

type World = ReturnType<typeof createWorld>;

const CORE_FILL = '#07070c';
const TRAIL_HUES = Array.from({ length: 360 }, (_, h) => `hsl(${h} 95% 60%)`);
const RING_HUES = Array.from({ length: 360 }, (_, h) => `hsl(${h} 96% 62%)`);
const BALL_HUES = Array.from({ length: 360 }, (_, h) => `hsl(${h} 96% 66%)`);

type Chunk = {
  bucket: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  startIdx: number;
  firstTick: number;
  drawnUpTo: number;
  partial: boolean;
};

type TrailCache = {
  key: string;
  box: number;
  chunkTicks: number;
  chunks: Chunk[];
  pool: HTMLCanvasElement[];
};

const cache = new WeakMap<World, TrailCache>();

function hueIndex(tick: number, hueShift: number, hueSpeed: number) {
  return ((Math.round(hueShift + tick * STEP * hueSpeed) % 360) + 360) % 360;
}

function drawTubeSpan(ctx: CanvasRenderingContext2D, trail: readonly TrailSample[], from: number, to: number, hueShift: number, hueSpeed: number) {
  ctx.fillStyle = CORE_FILL;
  for (let i = from; i < to; i++) {
    const pt = trail[i]!;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = TRAIL_HUES[hueIndex(pt.tick, hueShift, hueSpeed)]!;
    ctx.lineWidth = Math.max(1.5, pt.r * 0.16);
    ctx.stroke();
  }
}

function drawRibbonSpan(ctx: CanvasRenderingContext2D, trail: readonly TrailSample[], from: number, to: number, hueShift: number, hueSpeed: number) {
  ctx.lineCap = 'round';
  for (let i = Math.max(from, 1); i < to; i++) {
    const a = trail[i - 1]!;
    const b = trail[i]!;
    ctx.strokeStyle = TRAIL_HUES[hueIndex(b.tick, hueShift, hueSpeed)]!;
    ctx.lineWidth = b.r * 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function allocChunk(cacheState: TrailCache, bucket: number, startIdx: number, firstTick: number): Chunk | null {
  const canvas = cacheState.pool.pop() ?? document.createElement('canvas');
  canvas.width = cacheState.box;
  canvas.height = cacheState.box;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const scale = cacheState.box / 680;
  ctx.setTransform(scale, 0, 0, scale, cacheState.box / 2, cacheState.box / 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return { bucket, canvas, ctx, startIdx, firstTick, drawnUpTo: startIdx, partial: false };
}

function resetChunkCanvas(chunk: Chunk, box: number) {
  chunk.ctx.save();
  chunk.ctx.setTransform(1, 0, 0, 1, 0, 0);
  chunk.ctx.clearRect(0, 0, box, box);
  chunk.ctx.restore();
}

function drawCachedTrail(
  ctx: CanvasRenderingContext2D,
  world: World,
  width: number,
  height: number,
  start: number,
  end: number,
  style: string,
  trailSeconds: number,
  hueShift: number,
  hueSpeed: number,
) {
  const box = Math.min(width, height);
  const chunkTicks = Math.max(120, Math.ceil(trailSeconds * TICKS_PER_SECOND / 6));
  const key = `${box}|${style}|${trailSeconds}|${hueShift}|${hueSpeed}`;
  const existing = cache.get(world);

  const firstTick = world.trail[start]?.tick ?? 0;
  const lastChunk = existing?.chunks[existing.chunks.length - 1];
  const needsReset = !existing || existing.key !== key || (lastChunk && world.trail[end - 1]?.tick !== undefined && lastChunk.bucket * chunkTicks > world.trail[end - 1]!.tick);
  let state: TrailCache;
  if (needsReset) {
    if (existing) {
      for (const c of existing.chunks) existing.pool.push(c.canvas);
    }
    state = { key, box, chunkTicks, chunks: [], pool: existing?.pool ?? [] };
    cache.set(world, state);
  } else {
    state = existing;
  }

  const minBucket = Math.floor(firstTick / chunkTicks);
  while (state.chunks.length > 0 && state.chunks[0]!.bucket < minBucket) {
    const expired = state.chunks.shift()!;
    state.pool.push(expired.canvas);
  }

  let cursor = start;
  const drawSpan = style === 'ribbon' ? drawRibbonSpan : drawTubeSpan;

  let chunkIdx = 0;
  while (cursor < end) {
    const spanFirstTick = world.trail[cursor]!.tick;
    const bucket = Math.floor(spanFirstTick / chunkTicks);
    const bucketEndTick = (bucket + 1) * chunkTicks;
    let spanEnd = cursor + 1;
    while (spanEnd < end && world.trail[spanEnd]!.tick < bucketEndTick) spanEnd++;

    let chunk = state.chunks[chunkIdx];
    while (chunk && chunk.bucket < bucket) {
      state.pool.push(state.chunks.splice(chunkIdx, 1)[0]!.canvas);
      chunk = state.chunks[chunkIdx];
    }

    if (!chunk || chunk.bucket !== bucket) {
      const created = allocChunk(state, bucket, cursor, spanFirstTick);
      if (!created) break;
      state.chunks.splice(chunkIdx, 0, created);
      chunk = created;
    }

    const isOldestPartial = chunkIdx === 0 && start > 0;
    if (chunk.firstTick !== spanFirstTick || isOldestPartial || chunk.partial) {
      resetChunkCanvas(chunk, box);
      chunk.startIdx = cursor;
      chunk.firstTick = spanFirstTick;
      chunk.partial = isOldestPartial;
      drawSpan(chunk.ctx, world.trail, cursor, spanEnd, hueShift, hueSpeed);
      chunk.drawnUpTo = spanEnd;
    } else {
      if (chunk.startIdx !== cursor) {
        chunk.drawnUpTo += cursor - chunk.startIdx;
        chunk.startIdx = cursor;
      }
      if (chunk.drawnUpTo < spanEnd) {
        drawSpan(chunk.ctx, world.trail, chunk.drawnUpTo, spanEnd, hueShift, hueSpeed);
        chunk.drawnUpTo = spanEnd;
      }
    }

    cursor = spanEnd;
    chunkIdx++;
  }

  const offsetX = (width - box) / 2;
  const offsetY = (height - box) / 2;
  ctx.save();
  ctx.resetTransform();
  for (const chunk of state.chunks) ctx.drawImage(chunk.canvas, offsetX, offsetY);
  ctx.restore();
}

export function drawRainbowTube(
  ctx: CanvasRenderingContext2D,
  world: World,
  physics: TubeParameters,
  visual: Parameters,
  frameTick: number,
  background?: BackgroundImage | null,
) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const trailSeconds = Number(visual.trail);
  const trailStyle = String(visual.trailStyle);
  const hueSpeed = Number(visual.hueSpeed);
  const hueShift = Number(visual.hueShift);
  const glow = Number(visual.glow);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  if (trailSeconds > 0 && world.trail.length > 0) {
    const cutoff = frameTick - trailSeconds * TICKS_PER_SECOND;
    let start = 0;
    while (start < world.trail.length && world.trail[start]!.tick < cutoff) start++;
    let end = world.trail.length;
    while (end > start && world.trail[end - 1]!.tick > frameTick) end--;

    if (trailStyle === 'dots') {
      const span = Math.max(1, trailSeconds * TICKS_PER_SECOND);
      const step = Math.max(1, Math.ceil((end - start) / 400));
      for (let i = start; i < end; i += step) {
        const pt = world.trail[i]!;
        const life = Math.max(0, 1 - (frameTick - pt.tick) / span);
        ctx.globalAlpha = life * 0.45;
        ctx.fillStyle = TRAIL_HUES[hueIndex(pt.tick, hueShift, hueSpeed)]!;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.55 * life), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (typeof document !== 'undefined') {
      drawCachedTrail(ctx, world, width, height, start, end, trailStyle, trailSeconds, hueShift, hueSpeed);
    } else if (trailStyle === 'ribbon') {
      drawRibbonSpan(ctx, world.trail, start, end, hueShift, hueSpeed);
    } else {
      drawTubeSpan(ctx, world.trail, start, end, hueShift, hueSpeed);
    }
  }

  const ringStroke = visual.ringSync === 'fixed'
    ? String(visual.ringColor)
    : RING_HUES[hueIndex(world.lastBounceTick, hueShift, hueSpeed)]!;
  ctx.strokeStyle = ringStroke;
  ctx.lineWidth = physics.thickness;
  if (glow > 0) {
    ctx.shadowColor = ringStroke;
    ctx.shadowBlur = glow * scale * 1.5;
  }
  ctx.beginPath();
  ctx.arc(0, 0, physics.arena, 0, TAU);
  ctx.stroke();

  const ballColor = BALL_HUES[hueIndex(frameTick, hueShift, hueSpeed)]!;
  ctx.fillStyle = ballColor;
  if (glow > 0) {
    ctx.shadowColor = ballColor;
    ctx.shadowBlur = glow * scale * 1.8;
  }
  ctx.beginPath();
  ctx.arc(world.ball.x, world.ball.y, world.ball.r, 0, TAU);
  ctx.fill();
  ctx.restore();
}
