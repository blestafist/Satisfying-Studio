import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced }) as const;
const rings = 'Кольца', movers = 'Объекты', regen = 'Восстановление', color = 'Цвет и свет';

export const schema = {
  count: number(rings, 'Количество колец', 14, 1, 40, 1, undefined, [8, 22]),
  inner: number(rings, 'Внутренний радиус', 60, 10, 200, 1, 'ед.', [30, 90], true),
  outer: number(rings, 'Внешний радиус', 290, 120, 310, 1, 'ед.', [250, 305], true),
  thickness: number(rings, 'Толщина кольца', 4, 1, 12, 0.5, 'ед.', [2, 6], true),
  segments: number(rings, 'Сегментов на кольцо', 72, 8, 360, 1, undefined, [48, 120], true),
  strength: number(rings, 'Прочность сегмента', 3, 1, 20, 1, 'ударов', [2, 6]),
  spin: number(rings, 'Скорость вращения', 20, -180, 180, 1, '°/с', [-45, 45]),
  direction: { kind: 'choice', mode: 'reset', group: rings, label: 'Направление', initial: 'alternate', options: { same: 'Общее', alternate: 'Чередовать' }, advanced: true, visible: (p: Parameters) => Number(p.count) > 1 && p.spin !== 0 },
  movers: number(movers, 'Количество объектов', 3, 1, 12, 1, undefined, [2, 6]),
  size: number(movers, 'Размер объекта', 5, 2, 16, 1, 'ед.', [3, 8], true),
  speed: number(movers, 'Скорость', 260, 20, 900, 5, 'ед./с', [180, 380], true),
  damage: { ...number(movers, 'Радиус разрушения', 10, 2, 40, 1, 'ед.', [6, 16]), hint: 'Сегменты в этом радиусе от центра объекта теряют прочность.' },
  regen: { kind: 'choice', mode: 'reset', group: regen, label: 'Регенерация', initial: 'none', options: { none: 'Без восстановления', delay: 'После задержки', gradual: 'Постепенно' } },
  regenDelay: { ...number(regen, 'Задержка восстановления', 3, 0.5, 20, 0.5, 'с', undefined, true), hint: 'Для режима «После задержки».', visible: (p: Parameters) => p.regen === 'delay' },
  regenRate: { ...number(regen, 'Скорость восстановления', 0.5, 0.05, 10, 0.05, 'ед./с', undefined, true), hint: 'Прочности в секунду, для режима «Постепенно».', visible: (p: Parameters) => p.regen === 'gradual' },
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра', initial: 'laser', options: { laser: 'Лазер', aurora: 'Сияние', mono: 'Монохром' } },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#07060f' },
  trailColor: { kind: 'color', mode: 'live', group: color, label: 'Цвет следа', initial: '#ff4fd8', visible: (p: Parameters) => Number(p.trail) > 0 || Number(p.glow) > 0 },
  trail: { ...number(color, 'Длина следа', 40, 0, 120, 1, undefined, [20, 90], true), mode: 'live' },
  glow: { ...number(color, 'Свечение', 12, 0, 30, 1, undefined, [4, 22]), mode: 'live' },
} satisfies Schema;

export type ErosionParameters = Parameters<typeof schema>;
// shortcut: hard budget instead of profiling; raise after measuring dense fields.
export const MAX_CELLS = 6000;

export function validate(p: ErosionParameters) {
  if (p.outer <= p.inner) return 'Внешний радиус должен быть больше внутреннего.';
  if (p.count * p.segments > MAX_CELLS) return `Слишком много сегментов: кольца × сегменты не больше ${MAX_CELLS}.`;
  if (p.count > 1 && (p.outer - p.inner) / (p.count - 1) < p.thickness + 1) return 'Кольца слипаются: уменьшите толщину или число колец.';
  return null;
}
