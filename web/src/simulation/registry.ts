import { schema, validate } from '../presets/ring-escape/schema.ts';
import type { RingParameters } from '../presets/ring-escape/schema.ts';
import { createWorld } from '../presets/ring-escape/physics.ts';
import { drawRingEscape } from '../presets/ring-escape/render.ts';
import { schema as fanSchema, validate as validateFans } from '../presets/particle-fans/schema.ts';
import { createWorld as createFans } from '../presets/particle-fans/physics.ts';
import { drawParticleFans } from '../presets/particle-fans/render.ts';
import { schema as neonSchema } from '../presets/neon-rings/schema.ts';
import { drawNeonRings } from '../presets/neon-rings/render.ts';
import { schema as trapSchema, validate as validateTraps } from '../presets/rotating-traps/schema.ts';
import { createWorld as createTraps } from '../presets/rotating-traps/physics.ts';
import { drawRotatingTraps } from '../presets/rotating-traps/render.ts';
import { schema as erosionSchema, validate as validateErosion } from '../presets/ring-erosion/schema.ts';
import { createWorld as createErosion } from '../presets/ring-erosion/physics.ts';
import { drawRingErosion } from '../presets/ring-erosion/render.ts';
import { schema as rainbowSchema, validate as validateRainbow } from '../presets/rainbow-destruction/schema.ts';
import { createWorld as createRainbow } from '../presets/rainbow-destruction/physics.ts';
import { drawRainbowField } from '../presets/rainbow-destruction/render.ts';
import { schema as multiplierSchema, validate as validateMultiplier } from '../presets/ball-multiplier/schema.ts';
import { createWorld as createMultiplier } from '../presets/ball-multiplier/physics.ts';
import { drawBallMultiplier } from '../presets/ball-multiplier/render.ts';
import { schema as tubeSchema, validate as validateTube } from '../presets/rainbow-tube/schema.ts';
import { createWorld as createTube } from '../presets/rainbow-tube/physics.ts';
import { drawRainbowTube } from '../presets/rainbow-tube/render.ts';
import { schema as spiralSchema, validate as validateSpiral } from '../presets/spiral-breaker/schema.ts';
import { createWorld as createSpiral } from '../presets/spiral-breaker/physics.ts';
import { drawSpiralBreaker } from '../presets/spiral-breaker/render.ts';
import { schema as clawSchema, validate as validateClaws } from '../presets/claw-multiplier/schema.ts';
import { createWorld as createClaws } from '../presets/claw-multiplier/physics.ts';
import { drawClawMultiplier } from '../presets/claw-multiplier/render.ts';
import { schema as chainSchema, validate as validateChain } from '../presets/chain-spawner/schema.ts';
import { createWorld as createChain } from '../presets/chain-spawner/physics.ts';
import { drawChainSpawner } from '../presets/chain-spawner/render.ts';
import { definePreset } from './preset.ts';
import type { Run } from './preset.ts';

function createRingRun(params: RingParameters, seed: number, draw: typeof drawRingEscape): Run {
  const world = createWorld(params, seed);
  return {
    get tick() { return world.tick; },
    get finished() { return world.finished; },
    get status() { return [world.cleared, world.rings.length] as const; },
    step: world.step,
    drainEvents: world.drainEvents,
    draw(ctx, visual, frameTick = world.tick, background) {
      draw(ctx, world, params, visual, frameTick, background);
    },
  };
}

export const presets = [definePreset(schema, {
  id: 'ring-escape', version: 1,
  name: 'Побег из колец',
  description: 'Шарик ищет выход из спирали вращающихся дуг.',
  statusLabel: 'Колец пройдено', passSound: true, validate,
  create: (params, seed) => createRingRun(params, seed, drawRingEscape),
}), definePreset(fanSchema, {
  id: 'particle-fans', version: 2,
  name: 'Частицы и веера',
  description: 'Шарики тянут нити, закреплённые на ободе, и перерезают чужие. Без нитей шарик выбывает.',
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
      draw(ctx, visual, frameTick, background) { drawParticleFans(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(neonSchema, {
  id: 'neon-rings', version: 1,
  name: 'Неоновые кольца',
  description: 'Светящиеся дуги переливаются, а шарик рисует шлейф.',
  statusLabel: 'Колец пройдено', passSound: true, validate,
  create: (params, seed) => createRingRun(params, seed, drawNeonRings),
}), definePreset(trapSchema, {
  id: 'rotating-traps', version: 1,
  name: 'Вращающиеся ловушки',
  description: 'Шарики пробираются сквозь проёмы кружащих C-образных дуг.',
  statusLabel: 'Шариков в ловушках', validate: validateTraps, endless: () => true,
  create(params, seed) {
    const world = createTraps(params, seed);
    return {
      get tick() { return world.tick; },
      finished: false,
      get status() { return [world.inside, world.balls.length] as const; },
      step: world.step,
      draw(ctx, visual, _frameTick, background) { drawRotatingTraps(ctx, world, params, visual, background); },
    };
  },
}), definePreset(erosionSchema, {
  id: 'ring-erosion', version: 1,
  name: 'Эрозия колец',
  description: 'Светящиеся объекты прожигают тонкие кольца сегмент за сегментом.',
  statusLabel: 'Сегментов осталось', validate: validateErosion,
  endless: (params) => params.regen !== 'none',
  create(params, seed) {
    const world = createErosion(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.alive, world.total] as const; },
      get resultLabel() { return world.finished ? 'Поле полностью разрушено.' : undefined; },
      step: world.step,
      draw(ctx, visual, frameTick = world.tick, background) { drawRingErosion(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(rainbowSchema, {
  id: 'rainbow-destruction', version: 1,
  name: 'Радужное поле',
  description: 'Шарики выедают тёмные дорожки в плотном радужном поле.',
  statusLabel: 'Ячеек осталось', validate: validateRainbow,
  endless: (params) => Number(params.regen) > 0,
  create(params, seed) {
    const world = createRainbow(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.alive, world.total] as const; },
      get resultLabel() { return world.finished ? 'Поле полностью разрушено.' : undefined; },
      step: world.step,
      draw(ctx, visual, frameTick = world.tick, background) { drawRainbowField(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(multiplierSchema, {
  id: 'ball-multiplier', version: 1,
  name: 'Множители',
  description: 'Шарики падают сквозь дуги и размножаются на цветных триггерах.',
  statusLabel: 'Шариков / бюджет', validate: validateMultiplier,
  create(params, seed) {
    const world = createMultiplier(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.balls.length, params.maxBalls] as const; },
      get resultLabel() { return world.finished ? `Шариков не осталось. Пик — ${world.peak}.` : undefined; },
      step: world.step,
      draw(ctx, visual, frameTick = world.tick, background) { drawBallMultiplier(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(tubeSchema, {
  id: 'rainbow-tube', version: 1,
  name: 'Радужный след',
  description: 'Шарик скользит и рикошетит внутри круга, растёт при ударах и плетет 3D-узор.',
  statusLabel: 'Радиус шарика', passSound: true, validate: validateTube,
  endless: (params) => Number(params.growth) <= 0,
  create(params, seed) {
    const world = createTube(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [Math.round(world.ball.r), Math.round(world.maxR)] as const; },
      get resultLabel() { return world.finished ? 'Шарик заполнил круг.' : undefined; },
      step: world.step,
      drainEvents: world.drainEvents,
      draw(ctx, visual, frameTick = world.tick, background) { drawRainbowTube(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(spiralSchema, {
  id: 'spiral-breaker', version: 1,
  name: 'Разрушение спирали',
  description: 'Шарики вылетают в спираль с нарастающей силой, выбивая физические шарики внутри к центру.',
  statusLabel: 'Узлов осталось', passSound: true, validate: validateSpiral,
  endless: () => false,
  create(params, seed) {
    const world = createSpiral(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.sleeping, world.total] as const; },
      get resultLabel() { return world.finished ? 'Шарик долетел до кристалла!' : undefined; },
      step: world.step,
      drainEvents: world.drainEvents,
      draw(ctx, visual, frameTick = world.tick, background) { drawSpiralBreaker(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(clawSchema, {
  id: 'claw-multiplier', version: 1,
  name: 'Клешни-множители',
  description: 'Механические клешни по краям круга захватывают шары, перекрашивают и умножают их.',
  statusLabel: 'Шариков / бюджет', passSound: true, validate: validateClaws,
  endless: () => true,
  create(params, seed) {
    const world = createClaws(params, seed);
    return {
      get tick() { return world.tick; },
      finished: false,
      get status() { return [world.balls.length, params.maxBalls] as const; },
      step: world.step,
      drainEvents: world.drainEvents,
      draw(ctx, visual, frameTick = world.tick, background) { drawClawMultiplier(ctx, world, params, visual, frameTick, background); },
    };
  },
}), definePreset(chainSchema, {
  id: 'chain-spawner', version: 1,
  name: 'Цепной спавн',
  description: 'Большой белый шар сбивает мелкие цветные шары, порождая по два новых в центре; вышедшие за круг пропадают.',
  statusLabel: 'Шариков / лимит', passSound: true, validate: validateChain,
  endless: (params) => params.outsideMode === 'clamp',
  create(params, seed) {
    const world = createChain(params, seed);
    return {
      get tick() { return world.tick; },
      get finished() { return world.finished; },
      get status() { return [world.count, params.maxDots] as const; },
      get resultLabel() { return world.finished ? `Мелкие шары закончились. Пик — ${world.peak}.` : undefined; },
      step: world.step,
      drainEvents: world.drainEvents,
      draw(ctx, visual, frameTick = world.tick, background) { drawChainSpawner(ctx, world, params, visual, frameTick, background); },
    };
  },
})] as const;
