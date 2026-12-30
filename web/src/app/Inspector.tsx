import { useId, useState } from 'react';
import type { BackgroundImage } from '../media/background';
import type { SoundConfig, SoundPreset } from '../media/audio';
import { DEFAULT_SOUND } from '../media/audio';
import type { Field as FieldSpec, Parameters, Preset } from '../simulation/preset';
import type { Variation } from '../simulation/variation';
import { Icon } from '../ui/Icon';
import { translateField, uiText, useLang } from '../ui/i18n';
import { VideoPanel } from './VideoPanel';
import type { VideoPanelProps } from './VideoPanel';

function NumberControl({ field, id, description, max, value, change }: {
  field: Extract<FieldSpec, { kind: 'number' }>; id: string; description?: string; max: number; value: number; change: (value: number) => void;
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
  const fraction = max === field.min ? 1 : ((drag ?? value) - field.min) / (max - field.min);
  return <div className="numeric">
    <input type="range" aria-labelledby={`${id}-label`} aria-describedby={description} aria-valuetext={`${drag ?? value}${field.unit ? ` ${field.unit}` : ''}`}
      style={{ backgroundImage: `linear-gradient(to right, var(--md-sys-color-primary) ${fraction * 100}%, var(--md-sys-color-secondary-container) 0)` }}
      min={field.min} max={max} step={field.step} value={drag ?? value} disabled={max === field.min}
      onChange={(e) => field.mode === 'live' ? change(+e.target.value) : setDrag(+e.target.value)}
      onPointerUp={commitSlider} onPointerCancel={() => setDrag(null)} onKeyUp={commitSlider} onBlur={commitSlider} />
    <input className="numeric-value" id={id} type="text" aria-describedby={description} inputMode="decimal" autoComplete="off" value={draft ?? String(drag ?? value)}
      onChange={(e) => setDraft(e.target.value)} onBlur={commitText} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  </div>;
}

function PercentSlider({ label, hint, max = 100, value, onChange }: {
  label: string; hint?: string; max?: number; value: number; onChange: (value: number) => void;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const pct = Math.round(value * 100);
  const track = Math.min(100, Math.max(0, (pct / max) * 100));
  return <>
    <div className="parameter-heading"><label id={`${id}-label`} htmlFor={id}>{label}<small> · %</small></label></div>
    {hint && <p className="parameter-hint" id={hintId}>{hint}</p>}
    <div className="numeric">
      <input id={id} type="range" aria-labelledby={`${id}-label`} aria-describedby={hintId} aria-valuetext={`${pct}%`}
        style={{ backgroundImage: `linear-gradient(to right, var(--md-sys-color-primary) ${track}%, var(--md-sys-color-secondary-container) 0)` }}
        min={0} max={max} step={5} value={pct}
        onChange={(e) => onChange(+e.target.value / 100)} />
      <output className="numeric-value" htmlFor={id}>{pct}%</output>
    </div>
  </>;
}

function InspectorField({ field, value, locked, change, toggleLock, limit, error, backgroundImage, backgroundError, onBackgroundFile, onBackgroundDim, onBackgroundClear }: {
  field: FieldSpec; value: number | string; locked: boolean; change: (value: number | string) => void; toggleLock: () => void;
  limit?: number; error?: string;
  backgroundImage?: BackgroundImage | null; backgroundError?: string;
  onBackgroundFile?: (file: File) => void; onBackgroundDim?: (dim: number) => void; onBackgroundClear?: () => void;
}) {
  const id = useId();
  const hintId = field.hint ? `${id}-hint` : undefined;
  const rangeId = limit !== undefined ? `${id}-range` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const description = [hintId, rangeId, errorId].filter(Boolean).join(' ') || undefined;
  const t = uiText[useLang()];
  const hasBgTools = Boolean(onBackgroundFile && onBackgroundClear && onBackgroundDim);
  const hasBgImage = hasBgTools && Boolean(backgroundImage);
  const segments = field.kind === 'choice' && field.segments;
  return <div className="parameter">
    <div className="parameter-heading">
      {segments ? <span className="parameter-label" id={`${id}-label`}>{field.label}</span>
        : <label id={`${id}-label`} htmlFor={id}>{field.label}{field.kind === 'number' && field.unit && <small> · {field.unit}</small>}</label>}
      <div className="parameter-actions">
        <button type="button" className="icon-button" aria-label={t.lockAria(field.label)} title={t.lockTitle(locked)}
          aria-pressed={locked} onClick={toggleLock}><Icon name={locked ? 'lock' : 'unlock'} /></button>
        <button type="button" className="icon-button" aria-label={t.resetFieldAria(field.label)} title={t.resetFieldTitle}
          disabled={value === field.initial && !hasBgImage}
          onClick={() => { change(field.initial); if (hasBgImage) onBackgroundClear?.(); document.getElementById(id)?.focus(); }}><Icon name="restart" /></button>
      </div>
    </div>
    {field.hint && <p className="parameter-hint" id={hintId}>{field.hint}</p>}
    {field.kind === 'number' && limit !== undefined && <p className="parameter-limit" id={rangeId}>{t.currentMaximum(limit)}</p>}
    {field.kind === 'number' && <NumberControl id={id} description={description} max={limit ?? field.max} field={field} value={Number(value)} change={change} />}
    {field.kind === 'choice' && (segments
      ? <div id={id} className="connected" tabIndex={-1} role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={description}>
        {Object.entries(field.options).map(([key, label]) => <label key={key} className="button tonal inspector-section">
          <input type="radio" name={id} checked={value === key} onChange={() => change(key)} />
          {value === key && <Icon name="check" />} {label}
        </label>)}
      </div>
      : <select id={id} aria-describedby={description} value={value} onChange={(e) => change(e.target.value)}>
        {Object.entries(field.options).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>)}
    {field.kind === 'color' && (hasBgImage && backgroundImage ? <>
      <div className="sound-row">
        <span className="sound-file" title={backgroundImage.name}>{backgroundImage.name}</span>
        <label className="button tonal sound-upload">
          <span>{t.bgReplaceBtn}</span>
          <input id={id} type="file" accept="image/*" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onBackgroundFile?.(file);
            e.target.value = '';
          }} />
        </label>
        <button type="button" className="icon-button subtle" aria-label={t.bgClearAria} title={t.bgClearAria} onClick={onBackgroundClear}>
          <Icon name="close" />
        </button>
      </div>
      <div className="bg-dim">
        <PercentSlider label={t.bgDimLabel} hint={t.bgDimHint} max={90} value={backgroundImage.dim} onChange={(dim) => onBackgroundDim?.(dim)} />
      </div>
    </> : <div className="color-control">
      <input id={id} type="color" aria-describedby={hintId} value={String(value)} onChange={(e) => change(e.target.value)} /><output htmlFor={id}>{value}</output>
      {hasBgTools && <label className="button tonal sound-upload">
        <span>{t.bgImageBtn}</span>
        <input type="file" accept="image/*" onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onBackgroundFile?.(file);
          e.target.value = '';
        }} />
      </label>}
    </div>)}
    {error && <p className="notice error" id={errorId} role="alert">{t.changeNotApplied} {error}</p>}
    {hasBgTools && backgroundError && <p className="notice error" role="alert">{backgroundError}</p>}
  </div>;
}

const SOUND_PRESETS: readonly SoundPreset[] = ['none', 'pop', 'chime', 'pluck', 'arcade', 'custom'];

function SoundPanel({ sound, error, onChange, onFile, onTest }: {
  sound: SoundConfig; error?: string;
  onChange: (next: SoundConfig) => void;
  onFile: (file: File) => void;
  onTest: () => void;
}) {
  const presetId = useId();
  const fileId = useId();
  const t = uiText[useLang()];
  const canTest = sound.preset !== 'none' && (sound.preset !== 'custom' || Boolean(sound.customBuffer));
  return <div className="parameter-list">
    <div className="parameter">
      <div className="parameter-heading"><label htmlFor={presetId}>{t.soundPresetLabel}</label></div>
      <p className="parameter-hint" id={`${presetId}-hint`}>{t.soundPresetHint}</p>
      <div className="sound-row">
        <select id={presetId} aria-describedby={`${presetId}-hint`} value={sound.preset} onChange={(e) => onChange({ ...sound, preset: e.target.value as SoundPreset })}>
          {SOUND_PRESETS.map((key) => <option key={key} value={key}>{t.soundPresets[key]}</option>)}
        </select>
        {sound.preset !== 'none' && <button type="button" className="button tonal" disabled={!canTest} onClick={onTest}>
          <Icon name="volume" /> {t.soundTest}
        </button>}
      </div>
    </div>
    <div className="parameter">
      <div className="parameter-heading"><label htmlFor={fileId}>{sound.customName ? t.soundReplace : t.soundUpload}</label></div>
      <p className="parameter-hint" id={`${fileId}-hint`}>{t.soundUploadHint}</p>
      <div className="sound-row">
        <label className="button tonal sound-upload">
          <span>{sound.customName ? t.soundReplace : t.soundUpload}</span>
          <input id={fileId} aria-describedby={`${fileId}-hint`} type="file" accept="audio/*" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = '';
          }} />
        </label>
        <span className="sound-file" title={sound.customName || t.soundNoFile}>{sound.customName || t.soundNoFile}</span>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
    </div>
    {sound.preset !== 'none' && <div className="parameter">
      <PercentSlider label={t.soundVolume} hint={t.soundVolumeHint} value={sound.volume} onChange={(volume) => onChange({ ...sound, volume })} />
    </div>}
  </div>;
}

export type InspectorSection = FieldSpec['mode'] | 'sound' | 'video';
export type InspectorLevel = 'simple' | 'expert';
const sectionMeta = [
  { mode: 'reset', icon: 'sliders' },
  { mode: 'live', icon: 'sun' },
] as const;

export function Inspector({ preset, params, locked, error, errorField, section, selectSection, level, selectLevel, change, toggleLock, randomize, reset, sound = DEFAULT_SOUND, soundError, onSoundChange, onSoundFile, onTestSound, backgroundImage, backgroundError, onBackgroundFile, onBackgroundDim, onBackgroundClear, video }: {
  preset: Preset; params: Parameters; locked: ReadonlySet<string>; error: string; errorField?: string;
  section: InspectorSection; selectSection: (section: InspectorSection) => void;
  level: InspectorLevel; selectLevel: (level: InspectorLevel) => void;
  change: (key: string, value: number | string) => void; toggleLock: (key: string) => void;
  randomize: (scope: Variation) => void; reset: () => void;
  sound?: SoundConfig; soundError?: string;
  onSoundChange?: (next: SoundConfig) => void; onSoundFile?: (file: File) => void; onTestSound?: () => void;
  backgroundImage?: BackgroundImage | null; backgroundError?: string;
  onBackgroundFile?: (file: File) => void; onBackgroundDim?: (dim: number) => void; onBackgroundClear?: () => void;
  video?: VideoPanelProps;
}) {
  const [scope, setScope] = useState<Variation>('all');
  const sectionName = useId();
  const levelName = useId();
  const lang = useLang();
  const t = uiText[lang];
  const fields = Object.entries(preset.schema)
    .filter(([, field]) => (level === 'expert' || !field.advanced) && (!field.visible || field.visible(params)))
    .map(([key, field]) => [key, translateField(preset.id, key, field, lang)] as const);
  const available = sectionMeta.map((item) => ({
    ...item,
    ...t.sections[item.mode],
    fields: fields.filter(([, field]) => field.mode === item.mode),
  })).filter((item) => item.fields.length > 0);
  const tabs: Array<{ mode: InspectorSection; icon: 'sliders' | 'sun' | 'volume' | 'play'; label: string; note: string }> = [
    ...available,
    ...(preset.passSound ? [{ mode: 'sound' as const, icon: 'volume' as const, ...t.sections.sound }] : []),
    ...(video ? [{ mode: 'video' as const, icon: 'play' as const, ...t.sections.video }] : []),
  ];
  const active = tabs.find((item) => item.mode === section) ?? tabs[0];
  const inlineError = fields.some(([key, field]) => key === errorField && field.mode === active?.mode);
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
    {tabs.length > 1 && <div className="inspector-sections connected" role="radiogroup" aria-label={t.sectionAria}>
      {tabs.map(({ mode, icon, label }) => <label key={mode} className="button tonal inspector-section">
        <input type="radio" name={sectionName} checked={active?.mode === mode} onChange={() => selectSection(mode)} />
        <Icon name={active?.mode === mode ? 'check' : icon} /> {label}
      </label>)}
    </div>}
    {active && <p className="inspector-note">{active.note}</p>}
    {error && !inlineError && <p className="notice error" role="alert">{error}</p>}
    {available.map(({ mode, fields }) => <div key={mode} hidden={mode !== active?.mode}>
      {[...new Set(fields.map(([, field]) => field.group))].map((group, index) => <details key={group} open={level === 'simple' || index === 0 ? true : undefined}>
        <summary>{group}<Icon name="chevron" /></summary>
        <div className="parameter-list">{fields.map(([key, field]) => field.group === group && <InspectorField key={key} field={field}
          value={params[key]!} locked={locked.has(key)} change={(value) => change(key, value)} toggleLock={() => toggleLock(key)}
          error={key === errorField ? error : undefined}
          limit={field.kind === 'number' && field.maxFor ? Math.min(field.max, field.maxFor(params)) : undefined}
          {...(key === 'background' ? { backgroundImage, backgroundError, onBackgroundFile, onBackgroundDim, onBackgroundClear } : {})} />)}</div>
      </details>)}
    </div>)}
    {preset.passSound && onSoundChange && onSoundFile && onTestSound && <div hidden={active?.mode !== 'sound'}>
      <SoundPanel sound={sound} error={soundError} onChange={onSoundChange} onFile={onSoundFile} onTest={onTestSound} />
    </div>}
    {video && <div hidden={active?.mode !== 'video'}><VideoPanel {...video} /></div>}
  </aside>;
}
