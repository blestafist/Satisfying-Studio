import { schema, validate } from '../presets/ring-escape/schema.ts';
import { createWorld } from '../presets/ring-escape/physics.ts';
import { drawRingEscape } from '../presets/ring-escape/render.ts';
import { schema as fanSchema, validate as validateFans } from '../presets/particle-fans/schema.ts';
import { createWorld as createFans } from '../presets/particle-fans/physics.ts';
import { drawParticleFans } from '../presets/particle-fans/render.ts';
import { definePreset } from './preset.ts';

export const presets = [definePreset(schema, {
  id: 'ring-escape', version: 1,
  name: 'Побег из колец',
  description: 'Шарик ищет выход из спирали вращающихся дуг.',
  statusLabel: 'Колец пройдено', validate,
  create(params, seed) {
    const world = createWorld(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.cleared, world.rings.length] as const; },
      step: world.step,
      draw(ctx, visual, frameTick = world.tick) { drawRingEscape(ctx, world, params, visual, frameTick); },
    };
  },
}), definePreset(fanSchema, {
  id: 'particle-fans', version: 1,
  name: 'Частицы и веера',
  description: 'Цветные веера гаснут луч за лучом, когда их пересекают чужие шарики.',
  statusLabel: 'Шариков в раунде', validate: validateFans,
  create(params, seed) {
    const world = createFans(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.result !== null; },
      get status() { return [world.remaining, world.balls.length] as const; },
      get resultLabel() {
        if (world.result?.kind === 'winner') return `Победил шарик №${world.result.ballId + 1}.`;
        if (world.result?.kind === 'draw') return 'Ничья: все шарики выбыли на одном шаге.';
        if (world.result?.kind === 'timeout') return 'Лимит времени: победитель не определён.';
      },
      step: world.step,
      draw(ctx, visual, frameTick = world.tick) { drawParticleFans(ctx, world, params, visual, frameTick); },
    };
  },
})] as const;
