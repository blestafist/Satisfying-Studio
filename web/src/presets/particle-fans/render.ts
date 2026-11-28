import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { FanParameters } from './schema.ts';

const palettes: Record<string, readonly string[]> = {
  prism: ['#ff82b7', '#65e3ff', '#e0adff', '#ffe17e', '#72ffba', '#8eaeff', '#ffa371', '#d5f77f'],
  candy: ['#fc76df', '#8be1ff', '#ff9c84', '#a2ffa7', '#cb99ff', '#ffc3d9', '#fff0af', '#48a5ff'],
  solar: ['#ff915e', '#71ffe6', '#ff7d96', '#fdeb91', '#5fc8ff', '#c8ffa2', '#cf9cff', '#ffbf85'],
};

export function drawParticleFans(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: FanParameters, visual: Parameters, frameTick: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const { arenaRadius: r, radius } = physics;
  const palette = palettes[String(visual.palette)] ?? palettes.prism!;
  const glow = Number(visual.glow), opacity = Number(visual.opacity), lineWidth = Number(visual.lineWidth);
  const trailFade = Number(visual.trailFade), sparks = Number(visual.sparks);
  const sparkLife = Number(visual.sparkLife), sparkSpeed = Number(visual.sparkSpeed);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.55);
  haze.addColorStop(0, 'rgba(94,138,222,.15)');
  haze.addColorStop(0.64, 'rgba(86,91,193,.1)');
  haze.addColorStop(1, 'rgba(86,91,193,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(-r * 1.55, -r * 1.55, r * 3.1, r * 3.1);

  ctx.beginPath();
  ctx.arc(0, 0, r - 9, 0, TAU);
  ctx.moveTo(r + 14, 0);
  ctx.arc(0, 0, r + 14, 0, TAU, true);
  ctx.fillStyle = '#a1a7ff0a';
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 72; i++) {
    const a = i * TAU / 72, x = Math.cos(a), y = Math.sin(a);
    ctx.moveTo((r + 7) * x, (r + 7) * y);
    ctx.lineTo((r + (i % 6 === 0 ? 16 : 10)) * x, (r + (i % 6 === 0 ? 16 : 10)) * y);
  }
  ctx.strokeStyle = '#b9bbff55';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = '#b9bbff80';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.globalCompositeOperation = visual.blend === 'add' ? 'lighter' : 'source-over';
  ctx.lineCap = 'round';
  let sparkBudget = 240;
  for (const ball of world.balls) {
    const color = palette[ball.id]!;
    ctx.strokeStyle = color;
    for (let i = ball.trail.length - 1; i > 0 && trailFade > 0; i -= 2) {
      const to = ball.trail[i]!, from = ball.trail[Math.max(0, i - 2)]!;
      const fade = 1 - Math.max(0, frameTick - to.tick) * STEP / trailFade;
      if (fade <= 0) break;
      ctx.globalAlpha = 0.28 * fade ** 2;
      ctx.lineWidth = radius * (0.25 + 0.65 * fade);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    ctx.beginPath();
    for (const ray of ball.rays) {
      if (ray.hit) continue;
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(ball.x + ray.dx * ray.length, ball.y + ray.dy * ray.length);
    }
    if (glow > 0) {
      ctx.globalAlpha = 0.16 * opacity;
      ctx.lineWidth = lineWidth + glow;
      ctx.stroke();
    }
    ctx.globalAlpha = opacity;
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    for (const [i, ray] of ball.rays.entries()) {
      const hit = ray.hit;
      if (!hit || frameTick < hit.tick) continue;
      const age = (frameTick - hit.tick) * STEP;
      if (age < 0.16) {
        ctx.globalAlpha = opacity * 0.45 * (1 - age / 0.16) ** 2;
        ctx.beginPath();
        ctx.moveTo(hit.fromX, hit.fromY);
        ctx.lineTo(hit.toX, hit.toY);
        ctx.stroke();
      }
      if (age >= sparkLife || sparks <= 0 || sparkBudget <= 0) continue;
      const random = seededRandom(hit.tick ^ ((ball.id * 16 + i + 1) * 0x9e3779b9));
      const fade = 1 - age / sparkLife;
      ctx.globalAlpha = 0.8 * fade ** 2;
      ctx.fillStyle = color;
      for (let j = 0; j < sparks && sparkBudget > 0; j++, sparkBudget--) {
        const a = random() * TAU, speed = sparkSpeed * (0.3 + random() * 0.7);
        const d = 2 + speed * age * (0.5 + 0.5 * fade);
        ctx.beginPath();
        ctx.arc(hit.x + Math.cos(a) * d, hit.y + Math.sin(a) * d, (0.7 + random() * 2) * fade, 0, TAU);
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  for (const ball of world.balls) {
    if (ball.eliminatedAt !== null) continue;
    const color = palette[ball.id]!;
    if (world.result?.kind === 'winner') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, radius + 7, 0, TAU);
      ctx.stroke();
    }
    ctx.shadowColor = color;
    ctx.shadowBlur = glow * scale * 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, radius, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fffaf1';
    ctx.beginPath();
    ctx.arc(ball.x - radius * 0.19, ball.y - radius * 0.22, radius * 0.43, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
