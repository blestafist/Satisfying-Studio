import { schema, validate } from '../presets/ring-escape/schema.ts';
import { createWorld } from '../presets/ring-escape/physics.ts';
import { drawRingEscape } from '../presets/ring-escape/render.ts';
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
})] as const;
