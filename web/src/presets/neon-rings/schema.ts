import { physicsSchema } from '../ring-escape/schema.ts';
import { TRAIL_LIMIT } from '../ring-escape/physics.ts';
import type { Parameters, Schema } from '../../simulation/preset.ts';

export const palettes = {
  ion: { label: 'Ионный спектр', hues: [76, 169, 219] },
  orchid: { label: 'Ультрафиолет', hues: [192, 263, 324] },
  flare: { label: 'Солнечная вспышка', hues: [350, 390, 418] },
} as const;

const color = 'Палитра';
const lighting = 'Свечение';
const trail = 'Шарик и след';
const slider = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'live', group, label, initial, min, max, step, unit, advanced, hint }) as const;

export const schema = {
  ...physicsSchema,
  palette: { kind: 'choice', mode: 'live', group: color, label: 'Палитра колец', initial: 'ion',
    options: Object.fromEntries(Object.entries(palettes).map(([key, palette]) => [key, palette.label])),
    hint: 'Три цветовые точки от внутреннего кольца к внешнему.' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#060b16', hint: 'Цвет заливки или собственная фоновая картинка.' },
  hueSpeed: { ...slider(color, 'Сдвиг оттенка', 14, -90, 90, 1, '°/с', true), vary: [-24, 36],
    hint: 'При 0°/с цвета не меняются со временем.' },
  glow: { ...slider(lighting, 'Сила ореола', 64, 0, 100, 1, '%', undefined, 'Яркость основного неонового ореола вокруг дуг и шарика.'), vary: [25, 90] },
  glowRadius: { ...slider(lighting, 'Радиус ореола', 7, 1, 16, 1, 'ед.', true, 'Ширина размытия неонового свечения.'), vary: [4, 12], visible: (p: Parameters) => Number(p.glow) > 0 || Number(p.bloom) > 0 },
  bloom: { ...slider(lighting, 'Мягкая засветка', 54, 0, 100, 1, '%', true), vary: [20, 75],
    hint: 'Добавляет широкий рассеянный свет позади тонких линий.' },
  chroma: { ...slider(lighting, 'Цветовое расслоение', 1, 0, 4, 0.5, 'ед.', true, 'Сдвиг красного и синего контуров для эффекта хроматической аберрации.'), vary: [0, 2] },
  glowLayers: { ...slider(lighting, 'Слои засветки', 3, 1, 5, 1, undefined, true),
    hint: 'Больше слоёв дают более мягкий ореол и увеличивают нагрузку на отрисовку.',
    visible: (p: Parameters) => Number(p.bloom) > 0 },
  ballColor: { kind: 'color', mode: 'live', group: trail, label: 'Цвет шарика', initial: '#c5fff2', hint: 'Основной цвет шарика, свечения и следа.' },
  ballLight: { ...slider(trail, 'Яркость шарика', 90, 30, 100, 1, '%', true, 'Непрозрачность и яркость ядра шарика.'), vary: [60, 100] },
  trail: { ...slider(trail, 'Длина следа', 38, 0, TRAIL_LIMIT - 1, 1, 'тиков', undefined, 'Длина светящегося шлейфа за шариком.'), vary: [12, TRAIL_LIMIT - 1] },
  trailOpacity: { ...slider(trail, 'Непрозрачность следа', 68, 0, 100, 1, '%', true, 'Прозрачность шлейфа за шариком.'), vary: [35, 90], visible: (p: Parameters) => Number(p.trail) > 0 },
} satisfies Schema;
