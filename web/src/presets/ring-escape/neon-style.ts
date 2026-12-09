import type { Parameters, Schema } from '../../simulation/preset.ts';

export const palettes = {
  ion: { label: 'Ионный спектр', hues: [76, 169, 219] },
  orchid: { label: 'Ультрафиолет', hues: [192, 263, 324] },
  flare: { label: 'Солнечная вспышка', hues: [350, 390, 418] },
} as const;

const color = 'Цвет и свет';
const isNeon = (p: Parameters) => p.style === 'neon';
const slider = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'live', group, label, initial, min, max, step, unit, advanced, hint, visible: isNeon }) as const;

export const neonStyle = {
  neonPalette: { kind: 'choice', mode: 'live', group: color, label: 'Неоновая палитра', initial: 'ion',
    options: Object.fromEntries(Object.entries(palettes).map(([key, palette]) => [key, palette.label])),
    visible: isNeon, hint: 'Три цветовые точки от внутреннего кольца к внешнему.' },
  hueSpeed: { ...slider(color, 'Сдвиг оттенка', 14, -90, 90, 1, '°/с', true), vary: [-24, 36],
    hint: 'При 0°/с цвета не меняются со временем.' },
  neonGlow: { ...slider(color, 'Сила ореола', 64, 0, 100, 1, '%', undefined, 'Яркость основного неонового ореола вокруг дуг и шарика.'), vary: [25, 90] },
  glowRadius: { ...slider(color, 'Радиус ореола', 7, 1, 16, 1, 'ед.', true, 'Ширина размытия неонового свечения.'), vary: [4, 12], visible: (p: Parameters) => isNeon(p) && (Number(p.neonGlow) > 0 || Number(p.bloom) > 0) },
  bloom: { ...slider(color, 'Мягкая засветка', 54, 0, 100, 1, '%', true), vary: [20, 75],
    hint: 'Добавляет широкий рассеянный свет позади тонких линий.' },
  chroma: { ...slider(color, 'Цветовое расслоение', 1, 0, 4, 0.5, 'ед.', true, 'Сдвиг красного и синего контуров для эффекта хроматической аберрации.'), vary: [0, 2] },
  glowLayers: { ...slider(color, 'Слои засветки', 3, 1, 5, 1, undefined, true),
    hint: 'Больше слоёв дают более мягкий ореол и увеличивают нагрузку на отрисовку.',
    visible: (p: Parameters) => isNeon(p) && Number(p.bloom) > 0 },
  ballLight: { ...slider(color, 'Яркость шарика', 90, 30, 100, 1, '%', true, 'Непрозрачность и яркость ядра шарика.'), vary: [60, 100] },
  trailOpacity: { ...slider(color, 'Непрозрачность следа', 68, 0, 100, 1, '%', true, 'Прозрачность шлейфа за шариком.'), vary: [35, 90], visible: (p: Parameters) => isNeon(p) && Number(p.trail) > 0 },
} satisfies Schema;
