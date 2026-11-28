import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;

const spiral = 'Спираль', launcher = 'Запуск шарика', nodes = 'Шарики внутри', color = 'Цвет и эффекты';

export const schema = {
  turns: number(spiral, 'Витков спирали', 5, 2, 6.5, 0.5, undefined, [3.5, 5.5], undefined, 'Сколько витков спирали проходит шарик от входа до кристалла.'),
  inner: number(spiral, 'Внутренний радиус', 52, 30, 100, 1, 'ед.', [40, 72], true, 'Радиус центральной камеры вокруг вращающегося 3D-кристалла.'),
  outer: number(spiral, 'Внешний радиус', 298, 180, 314, 1, 'ед.', [260, 308], true, 'Внешний размер спирали.'),
  thickness: number(spiral, 'Толщина стенки', 4, 2, 10, 1, 'ед.', [3, 6], true, 'Толщина светящихся стенок спирали.'),
  startSpeed: number(launcher, 'Начальная сила', 600, 100, 1100, 10, 'ед./с', [450, 700], undefined, 'Скорость первого броска — при малом значении шарик не долетает до верха.'),
  speedStep: number(launcher, 'Усиление за бросок', 95, 10, 300, 5, 'ед./с', [65, 130], undefined, 'Насколько сильнее вылетает каждый следующий шарик после возврата предыдущего.'),
  maxBalls: number(launcher, 'Максимум в спирали', 1, 1, 4, 1, undefined, [1, 2], undefined, 'Сколько активных шариков катится вверх одновременно (1 — новый вылетает сразу при откате старого).'),
  ballRadius: number(launcher, 'Радиус шарика', 11, 5, 20, 1, 'ед.', [8, 14], undefined, 'Размер запускаемых белых шариков.'),
  gravity: number(launcher, 'Гравитация', 500, 100, 1200, 20, 'ед./с²', [340, 680], undefined, 'Тянет шарики вниз — слабые броски падают обратно, сильные пролетают выше.'),
  wallBounce: number(launcher, 'Отскок от стенки', 0.85, 0.2, 1, 0.01, undefined, [0.75, 0.92], true, 'Упругость белых шариков при ударах о стенки спирали.'),
  drag: number(launcher, 'Торможение в спирали', 0.18, 0, 0.6, 0.02, '1/с', [0.1, 0.28], true, 'Плавное сопротивление движению: задаёт, сколько усилений нужно на каждый виток.'),
  nodeSpacing: number(nodes, 'Плотность шариков', 11, 7, 20, 0.5, 'ед.', [9, 15], undefined, 'Шаг сетки синих шариков внутри коридора спирали.'),
  nodeRadius: number(nodes, 'Размер шариков внутри', 4, 2, 8, 0.5, 'ед.', [3, 6], true, 'Радиус каждого физического шарика внутри спирали.'),
  nodeBounce: number(nodes, 'Отскок синих шариков', 0.55, 0.1, 0.95, 0.05, undefined, [0.35, 0.75], true, 'Насколько упруго выбитые синие шарики отскакивают от спирали.'),
  spiralColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет спирали', initial: '#29e8ff', hint: 'Цвет светящихся стенок спирали.' },
  nodeColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шариков внутри', initial: '#124563', hint: 'Цвет синих физических шариков внутри спирали.' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет запускаемого шарика', initial: '#ffffff', advanced: true, hint: 'Цвет белых шариков из пусковой точки.' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#000000', hint: 'Цвет заливки или собственная фоновая картинка.' },
  diamondSpeed: { ...number(color, 'Вращение кристалла', 90, -240, 240, 5, '°/с', [45, 160], true, 'Скорость вращения 3D-кристалла в центре спирали.'), mode: 'live' },
  hueSpeed: { ...number(color, 'Перелив кристалла', 80, 0, 240, 5, '°/с', [30, 150], true, 'Скорость смены неоновых оттенков у центрального кристалла.'), mode: 'live' },
  sparks: { ...number(color, 'Искр при ударе', 3, 0, 8, 1, undefined, [1, 6], undefined, 'Количество голубых частиц при столкновении с шариками внутри.'), mode: 'live' },
  sparkLife: { ...number(color, 'Время жизни искр', 0.55, 0.1, 1.5, 0.05, 'с', [0.3, 0.9], true, 'Длительность затухания искр.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  glow: { ...number(color, 'Свечение', 12, 0, 30, 1, undefined, [6, 22], undefined, 'Яркость неонового ореола спирали, кристалла и шариков.'), mode: 'live' },
} satisfies Schema;

export type SpiralParameters = Parameters<typeof schema>;

export function validate(p: SpiralParameters) {
  if (p.outer <= p.inner + 40) return 'Внешний радиус должен быть больше внутреннего минимум на 40 ед.';
  const corridor = (p.outer - p.inner) / p.turns;
  if (corridor <= 2 * p.ballRadius + p.thickness + 4) {
    return 'Шарики не помещаются в коридоре спирали: уменьшите витки или размер шариков.';
  }
  return null;
}
