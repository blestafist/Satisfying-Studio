import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const rings = 'Кольца', rotation = 'Вращение', ball = 'Шарики', motion = 'Движение', color = 'Цвет и свет';

const multipleRings = (p: Parameters) => Number(p.count) > 1;
const anyRingSpin = (p: Parameters) => p.spin !== 0 || p.spinDelta !== 0 || (p.spinProfile === 'uniform' && p.spread !== 0);

export const physicsSchema = {
  count: number(rings, 'Количество колец', 12, 1, 32, 1, undefined, [7, 18], undefined, 'Число вложенных колец от центра к краю.'),
  gap: number(rings, 'Ширина проёма', 50, 15, 120, 1, '°', [34, 72], undefined, 'Угловая ширина выреза, через который вылетает шарик.'),
  inner: number(rings, 'Внутренний радиус', 45, 32, 124, 1, 'ед.', [38, 74], true, 'Радиус самого маленького внутреннего кольца.'),
  outer: { ...number(rings, 'Внешний радиус', 292, 160, 306, 1, 'ед.', [250, 306], true, 'Радиус самого большого внешнего кольца.'), visible: multipleRings },
  thickness: number(rings, 'Толщина дуги', 5, 2, 9, 1, 'ед.', [2, 6], true, 'Толщина стенки дуги (учитывается и в столкновениях).'),
  outcome: { kind: 'choice', mode: 'reset', group: rings, label: 'После прохода', initial: 'shrink', options: { shrink: 'Сжать дугу', remove: 'Убрать кольцо', keep: 'Оставить кольцо' }, hint: 'Что происходит с кольцом после прохода шарика через проём.' },
  spin: number(rotation, 'Скорость вращения', 38, -180, 180, 1, '°/с', [-75, 75], undefined, 'Базовая угловая скорость вращения колец.'),
  spinProfile: { kind: 'choice', mode: 'reset', group: rotation, label: 'Скорость по размеру', initial: 'uniform', options: { uniform: 'Одинаковая', innerFast: 'Меньше — быстрее', outerFast: 'Больше — быстрее' }, hint: 'Распределение скорости вращения между маленькими и большими кольцами.', visible: (p: Parameters) => multipleRings(p) && p.spin !== 0 },
  spinRatio: { ...number(rotation, 'Разница скоростей', 8, 1, 16, 0.5, '×', [2, 12], undefined, 'Во сколько раз самое быстрое кольцо быстрее самого медленного.'), visible: (p: Parameters) => multipleRings(p) && p.spin !== 0 && p.spinProfile !== 'uniform' },
  spinDelta: { ...number(rotation, 'Перепад скорости к краю', 0, -180, 180, 1, '°/с', [-45, 45], true, 'Линейная прибавка скорости от внутреннего кольца к внешнему.'), visible: multipleRings },
  spread: { ...number(rotation, 'Разброс скорости', 1, 0, 30, 1, '°/с', [0, 14], true, 'Случайное отклонение скорости каждого кольца при одинаковом профиле.'), visible: (p: Parameters) => p.spinProfile === 'uniform' },
  phase: number(rotation, 'Угол первого проёма', -35, -180, 180, 1, '°', [-180, 180], true, 'Начальный угол поворота проёма самого внутреннего кольца.'),
  offset: { ...number(rotation, 'Смещение проёмов', 15, -90, 90, 1, '°', [-20, 24], true, 'Насколько поворачивается проём каждого следующего кольца относительно предыдущего.'), visible: multipleRings },
  direction: { kind: 'choice', mode: 'reset', group: rotation, label: 'Направление', initial: 'same', options: { same: 'Общее', alternate: 'Чередовать', reverse: 'Менять при проходе' }, hint: 'Как направлено вращение соседних колец и меняется ли оно при проходе.', visible: (p: Parameters) => multipleRings(p) && anyRingSpin(p) },
  balls: number(ball, 'Количество шариков', 1, 1, 5, 1, undefined, [1, 3], undefined, 'Сколько шариков стартует внутри первого кольца.'),
  radius: number(ball, 'Радиус шарика', 8, 3, 17, 1, 'ед.', [4, 10], true, 'Размер шарика; влияет на прохождение в проём и столкновения.'),
  x: number(ball, 'Позиция X', 0, -70, 70, 1, 'ед.', undefined, true, 'Начальное смещение точки старта по горизонтали.'),
  y: number(ball, 'Позиция Y', 0, -70, 70, 1, 'ед.', undefined, true, 'Начальное смещение точки старта по вертикали.'),
  vx: number(ball, 'Начальная скорость X', 102, -400, 400, 1, 'ед./с', [-240, 240], true, 'Горизонтальная составляющая стартовой скорости шарика.'),
  vy: number(ball, 'Начальная скорость Y', -118, -400, 400, 1, 'ед./с', [-240, 120], true, 'Вертикальная составляющая стартовой скорости шарика.'),
  gx: number(motion, 'Гравитация X', 0, -1200, 1200, 10, 'ед./с²', [-100, 100], true, 'Постоянное ускорение влево или вправо.'),
  gy: number(motion, 'Гравитация Y', 430, -1200, 1200, 10, 'ед./с²', [260, 650], undefined, 'Постоянное ускорение вниз или вверх.'),
  bounce: number(motion, 'Упругость', 0.98, 0.5, 1, 0.01, undefined, [0.9, 1], true, 'Какая доля перпендикулярной скорости сохраняется при отскоке от дуги.'),
  drag: number(motion, 'Затухание', 0, 0, 2, 0.05, '1/с', [0, 0.3], true, 'Плавное сопротивление среды: тормозит шарики в полёте.'),
  cap: number(motion, 'Предел скорости', 950, 200, 1600, 10, 'ед./с', [700, 1300], true, 'Максимально допустимая скорость шарика.'),
  boost: number(motion, 'Ускорение при ударе', 12, 0, 100, 1, 'ед./с', [0, 24], true, 'Дополнительный импульс скорости при каждом ударе о дугу.'),
} satisfies Schema;

export const schema = {
  ...physicsSchema,
  count: { ...physicsSchema.count, initial: 30 },
  gap: { ...physicsSchema.gap, initial: 55 },
  inner: { ...physicsSchema.inner, initial: 55 },
  outer: { ...physicsSchema.outer, initial: 302 },
  thickness: { ...physicsSchema.thickness, initial: 9 },
  outcome: { ...physicsSchema.outcome, initial: 'remove' },
  spin: { ...physicsSchema.spin, initial: 50 },
  spinProfile: { ...physicsSchema.spinProfile, initial: 'innerFast' },
  spinRatio: { ...physicsSchema.spinRatio, initial: 2 },
  offset: { ...physicsSchema.offset, initial: 6 },
  radius: { ...physicsSchema.radius, initial: 3 },
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'dusk', options: { spectrum: 'Спектр', dusk: 'Сумерки', mint: 'Аквамарин', heat: 'Жар' }, hint: 'Цветовая схема градиента от внутреннего кольца к внешнему.' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#100a23', hint: 'Цвет заливки или собственная фоновая картинка.' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шарика', initial: '#fff5ff', hint: 'Цвет шарика и его светящегося шлейфа.' },
  trail: { ...number(color, 'Длина следа', 18, 0, 42, 1, undefined, [6, 34], true, 'Сколько предыдущих шагов отображается в шлейфе.'), mode: 'live' },
  glow: { ...number(color, 'Свечение', 12, 0, 30, 1, undefined, [4, 22], undefined, 'Интенсивность светящегося ореола вокруг шариков.'), mode: 'live' },
} satisfies Schema;

export type RingParameters = Parameters<typeof physicsSchema>;
export const PASS_MARGIN = 1;

export function contactRadius(p: Pick<RingParameters, 'radius' | 'thickness'>) {
  return p.radius + p.thickness / 2;
}

export function validate(p: RingParameters) {
  if (p.outer <= p.inner) return 'Внешний радиус должен быть больше внутреннего.';
  const contact = contactRadius(p);
  // The center of the ball must be able to reach each opening even when the next wall is solid.
  const minStep = contact + PASS_MARGIN;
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
