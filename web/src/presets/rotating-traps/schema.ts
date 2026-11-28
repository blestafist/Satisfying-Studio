import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced }) as const;
const arena = 'Арена', traps = 'Ловушки', rotation = 'Вращение и движение', balls = 'Шарики', motion = 'Физика', color = 'Цвет и свет';

export const schema = {
  arena: number(arena, 'Радиус арены', 300, 180, 320, 1, 'ед.', [270, 316], true),
  count: number(traps, 'Количество ловушек', 4, 1, 8, 1, undefined, [2, 6]),
  trapRadius: number(traps, 'Радиус ловушки', 92, 30, 200, 1, 'ед.', [60, 110], true),
  thickness: number(traps, 'Толщина дуги', 6, 2, 14, 1, 'ед.', [3, 9], true),
  gap: number(traps, 'Ширина проёма', 70, 20, 180, 1, '°', [45, 110]),
  orbit: { ...number(traps, 'Радиус орбиты', 140, 0, 260, 1, 'ед.', [90, 160], true), hint: 'Расстояние центров ловушек от центра арены.' },
  phase: number(rotation, 'Начальная фаза проёмов', 0, -180, 180, 1, '°', [-180, 180], true),
  spin: number(rotation, 'Скорость вращения', 60, -240, 240, 1, '°/с', [-120, 120]),
  spinMode: { kind: 'choice', mode: 'reset', group: rotation, label: 'Скорости ловушек', initial: 'spread', options: { sync: 'Синхронно', spread: 'С разбросом' }, advanced: true, visible: (p: Parameters) => p.spin !== 0 },
  direction: { kind: 'choice', mode: 'reset', group: rotation, label: 'Направление', initial: 'alternate', options: { same: 'Общее', alternate: 'Чередовать' }, visible: (p: Parameters) => Number(p.count) > 1 && p.spin !== 0 },
  orbitSpeed: { ...number(rotation, 'Скорость орбиты', 12, -90, 90, 1, '°/с', [-30, 30], true), visible: (p: Parameters) => Number(p.orbit) > 0 },
  pulse: { ...number(rotation, 'Амплитуда размера', 0.12, 0, 0.4, 0.01, undefined, [0, 0.2], true), hint: 'Доля радиуса, на которую ловушка «дышит».' },
  pulseRate: { ...number(rotation, 'Частота размера', 0.3, 0, 2, 0.05, 'Гц', [0.1, 0.6], true), visible: (p: Parameters) => Number(p.pulse) > 0 },
  balls: number(balls, 'Количество шариков', 5, 1, 24, 1, undefined, [3, 10]),
  radius: number(balls, 'Радиус шарика', 7, 3, 16, 1, 'ед.', [5, 10], true),
  speed: number(balls, 'Начальная скорость', 240, 0, 700, 5, 'ед./с', [160, 340], true),
  gravity: number(motion, 'Гравитация', 320, -1200, 1200, 10, 'ед./с²', [150, 500]),
  bounce: number(motion, 'Упругость', 0.96, 0.5, 1, 0.01, undefined, [0.9, 1], true),
  friction: number(motion, 'Трение о дуги', 0.04, 0, 0.5, 0.01, undefined, [0, 0.1], true),
  cap: number(motion, 'Предел скорости', 1000, 200, 1600, 10, 'ед./с', [800, 1300], true),
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра дуг', initial: 'candy', options: { candy: 'Леденцы', ocean: 'Океан', ember: 'Угли' } },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#0f0b1e' },
  arenaColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет арены', initial: '#b9b4ff', advanced: true },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шариков', initial: '#fff4e8' },
  trail: { ...number(color, 'Длина следа', 14, 0, 40, 1, undefined, [6, 28], true), mode: 'live' },
  glow: { ...number(color, 'Свечение', 10, 0, 30, 1, undefined, [4, 20]), mode: 'live' },
} satisfies Schema;

export type TrapParameters = Parameters<typeof schema>;

export const SPIN_SPREAD = 0.35;
// Sum of rotation, orbit and pulse speeds at the outer edge of any trap.
export const MAX_SURFACE_SPEED = 900;

export function surfaceSpeed(p: TrapParameters) {
  const outer = p.trapRadius * (1 + p.pulse) + p.thickness / 2;
  const spin = Math.abs(p.spin) * (p.spinMode === 'spread' ? 1 + SPIN_SPREAD : 1) * Math.PI / 180;
  return spin * outer + Math.abs(p.orbitSpeed) * Math.PI / 180 * p.orbit + p.trapRadius * p.pulse * 2 * Math.PI * p.pulseRate;
}

export function validate(p: TrapParameters) {
  if (p.orbit + p.trapRadius * (1 + p.pulse) + p.thickness / 2 + 2 * p.radius + 2 > p.arena) {
    return 'Ловушки выходят за арену: уменьшите орбиту, радиус ловушки или амплитуду размера.';
  }
  if (p.trapRadius * (1 - p.pulse) * Math.sin(p.gap * Math.PI / 360) <= p.radius + p.thickness / 2 + 1) {
    return 'Шарик не пройдёт через проём. Увеличьте проём или ловушку либо уменьшите шарик.';
  }
  if (p.trapRadius * (1 - p.pulse) <= 2 * p.radius + p.thickness) return 'Ловушка слишком мала для шарика.';
  if (surfaceSpeed(p) > MAX_SURFACE_SPEED) {
    return `Дуги движутся слишком быстро (предел ${MAX_SURFACE_SPEED} ед./с у края). Уменьшите вращение, орбиту или пульсацию.`;
  }
  return null;
}
