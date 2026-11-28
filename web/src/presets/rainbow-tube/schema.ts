import type { Parameters, Schema } from '../../simulation/preset.ts';

const number = (group: string, label: string, initial: number, min: number, max: number, step: number, unit?: string, vary?: readonly [number, number], advanced?: boolean, hint?: string) =>
  ({ kind: 'number', mode: 'reset', group, label, initial, min, max, step, unit, vary, advanced, hint }) as const;

const arena = 'Арена', ball = 'Шарики', motion = 'Движение', color = 'Цвет и свет';

export const schema = {
  arena: number(arena, 'Радиус круга', 280, 140, 316, 1, 'ед.', [240, 308], true, 'Радиус замкнутого круга, внутри которого движется шарик.'),
  thickness: number(arena, 'Толщина круга', 5, 2, 14, 1, 'ед.', [3, 9], true, 'Толщина светящейся стенки круга.'),
  radius: number(ball, 'Начальный радиус', 10, 3, 40, 1, 'ед.', [6, 16], undefined, 'Начальный размер шарика и толщина следа на старте.'),
  growth: { ...number(ball, 'Рост при ударе', 0.35, 0, 5, 0.05, 'ед.', [0.2, 1.5]), hint: 'Увеличивает шарик при каждом отскоке от круга; 0 — постоянный размер.' },
  speed: number(ball, 'Начальная скорость', 150, 0, 700, 10, 'ед./с', [80, 320], undefined, 'Начальная скорость шарика в момент запуска.'),
  gravity: number(motion, 'Гравитация', 520, -1200, 1200, 10, 'ед./с²', [300, 760], undefined, 'Ускорение вниз (или вверх при отрицательном значении).'),
  slide: { ...number(motion, 'Скольжение по кругу', 0, 0, 100, 5, '%', [0, 100]), hint: '0% — упругие отскоки, 100% — плавное скольжение по дуге.' },
  bounce: { ...number(motion, 'Упругость', 1, 0, 1.15, 0.01, undefined, [0.95, 1.05], undefined, 'Какая доля перпендикулярной скорости сохраняется при отскоке от круга.'), visible: (p: Parameters) => Number(p.slide) < 100 },
  boost: number(motion, 'Ускорение при ударе', 6, 0, 100, 1, 'ед./с', [0, 20], true, 'Дополнительный импульс скорости при каждом ударе о круг.'),
  friction: number(motion, 'Трение о круг', 0, 0, 0.3, 0.01, undefined, [0, 0.08], true, 'Торможение при скольжении и касании стенки круга.'),
  cap: number(motion, 'Предел скорости', 950, 200, 1600, 10, 'ед./с', [700, 1300], true, 'Максимально допустимая скорость шарика.'),
  trailStyle: { kind: 'choice', mode: 'live', group: color, label: 'Стиль следа', initial: 'tube', options: { tube: '3D-трубка', ribbon: 'Сплошной след', dots: 'Точки' }, hint: 'Внешний вид следа: объёмная 3D-трубка, сплошная лента или точки.' },
  trail: { ...number(color, 'Длина следа', 35, 0, 60, 1, 'с', [15, 50]), mode: 'live', hint: 'Сколько секунд сохраняется след позади шарика.' },
  hueSpeed: { ...number(color, 'Сдвиг радуги', 75, 0, 240, 5, '°/с', [35, 140], undefined, 'Скорость перелива цветов радуги вдоль следа и шарика.'), mode: 'live', visible: (p: Parameters) => Number(p.trail) > 0 || p.ringSync === 'bounceHue' },
  hueShift: { ...number(color, 'Начальный оттенок', 45, 0, 359, 1, '°', [0, 359], true, 'Стартовый цвет радуги в начале сцены.'), mode: 'live' },
  ringSync: { kind: 'choice', mode: 'live', group: color, label: 'Цвет круга', initial: 'bounceHue', options: { bounceHue: 'Менять при ударе', fixed: 'Свой цвет' }, advanced: true, hint: 'Меняется ли цвет круга при каждом ударе или задан вручную.' },
  ringColor: { kind: 'color', mode: 'live', group: color, label: 'Оттенок круга', initial: '#ffd54f', advanced: true, hint: 'Фиксированный цвет контура круга.', visible: (p: Parameters) => p.ringSync === 'fixed' },
  background: { kind: 'color', mode: 'live', group: color, label: 'Фон', initial: '#000000', hint: 'Цвет заливки или собственная фоновая картинка.' },
  glow: { ...number(color, 'Свечение', 14, 0, 30, 1, undefined, [6, 24], undefined, 'Сила неонового свечения круга и шарика.'), mode: 'live' },
} satisfies Schema;

export type TubeParameters = Parameters<typeof schema>;

export function maxBallRadius(p: Pick<TubeParameters, 'arena' | 'thickness'>) {
  return p.arena - p.thickness / 2 - 0.5;
}

export function validate(p: TubeParameters) {
  if (p.radius + p.thickness / 2 + 4 >= p.arena) return 'Шарик не помещается в круге.';
  return null;
}
