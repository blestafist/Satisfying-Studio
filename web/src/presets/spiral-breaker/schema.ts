import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;

const spiral = 'Спираль', nodes = 'Узлы и шарики', color = 'Цвет и эффекты';

export const schema = {
  turns: number(spiral, 'Витков спирали', 4.5, 2, 7, 0.5, undefined, [3, 5.5], undefined, 'Сколько концентрических витков образует коридор спирали.'),
  inner: number(spiral, 'Внутренний радиус', 52, 30, 100, 1, 'ед.', [40, 72], true, 'Радиус свободного центра вокруг вращающегося кристалла.'),
  outer: number(spiral, 'Внешний радиус', 295, 180, 314, 1, 'ед.', [260, 308], true, 'Наружный размер спирали и внешней границы.'),
  thickness: number(spiral, 'Толщина стенки', 4, 2, 10, 1, 'ед.', [3, 6], true, 'Толщина светящейся стенки спирали.'),
  nodeSpacing: number(nodes, 'Плотность узлов', 11, 7, 20, 0.5, 'ед.', [9, 15], undefined, 'Шаг сетки синих узлов внутри коридора спирали.'),
  nodeRadius: number(nodes, 'Размер узлов', 4, 2, 8, 0.5, 'ед.', [3, 6], true, 'Радиус каждого разрушаемого синего узла.'),
  balls: number(nodes, 'Количество шариков', 2, 1, 4, 1, undefined, [1, 3], undefined, 'Сколько белых шариков мчится по виткам спирали.'),
  ballRadius: number(nodes, 'Радиус шарика', 11, 5, 22, 1, 'ед.', [8, 15], undefined, 'Размер шариков, пробивающих узлы.'),
  speed: number(nodes, 'Скорость шариков', 420, 120, 900, 10, 'ед./с', [280, 560], undefined, 'Постоянная скорость движения шариков внутри спирали.'),
  gravity: number(nodes, 'Гравитация', 0, -600, 600, 20, 'ед./с²', [-120, 120], true, 'Дополнительное вертикальное ускорение (0 — чистое скольжение по виткам).'),
  spiralColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет спирали', initial: '#29e8ff', hint: 'Цвет светящихся стенок спирали.' },
  nodeColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет узлов', initial: '#124563', hint: 'Заливка и контур тёмно-синих узлов внутри спирали.' },
  ballColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет шариков', initial: '#ffffff', advanced: true, hint: 'Цвет бегущих шариков.' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#000000', hint: 'Цвет заливки или собственная фоновая картинка.' },
  diamondSpeed: { ...number(color, 'Вращение кристалла', 90, -240, 240, 5, '°/с', [45, 160], true, 'Скорость вращения 3D-кристалла в центре спирали.'), mode: 'live' },
  hueSpeed: { ...number(color, 'Перелив кристалла', 80, 0, 240, 5, '°/с', [30, 150], true, 'Скорость смены неоновых оттенков у центрального кристалла.'), mode: 'live' },
  sparks: { ...number(color, 'Искр с узла', 4, 0, 10, 1, undefined, [2, 7], undefined, 'Сколько голубых частиц разлетается при разрушении каждого узла.'), mode: 'live' },
  sparkLife: { ...number(color, 'Время жизни искр', 0.6, 0.1, 1.5, 0.05, 'с', [0.3, 0.9], true, 'Длительность затухания разлетающихся частиц.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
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
