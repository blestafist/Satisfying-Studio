import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;

const spawn = 'Спавн в центре', hunter = 'Белый шар и арена', color = 'Цвет и вид';

export const schema = {
  spawnPerHit: number(spawn, 'Новых при задевании', 2, 1, 6, 1, 'шт.', [2, 3], undefined, 'Сколько мелких шаров спавнится в прозрачном круге, когда белый шар убирает один.'),
  initialDots: number(spawn, 'Начальных шариков', 1, 1, 20, 1, undefined, [1, 3], undefined, 'Сколько цветных шариков вылетает из центра на старте.'),
  maxDots: number(spawn, 'Максимум шариков', 6000, 10, 15000, 10, undefined, [2000, 10000], undefined, 'Потолок числа мелких цветных шаров в сцене.'),
  dotRadius: number(spawn, 'Радиус мелких шаров', 5, 2, 10, 0.5, 'ед.', [3, 6], undefined, 'Размер мелких цветных шариков.'),
  dotSpeed: number(spawn, 'Скорость мелких шаров', 20, 5, 220, 5, 'ед./с', [15, 50], undefined, 'Небольшая скорость, с которой шарики вылетают из центра по прямому вектору.'),
  spawnRadius: number(spawn, 'Радиус прозрачного круга', 14, 4, 40, 1, 'ед.', [8, 22], true, 'Размер прозрачного круга в центре, где спавнятся мелкие шарики.'),
  outsideMode: {
    kind: 'choice', mode: 'reset', group: spawn, label: 'При выходе за круг', initial: 'vanish',
    options: { vanish: 'Пропадают', clamp: 'Заполняют квадрат' },
    hint: 'Убирать мелкие шары, вышедшие за границу круга без удара белого шара, или удерживать в квадрате.',
  },
  arena: number(hunter, 'Радиус белого круга', 280, 180, 320, 2, 'ед.', [240, 310], true, 'Радиус внешнего белого круга.'),
  hunterRadius: number(hunter, 'Радиус белого шара', 20, 8, 36, 1, 'ед.', [15, 26], undefined, 'Размер большого белого шара, который убирает мелкие шары.'),
  hunterSpeed: number(hunter, 'Скорость белого шара', 420, 80, 900, 10, 'ед./с', [280, 580], undefined, 'Скорость движения большого белого шара.'),
  hunterBounce: number(hunter, 'Упругость отскока', 1, 0.7, 1.1, 0.01, undefined, [0.96, 1.03], true, 'Доля сохраняемой скорости белого шара при отскоке от границы.'),
  gravity: number(hunter, 'Гравитация белого шара', 480, 0, 1200, 20, 'ед./с²', [240, 720], undefined, 'Гравитация для большого белого шара (мелкие шарики летят прямо без гравитации).'),
  hunterAngle: number(hunter, 'Начальный угол шара', 37, 0, 359, 1, '°', [15, 345], true, 'Направление старта большого белого шара.'),
  palette: {
    kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'rainbow',
    options: { rainbow: 'Радуга', vivid: 'Яркая', neon: 'Неон', pastel: 'Пастель' },
    hint: 'Набор цветов мелких шариков.',
  },
  showCounter: {
    kind: 'choice', mode: 'live', group: color, label: 'Счётчик над кругом', initial: 'yes',
    options: { yes: 'Показывать', no: 'Скрыть' },
    hint: 'Надпись «Number of balls : N» над белым кругом.',
  },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#000000', hint: 'Цвет заливки или собственная фоновая картинка.' },
  arenaColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет круга', initial: '#ffffff', hint: 'Цвет границы большого круга.' },
  hunterColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет большого шара', initial: '#ffffff', hint: 'Цвет большого шара.' },
  centerRingAlpha: { ...number(color, 'Прозрачность центра', 0.35, 0.1, 0.9, 0.05, undefined, [0.2, 0.6], true, 'Видимость центрального прозрачного круга спавна.'), mode: 'live' },
} satisfies Schema;

export type ChainSpawnerParameters = Parameters<typeof schema>;

export function validate(p: ChainSpawnerParameters) {
  if (p.initialDots > p.maxDots) return 'Начальных шариков больше максимума.';
  if (p.hunterRadius * 2 >= p.arena) return 'Большой шар слишком велик для арены.';
  if (p.spawnRadius >= p.arena * 0.2) return 'Центральный круг слишком велик относительно арены.';
  return null;
}
