import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const arena = 'Арена и раунд', balls = 'Шарики', fan = 'Веера', light = 'Цвет и свет', effects = 'Частицы и следы';

export const schema = {
  arenaRadius: number(arena, 'Радиус арены', 284, 150, 310, 1, 'ед.', [260, 302], true, 'Радиус круглой арены, от стенок которой отскакивают шарики.'),
  roundSeconds: number(arena, 'Лимит времени', 18, 1, 60, 1, 'с', undefined, undefined, 'Через сколько секунд раунд остановится, если победитель не определился.'),
  balls: number(balls, 'Количество шариков', 3, 2, 8, 1, undefined, [3, 5], undefined, 'Количество шариков, которые перерезают чужие нити.'),
  radius: number(balls, 'Радиус шарика', 15, 4, 20, 1, 'ед.', [11, 18], true, 'Размер шарика и радиус, в котором он может перерезать чужую нить.'),
  x: number(balls, 'Центр старта X', 0, -180, 180, 1, 'ед.', undefined, true, 'Горизонтальная координата центра области появления шариков.'),
  y: number(balls, 'Центр старта Y', 0, -180, 180, 1, 'ед.', undefined, true, 'Вертикальная координата центра области появления шариков.'),
  spread: number(balls, 'Разброс позиций', 166, 25, 285, 1, 'ед.', [145, 190], true, 'Радиус расстановки вокруг центра старта.'),
  speed: number(balls, 'Скорость шариков', 100, 0, 1200, 1, 'ед./с', [85, 140], true, 'Постоянная скорость движения шариков внутри арены.'),
  threads: number(fan, 'Нитей на шарик', 8, 1, 16, 1, undefined, [5, 10], undefined, 'Сколько нитей прикреплено к шарику в начале раунда. Без нитей шарик выбывает.'),
  anchorSpread: { ...number(fan, 'Ширина веера', 85, 10, 95, 1, '%', [70, 95], undefined, 'Какую часть своего сектора обода занимают точки крепления.'), visible: (p: Parameters) => Number(p.threads) > 1 },
  palette: { kind: 'choice', mode: 'live', group: light, label: 'Палитра', initial: 'prism', options: { prism: 'Призма', candy: 'Леденцы', solar: 'Солнечный ветер' }, hint: 'Цвета шариков, нитей и искр.' },
  background: { kind: 'color', mode: 'live', group: light, label: 'Фон', initial: '#10151f', hint: 'Цвет заливки или собственная фоновая картинка.' },
  lineWidth: { ...number(light, 'Толщина нити', 1.8, 0.5, 5, 0.1, 'ед.', [1.4, 2.4], true), mode: 'live', hint: 'Меняет рисунок, не область попадания.' },
  opacity: { ...number(light, 'Непрозрачность нитей', 0.8, 0.1, 1, 0.05, undefined, [0.6, 0.95], true, 'Прозрачность линий нитей.'), mode: 'live' },
  blend: { kind: 'choice', mode: 'live', group: light, label: 'Наложение света', initial: 'normal', options: { add: 'Аддитивное', normal: 'Обычное' }, advanced: true, hint: 'Аддитивное смешение суммирует свет при наложении нитей.' },
  glow: { ...number(light, 'Ореол', 3, 0, 20, 1, 'ед.', [0, 8], undefined, 'Ширина мягкого ореола вокруг нитей и шариков.'), mode: 'live' },
  sparks: { ...number(effects, 'Искр на разрыв', 5, 0, 10, 1, undefined, [3, 8], undefined, 'Сколько искр разлетается в точке разрыва нити.'), mode: 'live' },
  sparkSpeed: { ...number(effects, 'Скорость частиц', 100, 0, 260, 5, 'ед./с', [70, 155], true, 'Скорость разлёта искр после попадания.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  sparkLife: { ...number(effects, 'Время жизни частиц', 0.35, 0.1, 1.5, 0.05, 'с', [0.25, 0.8], true, 'Через сколько секунд искры полностью гаснут.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  trailFade: { ...number(effects, 'Время затухания следа', 0, 0, 1.25, 0.05, 'с', [0, 0.45], true, 'Время затухания следа позади движущихся шариков.'), mode: 'live' },
} satisfies Schema;

export type FanParameters = Parameters<typeof schema>;

// With this jitter the smallest adjacent angle is 76% of a sector.
export const SPAWN_ANGLE_JITTER = 0.12;
export const SPAWN_MIN_RADIUS = 0.82;

export function validate(p: FanParameters) {
  if (Math.hypot(p.x, p.y) + p.spread + p.radius > p.arenaRadius) {
    return 'Начальные позиции должны помещаться в арене с учётом разброса и радиуса шариков.';
  }
  if (2 * SPAWN_MIN_RADIUS * p.spread * Math.sin((1 - 2 * SPAWN_ANGLE_JITTER) * Math.PI / p.balls) < 2 * p.radius + 4) {
    return 'Стартовые позиции слишком близко. Увеличьте разброс или уменьшите размер либо количество шариков.';
  }
  return null;
}
