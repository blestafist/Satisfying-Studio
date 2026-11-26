import { useId, useState } from 'react';
import type { Field as FieldSpec, Parameters, Preset } from '../simulation/preset';
import type { Variation } from '../simulation/variation';
import { Icon } from '../ui/Icon';

function NumberControl({ field, id, value, change }: {
  field: Extract<FieldSpec, { kind: 'number' }>; id: string; value: number; change: (value: number) => void;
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
    <input type="range" aria-labelledby={`${id}-label`} aria-valuetext={`${drag ?? value}${field.unit ? ` ${field.unit}` : ''}`}
      style={{ backgroundImage: `linear-gradient(to right, var(--md-sys-color-primary) ${fraction * 100}%, var(--md-sys-color-secondary-container) 0)` }}
      min={field.min} max={field.max} step={field.step} value={drag ?? value}
      onChange={(e) => field.mode === 'live' ? change(+e.target.value) : setDrag(+e.target.value)}
      onPointerUp={commitSlider} onPointerCancel={() => setDrag(null)} onKeyUp={commitSlider} onBlur={commitSlider} />
    <input className="numeric-value" id={id} type="text" inputMode="decimal" autoComplete="off" value={draft ?? String(drag ?? value)}
      onChange={(e) => setDraft(e.target.value)} onBlur={commitText} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  </div>;
}

function InspectorField({ field, value, locked, change, toggleLock }: {
  field: FieldSpec; value: number | string; locked: boolean; change: (value: number | string) => void; toggleLock: () => void;
}) {
  const id = useId();
  return <div className="parameter">
    <div className="parameter-heading">
      <label id={`${id}-label`} htmlFor={id}>{field.label}{field.kind === 'number' && field.unit && <small> · {field.unit}</small>}</label>
      <div className="parameter-actions">
        <button type="button" className="icon-button" aria-label={`Блокировка: ${field.label}`} title={locked ? 'Разблокировать в рандоме' : 'Защитить от рандома'}
          aria-pressed={locked} onClick={toggleLock}><Icon name={locked ? 'lock' : 'unlock'} /></button>
        <button type="button" className="icon-button" aria-label={`Сброс: ${field.label}`} title="Вернуть значение по умолчанию" disabled={value === field.initial} onClick={() => change(field.initial)}><Icon name="restart" /></button>
      </div>
    </div>
    {field.hint && <p className="parameter-hint">{field.hint}</p>}
    {field.kind === 'number' && <NumberControl id={id} field={field} value={Number(value)} change={change} />}
    {field.kind === 'choice' && <select id={id} value={value} onChange={(e) => change(e.target.value)}>
      {Object.entries(field.options).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
    </select>}
    {field.kind === 'color' && <div className="color-control">
      <input id={id} type="color" value={String(value)} onChange={(e) => change(e.target.value)} /><output htmlFor={id}>{value}</output>
    </div>}
  </div>;
}

const scopes: Record<Variation, string> = { all: 'Все параметры', physics: 'Физика', visual: 'Внешний вид', colors: 'Палитра', trajectory: 'Траектория' };

export function Inspector({ preset, params, locked, error, change, toggleLock, randomize, reset }: {
  preset: Preset; params: Parameters; locked: ReadonlySet<string>; error: string;
  change: (key: string, value: number | string) => void; toggleLock: (key: string) => void;
  randomize: (scope: Variation) => void; reset: () => void;
}) {
  const [scope, setScope] = useState<Variation>('all');
  const fields = Object.entries(preset.schema);
  const groups = [...new Set(fields.map(([, field]) => field.group))];
  return <aside className="inspector panel" aria-label="Инспектор">
    <header className="inspector-heading"><div><p className="eyebrow"><Icon name="sliders" /> Настройки сцены</p><h2>Инспектор</h2></div>
      <button className="icon-button subtle" type="button" onClick={reset} title="Сбросить параметры и seed" aria-label="Сбросить параметры и seed"><Icon name="restart" /></button></header>
    <div className="randomize connected" role="group" aria-label="Вариации"><button className="button tonal" type="button" onClick={() => randomize(scope)}><Icon name="shuffle" /> Вариация</button>
      <select aria-label="Что менять при рандомизации" value={scope} onChange={(e) => setScope(e.target.value as Variation)}>
      {Object.entries(scopes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></div>
    <p className="inspector-note">Физика перезапускает сцену. Цвет и свет меняются сразу.</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {groups.map((group, index) => <details key={group} open={index === 0 ? true : undefined}>
      <summary>{group}<Icon name="chevron" /></summary>
      <div className="parameter-list">{fields.filter(([, field]) => field.group === group).map(([key, field]) => <InspectorField key={key} field={field}
        value={params[key]!} locked={locked.has(key)} change={(value) => change(key, value)} toggleLock={() => toggleLock(key)} />)}</div>
    </details>)}
  </aside>;
}
