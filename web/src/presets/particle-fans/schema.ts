import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;
const arena = 'Арена и раунд', balls = 'Шарики', fan = 'Веера', light = 'Цвет и свет', effects = 'Частицы и следы';

export const schema = {
  arenaRadius: number(arena, 'Радиус арены', 284, 150, 310, 1, 'ед.', [260, 302], true, 'Радиус круглой арены, от стенок которой отскакивают шарики.'),
  roundSeconds: number(arena, 'Лимит времени', 18, 1, 60, 1, 'с', undefined, undefined, 'Через сколько секунд раунд закончится ничьей, если не останется один победитель.'),
  balls: number(balls, 'Количество шариков', 6, 2, 8, 1, undefined, [4, 7], undefined, 'Количество соревнующихся шариков с веерами лучей.'),
  radius: number(balls, 'Радиус шарика', 10, 4, 20, 1, 'ед.', [8, 14], true, 'Размер шариков (лучи исчезают при попадании в тело чужого шарика).'),
  x: number(balls, 'Центр старта X', 0, -180, 180, 1, 'ед.', undefined, true, 'Горизонтальная координата центра области появления шариков.'),
  y: number(balls, 'Центр старта Y', 0, -180, 180, 1, 'ед.', undefined, true, 'Вертикальная координата центра области появления шариков.'),
  spread: { ...number(balls, 'Разброс позиций', 200, 25, 285, 1, 'ед.', [165, 215], true), hint: 'Радиус расстановки вокруг центра старта.' },
  speed: number(balls, 'Скорость шариков', 65, 0, 1200, 1, 'ед./с', [60, 105], true, 'Постоянная скорость движения шариков внутри арены.'),
  rays: number(fan, 'Лучей на шарик', 12, 1, 16, 1, undefined, [9, 14], undefined, 'Количество лучей в веере у каждого шарика.'),
  length: { ...number(fan, 'Предел длины луча', 0, 0, 620, 5, 'ед.', undefined, true), hint: 'Ноль — луч до границы арены.' },
  aperture: { ...number(fan, 'Угол раскрытия', 100, 8, 360, 1, '°', [68, 118], undefined, 'Полный угол раскрытия веера лучей.'), visible: (p: Parameters) => Number(p.rays) > 1 },
  spin: number(fan, 'Скорость поворота', 42, 0, 180, 1, '°/с', [30, 66], undefined, 'Скорость поворота веера.'),
  direction: { kind: 'choice', mode: 'reset', group: fan, label: 'Ориентация веера', initial: 'alternate', hint: 'При слежении скорость поворота ограничивает подстройку к движению шарика.',
    options: { clockwise: 'По часовой стрелке', counterclockwise: 'Против часовой стрелки', alternate: 'Чередовать', heading: 'Плавно по движению' } },
  palette: { kind: 'choice', mode: 'live', group: light, label: 'Палитра', initial: 'prism', options: { prism: 'Призма', candy: 'Леденцы', solar: 'Солнечный ветер' }, hint: 'Цвета шариков, их лучей и искр.' },
  background: { kind: 'color', mode: 'live', group: light, label: 'Фон', initial: '#0c0a1d', hint: 'Цвет заливки или собственная фоновая картинка.' },
  lineWidth: { ...number(light, 'Толщина луча', 1.6, 0.5, 5, 0.1, 'ед.', [1, 2.4], true), mode: 'live', hint: 'Меняет рисунок, не область попадания.' },
  opacity: { ...number(light, 'Непрозрачность лучей', 0.55, 0.1, 1, 0.05, undefined, [0.4, 0.65], true, 'Прозрачность линий лучей.'), mode: 'live' },
  blend: { kind: 'choice', mode: 'live', group: light, label: 'Наложение света', initial: 'add', options: { add: 'Аддитивное', normal: 'Обычное' }, advanced: true, hint: 'Аддитивное смешение суммирует свет при наложении лучей.' },
  glow: { ...number(light, 'Ореол', 8, 0, 20, 1, 'ед.', [4, 12], undefined, 'Ширина мягкого ореола вокруг лучей и шариков.'), mode: 'live' },
  sparks: { ...number(effects, 'Искр на попадание', 6, 0, 10, 1, undefined, [3, 8], undefined, 'Сколько искр разлетается при сбивании луча.'), mode: 'live' },
  sparkSpeed: { ...number(effects, 'Скорость частиц', 100, 0, 260, 5, 'ед./с', [70, 155], true, 'Скорость разлёта искр после попадания.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  sparkLife: { ...number(effects, 'Время жизни частиц', 0.55, 0.1, 1.5, 0.05, 'с', [0.25, 0.8], true, 'Через сколько секунд искры полностью гаснут.'), mode: 'live', visible: (p: Parameters) => Number(p.sparks) > 0 },
  trailFade: { ...number(effects, 'Время затухания следа', 0.55, 0, 1.25, 0.05, 'с', [0.25, 0.85], true, 'Время затухания следа позади движущихся шариков.'), mode: 'live' },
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
  if (p.length > 0 && p.length < p.radius + 5) return 'Луч должен быть длиннее радиуса шарика хотя бы на 5 ед.';
  return null;
}
