import { fillBackground } from '../../media/background.ts';
import type { BackgroundImage } from '../../media/background.ts';
import { STEP } from '../../simulation/clock.ts';
import type { Parameters } from '../../simulation/preset.ts';
import { seededRandom } from '../../simulation/seed.ts';
import { TAU } from './physics.ts';
import type { createWorld } from './physics.ts';
import type { FanParameters } from './schema.ts';

const palettes: Record<string, readonly string[]> = {
  prism: ['#55dff5', '#ff727d', '#f7d86a', '#9eed87', '#be9dff', '#ffab67', '#5f95ff', '#ff91d1'],
  candy: ['#fc76df', '#8be1ff', '#ff9c84', '#a2ffa7', '#cb99ff', '#ffc3d9', '#fff0af', '#48a5ff'],
  solar: ['#ff915e', '#71ffe6', '#ff7d96', '#fdeb91', '#5fc8ff', '#c8ffa2', '#cf9cff', '#ffbf85'],
};

export function drawParticleFans(ctx: CanvasRenderingContext2D, world: ReturnType<typeof createWorld>, physics: FanParameters, visual: Parameters, frameTick?: number, background?: BackgroundImage | null) {
  const { width, height } = ctx.canvas;
  const scale = Math.min(width, height) / 680;
  const { arenaRadius: r, radius } = physics;
  const palette = palettes[String(visual.palette)] ?? palettes.prism!;
  const glow = Number(visual.glow), opacity = Number(visual.opacity), lineWidth = Number(visual.lineWidth);
  const trailFade = Number(visual.trailFade), sparks = Number(visual.sparks);
  const sparkLife = Number(visual.sparkLife), sparkSpeed = Number(visual.sparkSpeed);
  // Preview and PNG hold a clean final frame; video supplies its own tick so effects can fade out.
  const effectTick = frameTick ?? (world.result ? Infinity : world.tick);

  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fillBackground(ctx, width, height, String(visual.background), background);
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.strokeStyle = '#a2b3cd98';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.globalCompositeOperation = visual.blend === 'add' ? 'lighter' : 'source-over';
  ctx.lineCap = 'round';
  let sparkBudget = 240;
  for (const ball of world.balls) {
    const color = palette[ball.id]!;
    ctx.strokeStyle = color;
    for (let i = ball.trail.length - 1; i > 0 && trailFade > 0; i -= 2) {
      const to = ball.trail[i]!, from = ball.trail[Math.max(0, i - 2)]!;
      const fade = 1 - Math.max(0, effectTick - to.tick) * STEP / trailFade;
      if (fade <= 0) break;
      ctx.globalAlpha = 0.28 * fade ** 2;
      ctx.lineWidth = radius * (0.25 + 0.65 * fade);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    ctx.beginPath();
    for (const thread of ball.threads) {
      if (thread.cut) continue;
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(thread.anchor.x, thread.anchor.y);
    }
    if (glow > 0) {
      ctx.globalAlpha = 0.16 * opacity;
      ctx.lineWidth = lineWidth + glow;
      ctx.stroke();
    }
    ctx.globalAlpha = opacity;
    ctx.lineWidth = lineWidth;
    ctx.stroke();

    ctx.globalAlpha = opacity;
    ctx.fillStyle = color;
    ctx.beginPath();
    const anchorRadius = 1.8 + lineWidth * 0.55;
    for (const { anchor, cut } of ball.threads) {
      if (cut) continue;
      ctx.moveTo(anchor.x + anchorRadius, anchor.y);
      ctx.arc(anchor.x, anchor.y, anchorRadius, 0, TAU);
    }
    ctx.fill();

    for (const [i, { anchor, cut }] of ball.threads.entries()) {
      if (!cut || effectTick < cut.tick) continue;
      const age = (effectTick - cut.tick) * STEP;
      if (age < 0.18) {
        const reach = 0.96 * (1 - age / 0.18) ** 2;
        ctx.globalAlpha = opacity * Math.sqrt(reach);
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.lineTo(ball.x + (cut.x - ball.x) * reach, ball.y + (cut.y - ball.y) * reach);
        ctx.moveTo(anchor.x, anchor.y);
        ctx.lineTo(anchor.x + (cut.x - anchor.x) * reach, anchor.y + (cut.y - anchor.y) * reach);
        ctx.stroke();
      }
      if (age >= sparkLife || sparks <= 0 || sparkBudget <= 0) continue;
      const random = seededRandom(cut.tick ^ ((ball.id * physics.threads + i + 1) * 0x9e3779b9));
      const fade = 1 - age / sparkLife;
      ctx.globalAlpha = 0.8 * fade ** 2;
      ctx.fillStyle = color;
      for (let j = 0; j < sparks && sparkBudget > 0; j++, sparkBudget--) {
        const a = random() * TAU, speed = sparkSpeed * (0.3 + random() * 0.7);
        const d = 2 + speed * age * (0.5 + 0.5 * fade);
        ctx.beginPath();
        ctx.arc(cut.x + Math.cos(a) * d, cut.y + Math.sin(a) * d, (0.7 + random() * 2) * fade, 0, TAU);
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
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0a0d16';
    ctx.stroke();
  }
  ctx.restore();
}
