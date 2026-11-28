import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { RECENT_LIMIT, TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import { halfExtent } from './schema.ts';
import type { FieldParameters } from './schema.ts';

type World = ReturnType<typeof createWorld>;
const BANDS = 48;
// Hue bands depend only on the field and live colour options; recompute when those change.
const cache = new WeakMap<World, { key: string; bands: Uint8Array }>();

function hueOf(mode: string, x: number, y: number, extent: number, hx: number, hy: number) {
  const d = Math.hypot(x, y) / extent, a = (Math.atan2(y, x) / TAU + 1) % 1;
  switch (mode) {
    case 'spiral': return a + d;
    case 'horizontal': return (y + hy) / (2 * hy);
    case 'vertical': return (x + hx) / (2 * hx);
    case 'angular': return a;
    case 'checker': return (Math.floor(x / 48) + Math.floor(y / 48)) & 1 ? 0.5 : 0;
    case 'noise': return 0.5 + (Math.sin(x * 0.013 + 1.7) + Math.sin(y * 0.017) + Math.sin((x - y) * 0.009 + 0.4)) / 6;
    default: return d;
  }
}

function bandsFor(world: World, physics: FieldParameters, mode: string, reverse: boolean) {
  const key = `${mode}|${reverse}`;
  const hit = cache.get(world);
  if (hit?.key === key) return hit.bands;
  const [hx, hy] = halfExtent(physics);
  const extent = Math.max(hx, hy);
  const bands = new Uint8Array(world.total);
  for (let i = 0; i < world.total; i++) {
    const h = hueOf(mode, world.xs[i]!, world.ys[i]!, extent, hx, hy);
    const t = ((reverse ? -h : h) % 1 + 1) % 1;
    bands[i] = Math.min(BANDS - 1, Math.floor(t * BANDS));
  }
  cache.set(world, { key, bands });
  return bands;
}

type GridCache = {
  key: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  alive: number;
  lastTick: number;
};

const gridCache = new WeakMap<World, GridCache>();

function renderGridTo(
  ctx: CanvasRenderingContext2D,
  world: World,
  bands: Uint8Array,
  size: number,
  shift: number,
  sat: number,
) {
  const half = size / 2;
  const paths = Array.from({ length: BANDS }, () => new Path2D());
  for (let i = 0; i < world.total; i++) {
    if (world.strength[i] !== 0) paths[bands[i]!]!.rect(world.xs[i]! - half, world.ys[i]! - half, size, size);
  }
  for (const [band, path] of paths.entries()) {
    ctx.fillStyle = `hsl(${(band * 360 / BANDS + shift) % 360} ${sat}% 60%)`;
    ctx.fill(path);
  }
}

export function drawRainbowField(ctx: CanvasRenderingContext2D, world: World, physics: FieldParameters, visual: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const [hx, hy] = halfExtent(physics);
  // Rectangles may be tall: fit the whole field, not only the 680-unit square.
  const scale = Math.min(width / Math.max(680, 2 * hx + 20), height / Math.max(680, 2 * hy + 20));
  const size = Number(visual.cellSize), half = size / 2;
  const shift = Number(visual.hueShift), sat = Number(visual.saturation);
  const bands = bandsFor(world, physics, String(visual.colorMode), visual.reverse === 'reverse');
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  if (typeof document === 'undefined') {
    renderGridTo(ctx, world, bands, size, shift, sat);
  } else {
    const key = `${width}|${height}|${size}|${visual.colorMode}|${visual.reverse}|${shift}|${sat}`;
    let grid = gridCache.get(world);
    const canEraseIncrementally = Boolean(
      grid
      && grid.key === key
      && physics.regen === 0
      && world.alive <= grid.alive
      && world.tick >= grid.lastTick
      && (grid.alive === world.alive || world.recent.length < RECENT_LIMIT || world.recent[0]!.tick <= grid.lastTick),
    );
    if (!canEraseIncrementally) {
      const canvas = grid?.canvas ?? document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const gCtx = canvas.getContext('2d');
      if (gCtx) {
        gCtx.setTransform(1, 0, 0, 1, 0, 0);
        gCtx.globalCompositeOperation = 'source-over';
        gCtx.clearRect(0, 0, width, height);
        gCtx.setTransform(scale, 0, 0, scale, width / 2, height / 2);
        renderGridTo(gCtx, world, bands, size, shift, sat);
        grid = { key, canvas, ctx: gCtx, alive: world.alive, lastTick: world.tick };
        gridCache.set(world, grid);
      }
    } else if (grid && grid.alive > world.alive) {
      // Punch out only newly destroyed cells instead of rebuilding up to 20k rects per frame.
      grid.ctx.globalCompositeOperation = 'destination-out';
      grid.ctx.fillStyle = '#000';
      const pad = half + 0.5;
      for (let r = world.recent.length - 1; r >= 0; r--) {
        const entry = world.recent[r]!;
        if (entry.tick <= grid.lastTick) break;
        grid.ctx.fillRect(world.xs[entry.cell]! - pad, world.ys[entry.cell]! - pad, pad * 2, pad * 2);
      }
      grid.ctx.globalCompositeOperation = 'source-over';
      grid.alive = world.alive;
      grid.lastTick = world.tick;
    } else if (grid) {
      grid.lastTick = world.tick;
    }

    if (grid) {
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(grid.canvas, 0, 0);
      ctx.restore();
    } else {
      renderGridTo(ctx, world, bands, size, shift, sat);
    }
  }

  const sparks = Number(visual.sparks), life = Number(visual.sparkLife);
  if (sparks > 0) {
    let budget = 400;
    for (let r = world.recent.length - 1; r >= 0 && budget > 0; r--) {
      const { cell, tick } = world.recent[r]!;
      const age = (frameTick - tick) * STEP;
      if (age < 0) continue;
      if (age >= life) break;
      const random = seededRandom(cell * 0x9e3779b1 ^ tick);
      const fade = 1 - age / life;
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = `hsl(${(bands[cell]! * 360 / BANDS + shift) % 360} ${sat}% 70%)`;
      for (let j = 0; j < sparks && budget > 0; j++, budget--) {
        const a = random() * TAU, d = (20 + random() * 60) * age;
        ctx.fillRect(world.xs[cell]! + Math.cos(a) * d - 1, world.ys[cell]! + Math.sin(a) * d - 1, 2 * fade + 0.5, 2 * fade + 0.5);
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = String(visual.ballColor);
  ctx.shadowColor = String(visual.ballColor);
  ctx.shadowBlur = Number(visual.glow) * scale * 1.5;
  for (const ball of world.balls) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, physics.radius, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
