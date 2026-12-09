import { quantize } from './preset.ts';
import type { Parameters, Preset } from './preset.ts';
import { seededRandom } from './seed.ts';

export type Variation = 'all' | 'physics' | 'visual' | 'colors' | 'trajectory';

function hslToHex(h: number, s: number, l: number) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}

export function vary(preset: Preset, params: Parameters, locked: ReadonlySet<string>, input: number, scope: Exclude<Variation, 'trajectory'>): Parameters | null {
  const random = seededRandom(input);
  for (let attempt = 0; attempt < 64; attempt++) {
    const next = { ...params };
    for (const [key, field] of Object.entries(preset.schema)) {
      if (locked.has(key) || scope === 'physics' && field.mode !== 'reset' || scope === 'visual' && field.mode !== 'live'
          || scope === 'colors' && (field.mode !== 'live' || field.kind === 'number')) continue;
      if (field.kind === 'number' && field.vary) {
        const [low, high] = field.vary;
        next[key] = quantize(low + random() * (high - low), field);
      } else if (field.kind === 'choice') {
        if (field.vary === false) continue;
        const choices = Object.keys(field.options);
        next[key] = choices[Math.floor(random() * choices.length)]!;
      } else if (field.kind === 'color') {
        next[key] = key === 'background'
          ? hslToHex(random() * 360, 0.25 + random() * 0.4, 0.03 + random() * 0.09)
          : hslToHex(random() * 360, 0.65 + random() * 0.35, 0.72 + random() * 0.22);
      }
    }
    if (!preset.validate(next)) return next;
  }
  return null;
}
