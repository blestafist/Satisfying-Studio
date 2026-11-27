import { useId, useLayoutEffect, useRef } from 'react';
import { defaults } from '../simulation/preset';
import type { Preset } from '../simulation/preset';
import { presets } from '../simulation/registry';
import { DEFAULT_SEED } from '../simulation/seed';
import { Icon } from '../ui/Icon';
import { translatePreset, uiText, useLang } from '../ui/i18n';

function Poster({ preset }: { preset: Preset }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    const params = defaults(preset.schema);
    preset.create(params, DEFAULT_SEED).draw(ctx, params);
  }, [preset]);
  return <canvas className="preset-poster" ref={canvas} width={144} height={144} aria-hidden="true" />;
}

export function PresetPicker({ selected, choose }: { selected: string; choose: (id: string) => void }) {
  const name = useId();
  const lang = useLang();
  const t = uiText[lang];
  return <fieldset className="preset-strip">
    <legend><Icon name="layers" /> {t.presets} <span>{presets.length}</span></legend>
    <div className="preset-list">
      {presets.map((preset) => {
        const text = translatePreset(preset.id, preset, lang);
        return <label className="preset-option" key={preset.id}>
          <input type="radio" name={name} checked={preset.id === selected} onChange={() => choose(preset.id)}
            aria-labelledby={`${name}-${preset.id}`} aria-describedby={`${name}-${preset.id}-description`} />
          <Poster preset={preset} />
          <span className="preset-text"><strong id={`${name}-${preset.id}`}>{text.name}</strong>
            <span id={`${name}-${preset.id}-description`}>{text.description}</span></span>
          <span className="preset-check"><Icon name="check" /></span>
        </label>;
      })}
    </div>
  </fieldset>;
}
