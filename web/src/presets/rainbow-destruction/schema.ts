import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const field = 'Поле', balls = 'Шарики', damage = 'Разрушение', color = 'Цвет и частицы';

export const schema = {
  shape: { kind: 'choice', mode: 'reset', group: field, label: 'Форма поля', initial: 'circle', options: { circle: 'Круг', rect: 'Прямоугольник' }, hint: 'Геометрия заполняемого ячейками поля.' },
  fieldRadius: { ...number(field, 'Радиус круга', 290, 80, 330, 1, 'ед.', [240, 310], true), hint: 'Для круглого поля.', visible: (p: Parameters) => p.shape === 'circle' },
  fieldWidth: { ...number(field, 'Ширина прямоугольника', 560, 100, 660, 10, 'ед.', [460, 640], true), hint: 'Для прямоугольного поля.', visible: (p: Parameters) => p.shape === 'rect' },
  fieldHeight: { ...number(field, 'Высота прямоугольника', 900, 100, 1180, 10, 'ед.', [600, 1100], true), hint: 'Для прямоугольного поля.', visible: (p: Parameters) => p.shape === 'rect' },
  layout: { kind: 'choice', mode: 'reset', group: field, label: 'Сетка', initial: 'hex', options: { hex: 'Гексагональная', square: 'Квадратная', scatter: 'Рассеянная' }, hint: 'Способ расстановки ячеек: плотные соты, сетка или лёгкий разброс.' },
  spacing: number(field, 'Шаг ячеек', 6, 3, 24, 0.5, 'ед.', [5, 9], true, 'Расстояние между центрами соседних ячеек.'),
  cellSize: { ...number(field, 'Размер ячейки', 5, 1, 24, 0.5, 'ед.', [3, 7], true), mode: 'live', hint: 'Только рисунок; разрушение считается по центрам ячеек.' },
  balls: number(balls, 'Количество шариков', 3, 1, 12, 1, undefined, [1, 6], undefined, 'Сколько шариков стирает ячейки поля.'),
  radius: number(balls, 'Радиус шарика', 7, 2, 24, 1, 'ед.', [5, 11], true, 'Визуальный размер и радиус отскока шариков от границ.'),
  speed: number(balls, 'Скорость', 320, 20, 1000, 10, 'ед./с', [220, 480], undefined, 'Начальная скорость движения шариков.'),
  gravity: number(balls, 'Гравитация', 0, -1200, 1200, 10, 'ед./с²', [0, 400], undefined, 'Сила тяжести, тянущая шарики вниз (или вверх при минусе).'),
  damage: number(damage, 'Радиус разрушения', 12, 2, 60, 1, 'ед.', [8, 20], undefined, 'В этом радиусе от центра шарика ячейки получают урон.'),
  strength: { ...number(damage, 'Прочность ячейки', 1, 1, 10, 1, 'ударов', [1, 3], true), hint: 'Одно попадание на ячейку от одного шарика за тик.' },
  regen: { ...number(damage, 'Восстановление через', 0, 0, 30, 0.5, 'с'), hint: 'Ноль — без восстановления: сцена завершается, когда поле разрушено.' },
  colorMode: { kind: 'choice', mode: 'live', group: color, label: 'Раскраска', initial: 'radial',
    options: { radial: 'Радиальная радуга', spiral: 'Спиральная радуга', horizontal: 'Горизонтальные полосы', vertical: 'Вертикальные полосы', angular: 'Угловой градиент', checker: 'Шахматная', noise: 'Шум' },
    hint: 'Рисунок цветового градиента по ячейкам поля.' },
  reverse: { kind: 'choice', mode: 'live', group: color, label: 'Направление палитры', initial: 'forward', options: { forward: 'Прямое', reverse: 'Обратное' }, advanced: true, hint: 'Прямой или обратный порядок цветов градиента.', visible: (p: Parameters) => p.colorMode !== 'checker' },
  hueShift: { ...number(color, 'Сдвиг оттенка', 0, 0, 359, 1, '°', [0, 359], true, 'Сдвигает всю радужную палитру по цветовому кругу.'), mode: 'live' },
  saturation: { ...number(color, 'Насыщенность', 85, 0, 100, 1, '%', [65, 95], true, 'Насыщенность цветов ячеек и частиц.'), mode: 'live' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#0b0914', hint: 'Цвет заливки или собственная фоновая картинка.' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шариков', initial: '#ffffff', hint: 'Цвет шариков и их свечения.' },
  sparks: { ...number(color, 'Частиц на ячейку', 1, 0, 4, 1, undefined, [0, 2], true, 'Количество цветных осколков при разрушении каждой ячейки.'), mode: 'live' },
  sparkLife: { ...number(color, 'Время жизни частиц', 0.5, 0.1, 1.5, 0.05, 'с', [0.3, 0.8], true, 'Время жизни вылетающих осколков.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  glow: { ...number(color, 'Свечение шарика', 12, 0, 30, 1, undefined, [4, 20], undefined, 'Интенсивность свечения шариков.'), mode: 'live' },
} satisfies Schema;

export type FieldParameters = Parameters<typeof schema>;
// shortcut: fixed budget from the 5–12k target; raise only after profiling denser fields.
export const MAX_CELLS = 20000;

export function halfExtent(p: Pick<FieldParameters, 'shape' | 'fieldRadius' | 'fieldWidth' | 'fieldHeight'>): [number, number] {
  return p.shape === 'circle' ? [p.fieldRadius, p.fieldRadius] : [p.fieldWidth / 2, p.fieldHeight / 2];
}

export function inField(p: FieldParameters, x: number, y: number, margin = 0) {
  return p.shape === 'circle' ? Math.hypot(x, y) <= p.fieldRadius - margin
    : Math.abs(x) <= p.fieldWidth / 2 - margin && Math.abs(y) <= p.fieldHeight / 2 - margin;
}

/** Visits every lattice point of the field (before scatter jitter) and returns their count, without allocating. */
export function lattice(p: FieldParameters, visit?: (x: number, y: number, col: number, row: number) => void) {
  const [hx, hy] = halfExtent(p);
  const hex = p.layout === 'hex';
  const dy = hex ? p.spacing * Math.sqrt(3) / 2 : p.spacing;
  const rows = Math.floor(hy / dy), cols = Math.ceil(hx / p.spacing) + 1;
  let count = 0;
  for (let row = -rows; row <= rows; row++) {
    const shift = hex && row & 1 ? p.spacing / 2 : 0;
    for (let col = -cols; col <= cols; col++) {
      const x = col * p.spacing + shift, y = row * dy;
      if (!inField(p, x, y)) continue;
      count++;
      visit?.(x, y, col, row);
    }
  }
  return count;
}

export function validate(p: FieldParameters) {
  const [hx, hy] = halfExtent(p);
  if (2 * p.radius + 2 > 2 * Math.min(hx, hy)) return 'Шарик не помещается в поле.';
  const cells = lattice(p);
  if (cells > MAX_CELLS) return `Слишком много ячеек (${cells}, предел ${MAX_CELLS}). Увеличьте шаг или уменьшите поле.`;
  if (cells === 0) return 'В поле нет ни одной ячейки. Уменьшите шаг.';
  return null;
}
