import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const arena = 'Арена и дуги', triggers = 'Триггеры', balls = 'Шарики', color = 'Цвет и свет';

export const actions = {
  x2: '×2', x3: '×3', x5: '×5', x10: '×10', plus3: '+3', plus10: '+10',
  remove: '−1 (убрать шарик)', split: 'Разделить', color: 'Сменить цвет', speed: 'Ускорить',
} as const;
export type Action = keyof typeof actions;
const action = (label: string, initial: Action, advanced?: boolean, visible?: (p: Parameters) => boolean) =>
  ({ kind: 'choice', mode: 'reset', group: triggers, label, initial, options: actions, advanced, visible, hint: 'Действие с шариком при попадании в эту зону.' }) as const;
const hasArcs = (p: Parameters) => Number(p.arcs) > 0;

export const schema = {
  arena: number(arena, 'Радиус арены', 300, 200, 320, 1, 'ед.', [280, 316], true, 'Радиус круглой границы, внутри которой отскакивают шарики.'),
  arcs: number(arena, 'Количество дуг', 3, 0, 6, 1, undefined, [2, 4], undefined, 'Число вращающихся дуг с проёмами в центре арены.'),
  arcInner: { ...number(arena, 'Радиус первой дуги', 60, 30, 200, 1, 'ед.', [45, 80], true, 'Радиус самой внутренней дуги.'), visible: hasArcs },
  arcStep: { ...number(arena, 'Шаг между дугами', 50, 20, 120, 1, 'ед.', [40, 60], true, 'Расстояние между соседними дугами.'), visible: (p: Parameters) => Number(p.arcs) > 1 },
  thickness: { ...number(arena, 'Толщина дуги', 6, 2, 14, 1, 'ед.', [4, 8], true, 'Толщина стенки дуги (учитывается и в столкновениях).'), visible: hasArcs },
  gap: { ...number(arena, 'Ширина проёма', 110, 30, 240, 1, '°', [80, 150], true, 'Угловая ширина проёма в каждой дуге.'), visible: hasArcs },
  spin: { ...number(arena, 'Вращение дуг', 30, -180, 180, 1, '°/с', [-60, 60], undefined, 'Скорость вращения дуг.'), visible: hasArcs },
  direction: { kind: 'choice', mode: 'reset', group: arena, label: 'Направление', initial: 'alternate', options: { same: 'Общее', alternate: 'Чередовать' }, advanced: true, hint: 'Одинаковое или чередующееся направление вращения соседних дуг.', visible: (p: Parameters) => Number(p.arcs) > 1 && p.spin !== 0 },
  triggers: number(triggers, 'Количество триггеров', 3, 1, 4, 1, undefined, [2, 4], undefined, 'Число цветных зон внизу арены.'),
  triggerRadius: number(triggers, 'Радиус триггера', 38, 15, 70, 1, 'ед.', [30, 48], true, 'Размер каждой зоны-триггера.'),
  cooldown: { ...number(triggers, 'Пауза триггера', 0.15, 0, 3, 0.05, 'с', [0.05, 0.4], true), hint: 'После срабатывания триггер молчит это время; удержание внутри не срабатывает повторно.' },
  action1: action('Триггер 1', 'x2'),
  action2: action('Триггер 2', 'x3', undefined, (p) => Number(p.triggers) >= 2),
  action3: action('Триггер 3', 'remove', undefined, (p) => Number(p.triggers) >= 3),
  action4: action('Триггер 4', 'split', true, (p) => Number(p.triggers) >= 4),
  balls: number(balls, 'Начальное число шариков', 1, 1, 16, 1, undefined, [1, 3], undefined, 'Сколько шариков появляется в центре на старте.'),
  maxBalls: { ...number(balls, 'Бюджет шариков', 256, 8, 512, 8, undefined, undefined, true), hint: 'Лишние копии не создаются; лимит сам по себе не завершает сцену.' },
  radius: number(balls, 'Радиус шарика', 6, 3, 14, 1, 'ед.', [4, 8], true, 'Начальный размер шариков.'),
  speed: number(balls, 'Начальная скорость', 180, 0, 600, 10, 'ед./с', [100, 280], true, 'Начальная скорость разлёта шариков на старте.'),
  gravity: number(balls, 'Гравитация', 400, 0, 1200, 10, 'ед./с²', [250, 600], true, 'Ускорение свободного падения вниз.'),
  bounce: number(balls, 'Упругость', 0.92, 0.5, 1.3, 0.01, undefined, [0.85, 1.15], undefined, 'Какая доля скорости сохраняется при ударе (> 1 разгоняет шарики).'),
  boost: number(balls, 'Ускорение при ударе', 0, 0, 150, 1, 'ед./с', [0, 36], undefined, 'Дополнительная прибавка скорости при каждом отскоке.'),
  cap: number(balls, 'Предел скорости', 900, 200, 1400, 10, 'ед./с', [700, 1100], true, 'Максимально допустимая скорость шарика.'),
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'arcade', options: { arcade: 'Аркада', pastel: 'Пастель', neon: 'Неон' }, hint: 'Набор цветов, по которым переключаются шарики.' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#0e0b1c', hint: 'Цвет заливки или собственная фоновая картинка.' },
  arcColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет дуг', initial: '#d9d2ff', hint: 'Цвет границ арены и вращающихся дуг.' },
  glow: { ...number(color, 'Свечение', 8, 0, 30, 1, undefined, [2, 16], undefined, 'Сила свечения дуг и шариков.'), mode: 'live' },
} satisfies Schema;

export type MultiplierParameters = Parameters<typeof schema>;
export const SPLIT_SCALE = 0.7;
export const MIN_RADIUS = 2;

export function validate(p: MultiplierParameters) {
  const contact = p.radius + p.thickness / 2;
  if (p.arcs > 0 && p.arcs > 1 && p.arcStep < 2 * contact + 1) return 'Шарику тесно между дугами: увеличьте шаг или уменьшите шарик.';
  const outer = p.arcs ? p.arcInner + (p.arcs - 1) * p.arcStep : 0;
  if (p.arcs && outer + contact + 2 * p.radius + 2 > p.arena) return 'Дуги не помещаются в арене: уменьшите их число, шаг или первый радиус.';
  if (p.arcs && p.arcInner * Math.sin(p.gap * Math.PI / 360) <= contact) return 'Шарик не пройдёт в проём первой дуги.';
  if (p.triggerRadius * 2 + 4 > p.arena - outer) return 'Триггеры не помещаются под дугами: уменьшите их радиус или дуги.';
  if (p.balls > p.maxBalls) return 'Начальное число шариков больше бюджета.';
  return null;
}
