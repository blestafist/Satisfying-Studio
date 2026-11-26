import { useId, useState } from 'react';
import type { Field as FieldSpec, Parameters, Preset } from '../simulation/preset';
import type { Variation } from '../simulation/variation';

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
  return <div className="numeric">
    <input type="range" aria-labelledby={`${id}-label`} aria-valuetext={`${drag ?? value}${field.unit ? ` ${field.unit}` : ''}`}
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
          aria-pressed={locked} onClick={toggleLock}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" /><path d={locked ? 'M8 10V7a4 4 0 0 1 8 0v3' : 'M8 10V7a4 4 0 0 1 7.5-2'} /></svg></button>
        <button type="button" className="icon-button" aria-label={`Сброс: ${field.label}`} title="Вернуть значение по умолчанию" disabled={value === field.initial} onClick={() => change(field.initial)}>↶</button>
      </div>
    </div>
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
    <header className="inspector-heading"><div><p className="eyebrow">Настройки сцены</p><h2>Инспектор</h2></div>
      <button className="button subtle" type="button" onClick={reset}>Сбросить</button></header>
    <div className="randomize"><select aria-label="Что менять при рандомизации" value={scope} onChange={(e) => setScope(e.target.value as Variation)}>
      {Object.entries(scopes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select><button className="button tonal" type="button" onClick={() => randomize(scope)}>↝ Вариация</button></div>
    <p className="inspector-note">Физика перезапускает сцену. Цвет и свет меняются сразу.</p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {groups.map((group, index) => <details key={group} open={index === 0 ? true : undefined}>
      <summary>{group}</summary>
      <div className="parameter-list">{fields.filter(([, field]) => field.group === group).map(([key, field]) => <InspectorField key={key} field={field}
        value={params[key]!} locked={locked.has(key)} change={(value) => change(key, value)} toggleLock={() => toggleLock(key)} />)}</div>
    </details>)}
  </aside>;
}
