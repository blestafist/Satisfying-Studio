import { useId, useState } from 'react';
import type { Field as FieldSpec, Parameters, Preset } from '../simulation/preset';
import type { Variation } from '../simulation/variation';
import { Icon } from '../ui/Icon';
import { translateField, uiText, useLang } from '../ui/i18n';

function NumberControl({ field, id, hintId, value, change }: {
  field: Extract<FieldSpec, { kind: 'number' }>; id: string; hintId?: string; value: number; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  function commitText() {
    if (draft === null) return;
    const raw = draft.trim().replace(',', '.');
    change(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN);
    setDraft(null);
  }
  function commitSlider() {
    if (drag !== null) change(drag);
    setDrag(null);
  }
  const fraction = ((drag ?? value) - field.min) / (field.max - field.min);
  return <div className="numeric">
    <input type="range" aria-labelledby={`${id}-label`} aria-describedby={hintId} aria-valuetext={`${drag ?? value}${field.unit ? ` ${field.unit}` : ''}`}
      style={{ backgroundImage: `linear-gradient(to right, var(--md-sys-color-primary) ${fraction * 100}%, var(--md-sys-color-secondary-container) 0)` }}
      min={field.min} max={field.max} step={field.step} value={drag ?? value}
      onChange={(e) => field.mode === 'live' ? change(+e.target.value) : setDrag(+e.target.value)}
      onPointerUp={commitSlider} onPointerCancel={() => setDrag(null)} onKeyUp={commitSlider} onBlur={commitSlider} />
    <input className="numeric-value" id={id} type="text" aria-describedby={hintId} inputMode="decimal" autoComplete="off" value={draft ?? String(drag ?? value)}
      onChange={(e) => setDraft(e.target.value)} onBlur={commitText} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  </div>;
}

function InspectorField({ field, value, locked, change, toggleLock }: {
  field: FieldSpec; value: number | string; locked: boolean; change: (value: number | string) => void; toggleLock: () => void;
}) {
  const id = useId();
  const hintId = field.hint ? `${id}-hint` : undefined;
  const t = uiText[useLang()];
  return <div className="parameter">
    <div className="parameter-heading">
      <label id={`${id}-label`} htmlFor={id}>{field.label}{field.kind === 'number' && field.unit && <small> · {field.unit}</small>}</label>
      <div className="parameter-actions">
        <button type="button" className="icon-button" aria-label={t.lockAria(field.label)} title={t.lockTitle(locked)}
          aria-pressed={locked} onClick={toggleLock}><Icon name={locked ? 'lock' : 'unlock'} /></button>
        <button type="button" className="icon-button" aria-label={t.resetFieldAria(field.label)} title={t.resetFieldTitle} disabled={value === field.initial} onClick={() => { change(field.initial); document.getElementById(id)?.focus(); }}><Icon name="restart" /></button>
      </div>
    </div>
    {field.hint && <p className="parameter-hint" id={hintId}>{field.hint}</p>}
    {field.kind === 'number' && <NumberControl id={id} hintId={hintId} field={field} value={Number(value)} change={change} />}
    {field.kind === 'choice' && <select id={id} aria-describedby={hintId} value={value} onChange={(e) => change(e.target.value)}>
      {Object.entries(field.options).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
    </select>}
    {field.kind === 'color' && <div className="color-control">
      <input id={id} type="color" aria-describedby={hintId} value={String(value)} onChange={(e) => change(e.target.value)} /><output htmlFor={id}>{value}</output>
    </div>}
  </div>;
}

export type InspectorSection = FieldSpec['mode'];
export type InspectorLevel = 'simple' | 'expert';
const sectionMeta = [
  { mode: 'reset', icon: 'sliders' },
  { mode: 'live', icon: 'sun' },
] as const;

export function Inspector({ preset, params, locked, error, section, selectSection, level, selectLevel, change, toggleLock, randomize, reset }: {
  preset: Preset; params: Parameters; locked: ReadonlySet<string>; error: string;
  section: InspectorSection; selectSection: (section: InspectorSection) => void;
  level: InspectorLevel; selectLevel: (level: InspectorLevel) => void;
  change: (key: string, value: number | string) => void; toggleLock: (key: string) => void;
  randomize: (scope: Variation) => void; reset: () => void;
}) {
  const [scope, setScope] = useState<Variation>('all');
  const sectionName = useId();
  const levelName = useId();
  const lang = useLang();
  const t = uiText[lang];
  const fields = Object.entries(preset.schema)
    .filter(([, field]) => level === 'expert' || !field.advanced)
    .map(([key, field]) => [key, translateField(preset.id, key, field, lang)] as const);
  const available = sectionMeta.map((item) => ({
    ...item,
    ...t.sections[item.mode],
    fields: fields.filter(([, field]) => field.mode === item.mode),
  })).filter((item) => item.fields.length > 0);
  const active = available.find((item) => item.mode === section) ?? available[0];
  return <aside className="inspector panel" aria-label={t.inspector}>
    <header className="inspector-heading"><div><p className="eyebrow"><Icon name="sliders" /> {t.sceneSettings}</p><h2>{t.inspector}</h2></div>
      <button className="icon-button subtle" type="button" onClick={reset} title={t.resetAll} aria-label={t.resetAll}><Icon name="restart" /></button></header>
    <div className="randomize connected" role="group" aria-label={t.variationsAria}><button className="button tonal" type="button" onClick={() => randomize(scope)}><Icon name="shuffle" /> {t.variation}</button>
      <select aria-label={t.variationScopeAria} value={scope} onChange={(e) => setScope(e.target.value as Variation)}>
      {Object.entries(t.scopes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></div>
    <div className="inspector-levels connected" role="radiogroup" aria-label={t.levelAria}>
      {(['simple', 'expert'] as const).map((id) => <label key={id} className="button tonal inspector-section">
        <input type="radio" name={levelName} checked={level === id} onChange={() => selectLevel(id)} />
        {level === id && <Icon name="check" />} {t.levels[id]}
      </label>)}
    </div>
    {available.length > 1 && <div className="inspector-sections connected" role="radiogroup" aria-label={t.sectionAria}>
      {available.map(({ mode, icon, label }) => <label key={mode} className="button tonal inspector-section">
        <input type="radio" name={sectionName} checked={active?.mode === mode} onChange={() => selectSection(mode)} />
        <Icon name={active?.mode === mode ? 'check' : icon} /> {label}
      </label>)}
    </div>}
    {active && <p className="inspector-note">{active.note}</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {available.map(({ mode, fields }) => <div key={mode} hidden={mode !== active?.mode}>
      {[...new Set(fields.map(([, field]) => field.group))].map((group, index) => <details key={group} open={level === 'simple' || index === 0 ? true : undefined}>
        <summary>{group}<Icon name="chevron" /></summary>
        <div className="parameter-list">{fields.map(([key, field]) => field.group === group && <InspectorField key={key} field={field}
          value={params[key]!} locked={locked.has(key)} change={(value) => change(key, value)} toggleLock={() => toggleLock(key)} />)}</div>
      </details>)}
    </div>)}
  </aside>;
}
