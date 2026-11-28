import { createContext, useContext } from 'react';
import type { Field, Schema } from '../simulation/preset.ts';

export type Lang = 'ru' | 'en';
export const LangContext = createContext<Lang>('ru');
export const useLang = () => useContext(LangContext);

const unitEn: Record<string, string> = {
  '°': '°',
  '°/с': '°/s',
  'с': 's',
  '1/с': '1/s',
  'ед.': 'units',
  'ед./с': 'units/s',
  'ед./с²': 'units/s²',
  'Гц': 'Hz',
  'ударов': 'hits',
  'тиков': 'ticks',
  '%': '%',
  '×': '×',
};

const groupEn: Record<string, string> = {
  'Кольца': 'Rings',
  'Вращение': 'Rotation',
  'Шарики': 'Balls',
  'Движение': 'Motion',
  'Цвет и свет': 'Color & Light',
  'Арена и раунд': 'Arena & Round',
  'Веера': 'Fans',
  'Частицы и следы': 'Particles & Trails',
  'Палитра': 'Palette',
  'Свечение': 'Glow',
  'Шарик и след': 'Ball & Trail',
  'Арена': 'Arena',
  'Ловушки': 'Traps',
  'Вращение и движение': 'Rotation & Motion',
  'Физика': 'Physics',
  'Объекты': 'Movers',
  'Восстановление': 'Regeneration',
  'Поле': 'Field',
  'Разрушение': 'Destruction',
  'Цвет и частицы': 'Color & Particles',
  'Арена и дуги': 'Arena & Arcs',
  'Триггеры': 'Triggers',
};

const labelEn: Record<string, string> = {
  // Ring Escape & Neon Rings
  count: 'Ring count',
  gap: 'Gap width',
  inner: 'Inner radius',
  outer: 'Outer radius',
  thickness: 'Arc thickness',
  outcome: 'After pass',
  spin: 'Rotation speed',
  spinProfile: 'Speed by size',
  spinRatio: 'Speed ratio',
  spinDelta: 'Speed shift to rim',
  spread: 'Speed spread',
  phase: 'First gap angle',
  offset: 'Gap offset',
  direction: 'Direction',
  balls: 'Ball count',
  radius: 'Ball radius',
  x: 'Position X',
  y: 'Position Y',
  vx: 'Initial velocity X',
  vy: 'Initial velocity Y',
  gx: 'Gravity X',
  gy: 'Gravity Y',
  bounce: 'Elasticity',
  drag: 'Damping',
  cap: 'Speed limit',
  boost: 'Impact boost',
  palette: 'Palette',
  background: 'Background',
  ballColor: 'Ball color',
  trail: 'Trail length',
  glow: 'Glow',
  // Neon Rings
  hueSpeed: 'Hue shift',
  glowRadius: 'Glow radius',
  bloom: 'Soft bloom',
  chroma: 'Chromatic split',
  glowLayers: 'Glow layers',
  ballLight: 'Ball brightness',
  trailOpacity: 'Trail opacity',
  // Particle Fans
  arenaRadius: 'Arena radius',
  roundSeconds: 'Time limit',
  speed: 'Speed',
  rays: 'Rays per ball',
  length: 'Max ray length',
  aperture: 'Fan angle',
  lineWidth: 'Ray thickness',
  opacity: 'Ray opacity',
  blend: 'Light blend',
  sparks: 'Sparks per hit',
  sparkSpeed: 'Particle speed',
  sparkLife: 'Particle lifetime',
  trailFade: 'Trail fade time',
  // Rotating Traps
  arena: 'Arena radius',
  trapRadius: 'Trap radius',
  orbit: 'Orbit radius',
  spinMode: 'Trap speeds',
  orbitSpeed: 'Orbit speed',
  pulse: 'Size amplitude',
  pulseRate: 'Size frequency',
  gravity: 'Gravity',
  friction: 'Arc friction',
  arenaColor: 'Arena color',
  // Ring Erosion
  segments: 'Segments per ring',
  strength: 'Segment strength',
  movers: 'Mover count',
  size: 'Mover size',
  damage: 'Damage radius',
  regen: 'Regeneration',
  regenDelay: 'Regen delay',
  regenRate: 'Regen speed',
  trailColor: 'Trail color',
  // Rainbow Destruction
  shape: 'Field shape',
  fieldRadius: 'Circle radius',
  fieldWidth: 'Rectangle width',
  fieldHeight: 'Rectangle height',
  layout: 'Grid',
  spacing: 'Cell spacing',
  cellSize: 'Cell size',
  colorMode: 'Coloring',
  reverse: 'Palette order',
  hueShift: 'Hue shift',
  saturation: 'Saturation',
  // Ball Multiplier
  arcs: 'Arc count',
  arcInner: 'First arc radius',
  arcStep: 'Arc spacing',
  triggers: 'Trigger count',
  triggerRadius: 'Trigger radius',
  cooldown: 'Trigger cooldown',
  action1: 'Trigger 1',
  action2: 'Trigger 2',
  action3: 'Trigger 3',
  action4: 'Trigger 4',
  maxBalls: 'Ball budget',
  arcColor: 'Arc color',
};

const presetFieldOverrides: Record<string, Record<string, string>> = {
  'particle-fans': {
    x: 'Spawn center X',
    y: 'Spawn center Y',
    spread: 'Position spread',
    speed: 'Ball speed',
    spin: 'Turn speed',
    direction: 'Fan orientation',
  },
  'neon-rings': {
    palette: 'Ring palette',
    glow: 'Halo strength',
  },
  'rotating-traps': {
    count: 'Trap count',
    phase: 'Initial gap phase',
    speed: 'Initial speed',
    palette: 'Arc palette',
    ballColor: 'Ball color',
  },
  'ring-erosion': {
    thickness: 'Ring thickness',
    regen: 'Regeneration',
  },
  'rainbow-destruction': {
    strength: 'Cell strength',
    regen: 'Regenerate after',
    ballColor: 'Ball color',
    sparks: 'Particles per cell',
    glow: 'Ball glow',
  },
  'ball-multiplier': {
    spin: 'Arc rotation',
    balls: 'Initial ball count',
    speed: 'Initial speed',
  },
};

const hintEn: Record<string, string> = {
  'Радиус расстановки вокруг центра старта.': 'Placement radius around the spawn center.',
  'Ноль — луч до границы арены.': 'Zero extends the ray to the arena boundary.',
  'При слежении скорость поворота ограничивает подстройку к движению шарика.': 'In heading mode, turn speed limits how fast the fan aligns with ball motion.',
  'Меняет рисунок, не область попадания.': 'Changes visuals only, not the hit area.',
  'Три цветовые точки от внутреннего кольца к внешнему.': 'Three color stops from the inner ring to the outer ring.',
  'При 0°/с цвета не меняются со временем.': 'At 0°/s, colors stay static over time.',
  'Добавляет широкий рассеянный свет позади тонких линий.': 'Adds wide diffused light behind thin lines.',
  'Больше слоёв дают более мягкий ореол и увеличивают нагрузку на отрисовку.': 'More layers create a softer glow but increase rendering load.',
  'Расстояние центров ловушек от центра арены.': 'Distance of trap centers from the arena center.',
  'Доля радиуса, на которую ловушка «дышит».': 'Fraction of the radius by which the trap pulses.',
  'Сегменты в этом радиусе от центра объекта теряют прочность.': 'Segments within this radius from the mover center lose strength.',
  'Для режима «После задержки».': 'Used in “After delay” mode.',
  'Прочности в секунду, для режима «Постепенно».': 'Strength per second, used in “Gradual” mode.',
  'Для круглого поля.': 'For a circular field.',
  'Для прямоугольного поля.': 'For a rectangular field.',
  'Только рисунок; разрушение считается по центрам ячеек.': 'Visual only; destruction uses cell centers.',
  'Одно попадание на ячейку от одного шарика за тик.': 'One hit per cell from each ball per tick.',
  'Ноль — без восстановления: сцена завершается, когда поле разрушено.': 'Zero disables regeneration: the scene ends once the field is cleared.',
  'После срабатывания триггер молчит это время; удержание внутри не срабатывает повторно.': 'Trigger ignores re-entry for this duration; staying inside does not refire.',
  'Лишние копии не создаются; лимит сам по себе не завершает сцену.': 'Extra copies are skipped; reaching the budget does not end the scene.',
};

const optionEn: Record<string, Record<string, string>> = {
  outcome: { shrink: 'Shrink arc', remove: 'Remove ring', keep: 'Keep ring' },
  spinProfile: { uniform: 'Uniform', innerFast: 'Smaller = faster', outerFast: 'Larger = faster' },
  direction: {
    same: 'Unified',
    alternate: 'Alternate',
    reverse: 'Flip on pass',
    clockwise: 'Clockwise',
    counterclockwise: 'Counterclockwise',
    heading: 'Follow motion',
  },
  palette: {
    spectrum: 'Spectrum',
    dusk: 'Dusk',
    mint: 'Aquamarine',
    heat: 'Heat',
    prism: 'Prism',
    candy: 'Candy',
    solar: 'Solar Wind',
    ion: 'Ion Spectrum',
    orchid: 'Ultraviolet',
    flare: 'Solar Flare',
    ocean: 'Ocean',
    ember: 'Ember',
    laser: 'Laser',
    aurora: 'Aurora',
    mono: 'Monochrome',
    arcade: 'Arcade',
    pastel: 'Pastel',
    neon: 'Neon',
  },
  blend: { add: 'Additive', normal: 'Normal' },
  spinMode: { sync: 'Synchronized', spread: 'Varied' },
  regen: { none: 'No regeneration', delay: 'After delay', gradual: 'Gradual' },
  shape: { circle: 'Circle', rect: 'Rectangle' },
  layout: { hex: 'Hexagonal', square: 'Square', scatter: 'Scattered' },
  colorMode: {
    radial: 'Radial rainbow',
    spiral: 'Spiral rainbow',
    horizontal: 'Horizontal stripes',
    vertical: 'Vertical stripes',
    angular: 'Angular gradient',
    checker: 'Checkerboard',
    noise: 'Noise',
  },
  reverse: { forward: 'Forward', reverse: 'Reverse' },
  action1: { remove: '−1 (remove ball)', split: 'Split', color: 'Change color', speed: 'Speed up' },
  action2: { remove: '−1 (remove ball)', split: 'Split', color: 'Change color', speed: 'Speed up' },
  action3: { remove: '−1 (remove ball)', split: 'Split', color: 'Change color', speed: 'Speed up' },
  action4: { remove: '−1 (remove ball)', split: 'Split', color: 'Change color', speed: 'Speed up' },
};

const presetEn: Record<string, { name: string; description: string; statusLabel: string }> = {
  'ring-escape': {
    name: 'Ring Escape',
    description: 'A ball seeks its way out through a spiral of rotating arcs.',
    statusLabel: 'Rings cleared',
  },
  'particle-fans': {
    name: 'Particle Fans',
    description: 'Colored fans extinguish ray by ray when crossed by rival balls.',
    statusLabel: 'Balls remaining',
  },
  'neon-rings': {
    name: 'Neon Rings',
    description: 'Glowing arcs shift hues while the ball leaves a luminous trail.',
    statusLabel: 'Rings cleared',
  },
  'rotating-traps': {
    name: 'Rotating Traps',
    description: 'Balls weave through gaps in orbiting C-shaped arcs.',
    statusLabel: 'Balls in traps',
  },
  'ring-erosion': {
    name: 'Ring Erosion',
    description: 'Glowing movers burn away thin rings segment by segment.',
    statusLabel: 'Segments left',
  },
  'rainbow-destruction': {
    name: 'Rainbow Field',
    description: 'Balls carve dark paths across a dense rainbow grid.',
    statusLabel: 'Cells left',
  },
  'ball-multiplier': {
    name: 'Ball Multiplier',
    description: 'Balls drop through arcs and multiply on colored triggers.',
    statusLabel: 'Balls / budget',
  },
};

export const uiText = {
  ru: {
    themes: { dark: 'Тёмная', light: 'Светлая', system: 'Системная' },
    themeAria: 'Тема интерфейса',
    themeTitle: (name: string) => `Тема: ${name}`,
    langCode: 'RU',
    langAria: 'Язык: Русский. Переключить на English',
    langTitle: 'Язык: Русский (нажмите для English)',
    export: 'Экспорт',
    presets: 'Пресеты',
    settings: 'Настройки',
    chooseScene: 'Выбор сцены',
    sceneSettings: 'Настройки сцены',
    inspector: 'Инспектор',
    resetAll: 'Сбросить параметры и seed',
    variationsAria: 'Вариации',
    variation: 'Вариация',
    variationScopeAria: 'Что менять при рандомизации',
    scopes: { all: 'Все параметры', physics: 'Физика', visual: 'Внешний вид', colors: 'Палитра', trajectory: 'Траектория' },
    levelAria: 'Режим настроек',
    levels: { simple: 'Лёгкий', expert: 'Инженерный' },
    sectionAria: 'Раздел настроек',
    sections: {
      reset: { label: 'Физика', note: 'Правки физики запускают сцену с начала.' },
      live: { label: 'Внешний вид', note: 'Правки видны сразу, даже на паузе.' },
    },
    lockAria: (label: string) => `Блокировка: ${label}`,
    lockTitle: (locked: boolean) => (locked ? 'Разблокировать в рандоме' : 'Защитить от рандома'),
    resetFieldAria: (label: string) => `Сброс: ${label}`,
    resetFieldTitle: 'Вернуть значение по умолчанию',
    previewEyebrow: 'Предпросмотр',
    canvasAria: 'Кадр процедурной анимации',
    canvasError: 'Canvas 2D недоступен. Проверьте настройки браузера.',
    playbackAria: 'Воспроизведение',
    play: 'Играть',
    pause: 'Пауза',
    playTitle: 'Пробел — пауза или воспроизведение',
    stepGroupAria: 'Начало и шаг кадра',
    restart: 'Сначала',
    step: 'Один шаг',
    stepTitle: 'Один шаг симуляции',
    playbackSpeedAria: 'Скорость воспроизведения',
    secUnit: 'с',
    seed: 'Seed',
    randomSeed: 'Случайный seed',
    seedInvalid: 'Введите целое число от 0 до 4294967295.',
    seedRejected: 'Для этого seed нет совместимой конфигурации. Снимите часть блокировок.',
    variationRejected: 'Не нашлось совместимой вариации. Попробуйте снять часть блокировок.',
    roundFinished: 'Раунд завершён.',
    repeatHint: 'Нажмите «Играть», чтобы повторить.',
    close: 'Закрыть',
    cancel: 'Отменить',
    exportEyebrow: 'Вывод сцены',
    exportTitle: 'Экспорт',
    fileFormatAria: 'Формат файла',
    noAudio: 'без звука',
    mp4Copy: 'Ролик строится с начала по текущим настройкам и seed. Предпросмотр не перематывается.',
    pngCopy: 'Снимок текущего кадра, без интерфейса и водяных знаков.',
    durationModeAria: 'Длительность ролика',
    durationFixed: 'Задать время',
    durationAuto: (tail: number) => `До финала + ${tail} с`,
    endlessTitle: 'Сцена бесконечная — у неё нет финала.',
    endlessCopy: 'Сцена бесконечная, поэтому режим «До финала» недоступен.',
    durationLabel: 'Длительность, с',
    autoCopy: (tail: number, max: number) => `С начала до выхода из последнего кольца (или финала) + ${tail} с, максимум ${max} с.`,
    progressAria: 'Прогресс экспорта',
    unsupportedMp4: 'H.264 недоступен. Выберите PNG или переключитесь на браузер с WebCodecs и H.264.',
    unsupportedMp4Detail: 'В этом браузере недоступен H.264 для выбранного профиля. Можно сохранить PNG или открыть студию в браузере с поддержкой H.264 и WebCodecs.',
    generateBtn: (ext: string) => `Сформировать ${ext}`,
    downloadBtn: (ext: string) => `Скачать ${ext}`,
    durationError: (min: number, max: number) => `Введите целое число от ${min} до ${max} секунд.`,
    checkingEncoder: 'Проверяем кодировщик H.264…',
    preparingSnapshot: 'Готовим снимок…',
    renderingEncoding: 'Рендер и кодирование…',
    fileReady: 'Файл готов к скачиванию.',
    fileReadyAuto: (sec: string) => `Файл готов к скачиванию (${sec} с).`,
    fileReadyAutoLimit: (max: number) => `Файл готов (${max}.0 с — достигнут предел длительности).`,
    fileNotFinished: (max: number) => `Сцена не завершилась за ${max} с — ролик остановлен по лимиту.`,
    exportCanceled: 'Экспорт отменён.',
    exportFailed: 'Не удалось создать файл. Попробуйте снова или выберите PNG.',
  },
  en: {
    themes: { dark: 'Dark', light: 'Light', system: 'System' },
    themeAria: 'Interface theme',
    themeTitle: (name: string) => `Theme: ${name}`,
    langCode: 'EN',
    langAria: 'Language: English. Switch to Russian',
    langTitle: 'Language: English (click for Русский)',
    export: 'Export',
    presets: 'Presets',
    settings: 'Settings',
    chooseScene: 'Choose scene',
    sceneSettings: 'Scene settings',
    inspector: 'Inspector',
    resetAll: 'Reset parameters and seed',
    variationsAria: 'Variations',
    variation: 'Variation',
    variationScopeAria: 'What to randomize',
    scopes: { all: 'All parameters', physics: 'Physics', visual: 'Appearance', colors: 'Palette', trajectory: 'Trajectory' },
    levelAria: 'Settings mode',
    levels: { simple: 'Simple', expert: 'Expert' },
    sectionAria: 'Settings section',
    sections: {
      reset: { label: 'Physics', note: 'Physics edits restart the scene from the beginning.' },
      live: { label: 'Appearance', note: 'Appearance edits apply immediately, even when paused.' },
    },
    lockAria: (label: string) => `Lock: ${label}`,
    lockTitle: (locked: boolean) => (locked ? 'Unlock in randomization' : 'Protect from randomization'),
    resetFieldAria: (label: string) => `Reset: ${label}`,
    resetFieldTitle: 'Restore default value',
    previewEyebrow: 'Preview',
    canvasAria: 'Procedural animation frame',
    canvasError: 'Canvas 2D is unavailable. Check your browser settings.',
    playbackAria: 'Playback',
    play: 'Play',
    pause: 'Pause',
    playTitle: 'Space — pause or play',
    stepGroupAria: 'Restart and single step',
    restart: 'Restart',
    step: 'Step',
    stepTitle: 'One simulation step',
    playbackSpeedAria: 'Playback speed',
    secUnit: 's',
    seed: 'Seed',
    randomSeed: 'Random seed',
    seedInvalid: 'Enter an integer from 0 to 4294967295.',
    seedRejected: 'No valid configuration found for this seed. Unlock some fields.',
    variationRejected: 'No compatible variation found. Try unlocking some fields.',
    roundFinished: 'Round finished.',
    repeatHint: 'Press Play to repeat.',
    close: 'Close',
    cancel: 'Cancel',
    exportEyebrow: 'Scene output',
    exportTitle: 'Export',
    fileFormatAria: 'File format',
    noAudio: 'no audio',
    mp4Copy: 'Video is rendered from the start using current settings and seed. Preview does not seek.',
    pngCopy: 'Snapshot of the current frame without UI or watermarks.',
    durationModeAria: 'Clip duration',
    durationFixed: 'Set time',
    durationAuto: (tail: number) => `Until end + ${tail} s`,
    endlessTitle: 'This scene is endless — it has no finish.',
    endlessCopy: 'This scene is endless, so “Until end” mode is unavailable.',
    durationLabel: 'Duration, s',
    autoCopy: (tail: number, max: number) => `From start until exiting the last ring (or finish) + ${tail} s, up to ${max} s.`,
    progressAria: 'Export progress',
    unsupportedMp4: 'H.264 is unavailable. Choose PNG or switch to a browser with WebCodecs and H.264.',
    unsupportedMp4Detail: 'H.264 is unavailable for this profile in this browser. You can save PNG or open the studio in a browser with H.264 and WebCodecs support.',
    generateBtn: (ext: string) => `Create ${ext}`,
    downloadBtn: (ext: string) => `Download ${ext}`,
    durationError: (min: number, max: number) => `Enter a whole number from ${min} to ${max} seconds.`,
    checkingEncoder: 'Checking H.264 encoder…',
    preparingSnapshot: 'Preparing snapshot…',
    renderingEncoding: 'Rendering and encoding…',
    fileReady: 'File ready to download.',
    fileReadyAuto: (sec: string) => `File ready to download (${sec} s).`,
    fileReadyAutoLimit: (max: number) => `File ready (${max}.0 s — duration limit reached).`,
    fileNotFinished: (max: number) => `Scene did not finish within ${max} s — clip stopped at limit.`,
    exportCanceled: 'Export canceled.',
    exportFailed: 'Could not create file. Try again or choose PNG.',
  },
} as const;

export function translatePreset(id: string, fallback: { name: string; description: string; statusLabel: string }, lang: Lang) {
  return lang === 'en' ? (presetEn[id] ?? fallback) : fallback;
}

export function translateField(presetId: string, key: string, field: Field, lang: Lang) {
  if (lang === 'ru') return field;
  const label = presetFieldOverrides[presetId]?.[key] ?? labelEn[key] ?? field.label;
  const group = groupEn[field.group] ?? field.group;
  const hint = field.hint ? (hintEn[field.hint] ?? field.hint) : undefined;
  if (field.kind === 'number') {
    const unit = field.unit ? (unitEn[field.unit] ?? field.unit) : undefined;
    return { ...field, label, group, hint, unit };
  }
  if (field.kind === 'choice') {
    const map = optionEn[key] ?? {};
    const options = Object.fromEntries(Object.entries(field.options).map(([k, v]) => [k, map[k] ?? v]));
    return { ...field, label, group, hint, options };
  }
  return { ...field, label, group, hint };
}

const staticMessages: Record<string, string> = {
  'Внешний радиус должен быть больше внутреннего.': 'Outer radius must be greater than inner radius.',
  'Шарик не пройдёт через проём. Увеличьте угол или уменьшите шарик.': 'The ball cannot fit through the gap. Increase the gap or shrink the ball.',
  'Начальная позиция должна оставлять шарики внутри первого кольца.': 'Initial position must keep balls inside the first ring.',
  'Начальные позиции должны помещаться в арене с учётом разброса и радиуса шариков.': 'Initial positions must fit inside the arena including spread and ball radius.',
  'Стартовые позиции слишком близко. Увеличьте разброс или уменьшите размер либо количество шариков.': 'Spawn positions are too close. Increase spread or reduce ball size or count.',
  'Луч должен быть длиннее радиуса шарика хотя бы на 5 ед.': 'Ray length must exceed ball radius by at least 5 units.',
  'Ловушки выходят за арену: уменьшите орбиту, радиус ловушки или амплитуду размера.': 'Traps extend outside the arena: reduce orbit, trap radius, or pulse amplitude.',
  'Шарик не пройдёт через проём. Увеличьте проём или ловушку либо уменьшите шарик.': 'The ball cannot fit through the gap. Increase gap or trap size, or shrink the ball.',
  'Ловушка слишком мала для шарика.': 'Trap is too small for the ball.',
  'Кольца слипаются: уменьшите толщину или число колец.': 'Rings overlap: reduce thickness or ring count.',
  'Шарик не помещается в поле.': 'The ball does not fit inside the field.',
  'В поле нет ни одной ячейки. Уменьшите шаг.': 'The field has no cells. Reduce spacing.',
  'Шарику тесно между дугами: увеличьте шаг или уменьшите шарик.': 'Ball is too tight between arcs: increase spacing or shrink the ball.',
  'Дуги не помещаются в арене: уменьшите их число, шаг или первый радиус.': 'Arcs do not fit inside the arena: reduce count, spacing, or inner radius.',
  'Шарик не пройдёт в проём первой дуги.': 'The ball cannot fit through the first arc gap.',
  'Триггеры не помещаются под дугами: уменьшите их радиус или дуги.': 'Triggers do not fit below the arcs: shrink trigger radius or arcs.',
  'Начальное число шариков больше бюджета.': 'Initial ball count exceeds the budget.',
  'Ничья: все шарики выбыли на одном шаге.': 'Draw: all balls were eliminated on the same tick.',
  'Лимит времени: победитель не определён.': 'Time limit: no winner.',
  'Поле полностью разрушено.': 'Field completely destroyed.',
};

export function translateMessage(message: string, lang: Lang, presetId?: string, schema?: Schema): string {
  if (lang === 'ru') return message;
  if (staticMessages[message]) return staticMessages[message];

  let m = /^Проверьте параметр «(.+)»\.$/.exec(message);
  if (m) {
    const entry = schema ? Object.entries(schema).find(([, field]) => field.label === m![1]) : undefined;
    const translated = entry && presetId ? translateField(presetId, entry[0], entry[1], lang).label : m[1];
    return `Check parameter “${translated}”.`;
  }
  m = /^Шарику тесно между кольцами: нужен шаг от (\S+) ед\. Уменьшите число колец, радиус шарика или толщину дуги либо разнесите кольца\.$/.exec(message);
  if (m) return `Ball is too tight between rings: step of at least ${m[1]} units needed. Reduce ring count, ball radius, or thickness, or spread rings apart.`;
  m = /^Дуги движутся слишком быстро \(предел (\d+) ед\.\/с у края\)\. Уменьшите вращение, орбиту или пульсацию\.$/.exec(message);
  if (m) return `Arcs move too fast (limit ${m[1]} units/s at the rim). Reduce spin, orbit speed, or pulse.`;
  m = /^Слишком много сегментов: кольца × сегменты не больше (\d+)\.$/.exec(message);
  if (m) return `Too many segments: rings × segments must be at most ${m[1]}.`;
  m = /^Слишком много ячеек \((\d+), предел (\d+)\)\. Увеличьте шаг или уменьшите поле\.$/.exec(message);
  if (m) return `Too many cells (${m[1]}, limit ${m[2]}). Increase spacing or shrink the field.`;
  m = /^Победил шарик №(\d+)\.$/.exec(message);
  if (m) return `Ball #${m[1]} won.`;
  m = /^Шариков не осталось\. Пик — (\d+)\.$/.exec(message);
  if (m) return `No balls left. Peak — ${m[1]}.`;

  return message;
}
