import { quantize } from './preset.ts';
import type { Parameters, Preset } from './preset.ts';
import { seededRandom } from './seed.ts';

export type Variation = 'all' | 'physics' | 'visual' | 'colors' | 'trajectory';

export function vary(preset: Preset, params: Parameters, locked: ReadonlySet<string>, input: number, scope: Exclude<Variation, 'trajectory'>): Parameters | null {
  const random = seededRandom(input);
  for (let attempt = 0; attempt < 32; attempt++) {
    const next = { ...params };
    for (const [key, field] of Object.entries(preset.schema)) {
      if (locked.has(key) || scope === 'physics' && field.mode !== 'reset' || scope === 'visual' && field.mode !== 'live'
          || scope === 'colors' && (field.mode !== 'live' || field.kind === 'number')) continue;
      if (field.kind === 'number' && field.vary) {
        const [low, high] = field.vary;
        next[key] = quantize(low + random() * (high - low), field);
      } else if (field.kind === 'choice' && field.mode === 'live') {
        const choices = Object.keys(field.options);
        next[key] = choices[Math.floor(random() * choices.length)]!;
      }
    }
    if (!preset.validate(next)) return next;
  }
  return null;
}
