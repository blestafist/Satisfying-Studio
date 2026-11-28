import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced }) as const;
const rings = 'Кольца', rotation = 'Вращение', ball = 'Шарики', motion = 'Движение', color = 'Цвет и свет';

const multipleRings = (p: Parameters) => Number(p.count) > 1;
const anyRingSpin = (p: Parameters) => p.spin !== 0 || p.spinDelta !== 0 || (p.spinProfile === 'uniform' && p.spread !== 0);

export const physicsSchema = {
  count: number(rings, 'Количество колец', 12, 1, 32, 1, undefined, [7, 18]),
  gap: number(rings, 'Ширина проёма', 50, 15, 120, 1, '°', [34, 72]),
  inner: number(rings, 'Внутренний радиус', 45, 32, 124, 1, 'ед.', [38, 74], true),
  outer: { ...number(rings, 'Внешний радиус', 292, 160, 306, 1, 'ед.', [250, 306], true), visible: multipleRings },
  thickness: number(rings, 'Толщина дуги', 5, 2, 9, 1, 'ед.', [2, 6], true),
  outcome: { kind: 'choice', mode: 'reset', group: rings, label: 'После прохода', initial: 'shrink', options: { shrink: 'Сжать дугу', remove: 'Убрать кольцо', keep: 'Оставить кольцо' } },
  spin: number(rotation, 'Скорость вращения', 38, -180, 180, 1, '°/с', [-75, 75]),
  spinProfile: { kind: 'choice', mode: 'reset', group: rotation, label: 'Скорость по размеру', initial: 'uniform', options: { uniform: 'Одинаковая', innerFast: 'Меньше — быстрее', outerFast: 'Больше — быстрее' }, visible: (p: Parameters) => multipleRings(p) && p.spin !== 0 },
  spinRatio: { ...number(rotation, 'Разница скоростей', 8, 1, 16, 0.5, '×', [2, 12]), visible: (p: Parameters) => multipleRings(p) && p.spin !== 0 && p.spinProfile !== 'uniform' },
  spinDelta: { ...number(rotation, 'Перепад скорости к краю', 0, -180, 180, 1, '°/с', [-45, 45], true), visible: multipleRings },
  spread: { ...number(rotation, 'Разброс скорости', 1, 0, 30, 1, '°/с', [0, 14], true), visible: (p: Parameters) => p.spinProfile === 'uniform' },
  phase: number(rotation, 'Угол первого проёма', -35, -180, 180, 1, '°', [-180, 180], true),
  offset: { ...number(rotation, 'Смещение проёмов', 15, -90, 90, 1, '°', [-20, 24], true), visible: multipleRings },
  direction: { kind: 'choice', mode: 'reset', group: rotation, label: 'Направление', initial: 'same', options: { same: 'Общее', alternate: 'Чередовать', reverse: 'Менять при проходе' }, visible: (p: Parameters) => multipleRings(p) && anyRingSpin(p) },
  balls: number(ball, 'Количество шариков', 1, 1, 5, 1, undefined, [1, 3]),
  radius: number(ball, 'Радиус шарика', 8, 3, 17, 1, 'ед.', [4, 10], true),
  x: number(ball, 'Позиция X', 0, -70, 70, 1, 'ед.', undefined, true),
  y: number(ball, 'Позиция Y', 0, -70, 70, 1, 'ед.', undefined, true),
  vx: number(ball, 'Начальная скорость X', 102, -400, 400, 1, 'ед./с', [-240, 240], true),
  vy: number(ball, 'Начальная скорость Y', -118, -400, 400, 1, 'ед./с', [-240, 120], true),
  gx: number(motion, 'Гравитация X', 0, -1200, 1200, 10, 'ед./с²', [-100, 100], true),
  gy: number(motion, 'Гравитация Y', 430, -1200, 1200, 10, 'ед./с²', [260, 650]),
  bounce: number(motion, 'Упругость', 0.98, 0.5, 1, 0.01, undefined, [0.9, 1], true),
  drag: number(motion, 'Затухание', 0, 0, 2, 0.05, '1/с', [0, 0.3], true),
  cap: number(motion, 'Предел скорости', 950, 200, 1600, 10, 'ед./с', [700, 1300], true),
  boost: number(motion, 'Ускорение при ударе', 12, 0, 100, 1, 'ед./с', [0, 24], true),
} satisfies Schema;

export const schema = {
  ...physicsSchema,
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'spectrum', options: { spectrum: 'Спектр', dusk: 'Сумерки', mint: 'Аквамарин', heat: 'Жар' } },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#100a23' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шарика', initial: '#fff5ff' },
  trail: { ...number(color, 'Длина следа', 18, 0, 42, 1, undefined, [6, 34], true), mode: 'live' },
  glow: { ...number(color, 'Свечение', 12, 0, 30, 1, undefined, [4, 22]), mode: 'live' },
} satisfies Schema;

export type RingParameters = Parameters<typeof physicsSchema>;

export function contactRadius(p: Pick<RingParameters, 'radius' | 'thickness'>) {
  return p.radius + p.thickness / 2;
}

export function validate(p: RingParameters) {
  if (p.outer <= p.inner) return 'Внешний радиус должен быть больше внутреннего.';
  const contact = contactRadius(p);
  // A ball must fully clear one ring before reaching the next ring's solid face.
  const minStep = 2 * contact + 1;
  if (p.count > 1 && p.outer - p.inner < (p.count - 1) * minStep) {
    return `Шарику тесно между кольцами: нужен шаг от ${minStep} ед. Уменьшите число колец, радиус шарика или толщину дуги либо разнесите кольца.`;
  }
  if (p.inner * Math.sin(p.gap * Math.PI / 360) <= contact) {
    return 'Шарик не пройдёт через проём. Увеличьте угол или уменьшите шарик.';
  }
  if (Math.hypot(p.x, p.y) + (p.balls > 1 ? p.radius : 0) + contact >= p.inner) {
    return 'Начальная позиция должна оставлять шарики внутри первого кольца.';
  }
  return null;
}
