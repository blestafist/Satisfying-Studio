import type { Parameters, Schema } from '../../simulation/preset.ts';
import { neonStyle } from './neon-style.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const rings = 'Кольца', rotation = 'Вращение', ball = 'Шарики', motion = 'Движение', color = 'Цвет и свет';
const passage = 'Кольца и проход';

const multipleRings = (p: Parameters) => Number(p.count) > 1;
const anyRingSpin = (p: Parameters) => p.spin !== 0 || p.spinDelta !== 0 || (p.spinProfile === 'uniform' && p.spread !== 0);

const physicsSchema = {
  layout: { kind: 'choice', mode: 'reset', group: passage, label: 'Расстановка колец', initial: 'dense', segments: true, vary: false,
    options: { dense: 'Плотный', spaced: 'Обычный' }, hint: 'В плотном режиме стенки соприкасаются, в обычном между ними есть зазор. Выходы остаются в обоих режимах.' },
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
  count: { ...physicsSchema.count, group: passage, initial: 30, maxFor: (p: Parameters) => maxRingCount({
    layout: String(p.layout), inner: Number(p.inner), outer: Number(p.outer), radius: Number(p.radius), thickness: Number(p.thickness),
  }),
    hint: 'Больше колец — больше препятствий и меньше места между стенками.' },
  gap: { ...physicsSchema.gap, group: passage, initial: 55, label: 'Ширина выхода', hint: 'Чем шире вырез в каждом кольце, тем проще шарику проскочить.' },
  inner: { ...physicsSchema.inner, group: passage, initial: 55, label: 'Радиус первого кольца', hint: 'Чем больше первое кольцо, тем больше места на старте и тем теснее остальным кольцам.' },
  outer: { ...physicsSchema.outer, group: passage, initial: 302, label: 'Предельный радиус', hint: 'В обычном режиме задаёт радиус последнего кольца. В плотном кольца могут занимать меньше места, чтобы их стенки соприкасались.' },
  thickness: { ...physicsSchema.thickness, group: passage, initial: 9, label: 'Толщина стенки', hint: 'Фактическая толщина подстраивается: в плотном режиме стенки смыкаются, в обычном остаётся зазор.' },
  outcome: { ...physicsSchema.outcome, group: passage, initial: 'remove', label: 'Кольцо после прохода',
    options: { shrink: 'Сжать и убрать', remove: 'Убрать сразу', keep: 'Оставить' },
    hint: 'Кольцо меняется только после выхода через проём. От сплошной стенки шарик отскакивает.' },
  spin: { ...physicsSchema.spin, initial: 49, hint: 'Выше 0 — по часовой стрелке, ниже 0 — против. При 0 кольца могут вращаться из-за перепада или разброса в расширенных настройках.' },
  spinProfile: { ...physicsSchema.spinProfile, initial: 'innerFast', label: 'Какие кольца быстрее',
    options: { uniform: 'Одинаковый темп', innerFast: 'Ближе к центру', outerFast: 'Ближе к краю' },
    hint: 'Задаёт разницу между кольцами у центра и у края до добавления перепада или разброса.' },
  spinRatio: { ...physicsSchema.spinRatio, initial: 2, label: 'Во сколько раз быстрее',
    hint: '2× — быстрый край вращается вдвое быстрее медленного, если не добавлен перепад скорости.' },
  offset: { ...physicsSchema.offset, initial: 6, label: 'Сдвиг соседних выходов', hint: 'При 0° выходы на старте выстроены в линию. Чем больше сдвиг, тем заметнее спираль.' },
  radius: { ...physicsSchema.radius, group: passage, initial: 3, advanced: false, hint: 'Крупному шарику нужны более широкие выходы и больше места между кольцами.' },
  gy: { ...physicsSchema.gy, label: 'Гравитация вверх / вниз', hint: 'Выше 0 шарик тянет вниз, ниже 0 — вверх. При 0 вертикального притяжения нет.' },
  style: { kind: 'choice', mode: 'live', group: color, label: 'Оформление колец', initial: 'classic', segments: true, vary: false,
    options: { classic: 'Обычное', neon: 'Неон' }, hint: 'Меняет цвет и свечение, не перезапуская сцену.' },
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'dusk', options: { spectrum: 'Спектр', dusk: 'Сумерки', mint: 'Аквамарин', heat: 'Жар' }, hint: 'Цветовая схема градиента от внутреннего кольца к внешнему.', visible: (p: Parameters) => p.style === 'classic' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#100a23', hint: 'Цвет заливки или собственная фоновая картинка.' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шарика', initial: '#fff5ff', hint: 'Цвет шарика и его светящегося шлейфа.' },
  trail: { ...number(color, 'Длина следа', 18, 0, 42, 1, undefined, [6, 34], true, 'Сколько предыдущих шагов отображается в шлейфе.'), mode: 'live' },
  glow: { ...number(color, 'Свечение', 12, 0, 30, 1, undefined, [4, 22], undefined, 'Интенсивность светящегося ореола вокруг шариков.'), mode: 'live', visible: (p: Parameters) => p.style === 'classic' },
  ...neonStyle,
} satisfies Schema;

export type RingParameters = Parameters<typeof physicsSchema>;
export const PASS_MARGIN = 1;

export function contactRadius(p: Pick<RingParameters, 'radius' | 'thickness'>) {
  return p.radius + p.thickness / 2;
}

type RingLayout = Pick<RingParameters, 'layout' | 'inner' | 'outer' | 'count' | 'radius' | 'thickness'>;

export function ringLayout(p: RingLayout) {
  if (p.count === 1) return { pitch: 0, thickness: p.thickness };
  const availablePitch = (p.outer - p.inner) / (p.count - 1);
  if (p.layout === 'dense') {
    // Touching walls have width = pitch. A ball must still reach past the previous ring's centerline.
    const pitch = Math.min(availablePitch, Math.max(p.thickness, 2 * (p.radius + PASS_MARGIN)));
    return { pitch, thickness: pitch };
  }
  return { pitch: availablePitch, thickness: Math.min(p.thickness, 0.6 * availablePitch) };
}

function maxRingCount(p: Omit<RingLayout, 'count'>) {
  for (let count = physicsSchema.count.max; count > 1; count--) {
    const { pitch, thickness } = ringLayout({ ...p, count });
    if (pitch >= contactRadius({ radius: p.radius, thickness }) + PASS_MARGIN) return count;
  }
  return 1;
}

export function validate(p: RingParameters) {
  if (p.outer <= p.inner) return 'Внешний радиус должен быть больше внутреннего.';
  const { thickness } = ringLayout(p);
  const contact = contactRadius({ radius: p.radius, thickness });
  const maxCount = maxRingCount(p);
  if (p.count > maxCount) {
    return `Шарику тесно между кольцами. Оставьте не больше ${maxCount} колец, уменьшите шарик или увеличьте предельный радиус.`;
  }
  if (p.inner * Math.sin(p.gap * Math.PI / 360) <= contact) {
    return 'Шарик не пройдёт через проём. Сделайте выход шире или уменьшите радиус шарика.';
  }
  if (Math.hypot(p.x, p.y) + (p.balls > 1 ? p.radius : 0) + contact >= p.inner) {
    return 'Точка старта слишком близко к стенке. Сдвиньте её к центру (X = 0, Y = 0) или увеличьте первое кольцо.';
  }
  return null;
}
