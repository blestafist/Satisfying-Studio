import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;

const claws = 'Клешни', balls = 'Арена и шарики', color = 'Цвет и эффекты';

export const schema = {
  multiplier: number(claws, 'Множитель шара', 4, 2, 10, 1, '×', [2, 6], undefined, 'Во сколько раз умножается каждый шар при закрытии клешни.'),
  spinSpeed: number(claws, 'Скорость вращения', 150, 30, 360, 10, '°/с', [90, 240], undefined, 'Скорость непрерывного 360° вращения створок (верхние по часовой, нижние против).'),
  phaseOffset: number(claws, 'Сдвиг фаз левой и правой', 90, 20, 180, 5, '°', [60, 135], undefined, 'Разнос по времени между левой и правой клешнями, чтобы они закрывались по очереди.'),
  clawLength: number(claws, 'Размер клешней', 128, 70, 180, 2, 'ед.', [96, 152], undefined, 'Длина рычагов левой и правой механических клешней.'),
  armThickness: number(claws, 'Толщина створок', 10, 4, 18, 1, 'ед.', [8, 14], true, 'Толщина металлических рычагов клешней.'),
  releaseBoost: number(claws, 'Импульс выброса', 280, 0, 500, 10, 'ед./с', [180, 380], true, 'Толчок шариков к центру после умножения.'),
  colorMode: {
    kind: 'choice', mode: 'reset', group: claws, label: 'Цвет после умножения', initial: 'cycle',
    options: { cycle: 'Менять цвет', keep: 'Сохранять цвет' },
    hint: 'Перекрашивать ли шары при каждом срабатывании клешни.',
  },
  onLimit: {
    kind: 'choice', mode: 'reset', group: claws, label: 'При максимуме шариков', initial: 'recolor',
    options: { recolor: 'Только перекрашивать', stop: 'Не умножать' },
    hint: 'Поведение клешней, когда достигнут бюджет шариков в арене.',
  },
  arena: number(balls, 'Радиус арены', 300, 200, 320, 1, 'ед.', [280, 316], true, 'Радиус круглой границы, внутри которой движутся шарики.'),
  balls: number(balls, 'Начальное число шариков', 1, 1, 24, 1, undefined, [1, 3], undefined, 'Сколько шариков появляется в арене на старте (без автоспавна).'),
  maxBalls: number(balls, 'Максимум шариков', 300, 10, 600, 10, undefined, [160, 420], undefined, 'Максимальное число шариков в сцене.'),
  radius: number(balls, 'Радиус шарика', 11, 5, 20, 1, 'ед.', [8, 14], undefined, 'Размер каждого шарика.'),
  speed: number(balls, 'Начальная скорость', 360, 40, 600, 10, 'ед./с', [260, 440], true, 'Скорость стартового разлёта шариков.'),
  gravity: number(balls, 'Гравитация', 260, 0, 1200, 20, 'ед./с²', [140, 420], undefined, 'Ускорение свободного падения вниз.'),
  bounce: number(balls, 'Отскок от стен и створок', 1.01, 0.4, 1.15, 0.01, undefined, [0.92, 1.06], undefined, 'Упругость ударов об арену и клешни.'),
  ballBounce: number(balls, 'Упругость между шарами', 0.9, 0.2, 1.05, 0.01, undefined, [0.75, 0.98], true, 'Доля сохраняемой скорости при столкновениях шариков друг с другом.'),
  cap: number(balls, 'Предел скорости', 850, 300, 1400, 10, 'ед./с', [650, 1050], true, 'Ограничение скорости шариков для стабильной физики.'),
  palette: {
    kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'vivid',
    options: { vivid: 'Яркая', arcade: 'Аркада', neon: 'Неон', pastel: 'Пастель' },
    hint: 'Цветовая палитра шариков.',
  },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#000000', hint: 'Цвет заливки или собственная фоновая картинка.' },
  arenaColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет круга', initial: '#ffffff', hint: 'Цвет внешней границы арены.' },
  clawColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет клешней', initial: '#9aa3ad', hint: 'Цвет шестерёнок и рычагов клешней.' },
  sparks: { ...number(color, 'Искр при срабатывании', 14, 0, 32, 2, undefined, [8, 24], undefined, 'Количество искр вспышки при умножении.'), mode: 'live' },
  glow: { ...number(color, 'Свечение', 8, 0, 28, 1, undefined, [0, 16], undefined, 'Мягкое свечение вспышек и шариков.'), mode: 'live' },
} satisfies Schema;

export type ClawMultiplierParameters = Parameters<typeof schema>;

export function validate(p: ClawMultiplierParameters) {
  if (p.balls > p.maxBalls) return 'Начальное число шариков больше максимума.';
  if (p.clawLength > p.arena - 24) return 'Клешни слишком длинные и перекрывают друг друга в центре: уменьшите размер клешней или увеличьте арену.';
  if (p.radius * 2 >= p.clawLength * 0.55) return 'Шарики слишком велики для камеры клешни: уменьшите радиус шарика или увеличьте клешни.';
  return null;
}
