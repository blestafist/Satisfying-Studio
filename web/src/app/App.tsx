import { useCallback, useEffect, useState } from 'react';
import { defaults } from '../simulation/preset';
import type { Parameters } from '../simulation/preset';
import { presets } from '../simulation/registry';
import { DEFAULT_SEED, randomSeed } from '../simulation/seed';
import { vary } from '../simulation/variation';
import type { Variation } from '../simulation/variation';
import { Inspector } from './Inspector';
import { Preview } from './Preview';
import { ExportDialog } from './ExportDialog';
import '../ui/theme.css';
import './app.css';

const [preset] = presets;
const initial = defaults(preset.schema);

export function App() {
  const [params, setParams] = useState(initial);
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [run, setRun] = useState(() => preset.create(initial, DEFAULT_SEED));
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [locked, setLocked] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);

  function apply(next: Parameters, nextSeed = seed) {
    const problem = preset.validate(next);
    if (problem) { setError(problem); return; }
    if (nextSeed !== seed || Object.entries(preset.schema).some(([key, field]) => field.mode === 'reset' && next[key] !== params[key])) {
      setRun(preset.create(next, nextSeed));
    }
    setParams(next);
    setSeed(nextSeed);
    setError('');
  }

  function randomize(scope: Variation) {
    if (scope === 'trajectory') { apply(params, randomSeed()); return; }
    const next = vary(preset, params, locked, randomSeed(), scope);
    if (next) apply(next);
    else setError('Не нашлось совместимой вариации. Попробуйте снять часть блокировок.');
  }

  const stop = useCallback(() => setPlaying(false), []);
  const restart = useCallback(() => setRun(preset.create(params, seed)), [params, seed]);
  const togglePlay = useCallback(() => {
    if (run.finished) { restart(); setPlaying(true); }
    else setPlaying((value) => !value);
  }, [run, restart]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat || event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('button, input, select, textarea, summary, a, [contenteditable], dialog')) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      togglePlay();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [togglePlay]);

  return <>
    <header className="app-bar"><div className="brand" aria-label="Satisfying Studio">
      <div className="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M29 12a12 12 0 1 0 3 8"/><path d="M24 17a6 6 0 1 0 2 4"/><circle cx="20" cy="20" r="1" fill="currentColor" /></svg></div>
      <div><h1>Satisfying Studio</h1><span>Локальная студия анимации</span></div>
    </div><button type="button" className="button filled" onClick={() => setExportOpen(true)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4" /></svg> Экспорт</button></header>
    <main className="studio">
      <section className="preset-strip" aria-label="Текущий пресет">
        <div className="preset-art" aria-hidden="true"><i /><i /><i /><i /><b /></div>
        <div><p className="eyebrow">01 / Ring Escape</p><h2>{preset.name}</h2><p>{preset.description}</p></div>
        <span className="badge preset-badge">✓ Активный пресет</span>
      </section>
      <div className="editor">
        <Preview run={run} visual={params} playing={playing} seed={seed} statusLabel={preset.statusLabel}
          setSeed={(value) => { if (value !== seed) apply(params, value); }} togglePlay={togglePlay} restart={restart} stopped={stop} />
        <Inspector preset={preset} params={params} locked={locked} error={error} change={(key, value) => apply({ ...params, [key]: value })}
          toggleLock={(key) => setLocked((previous) => {
            const next = new Set(previous);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
          })} randomize={randomize} reset={() => apply(initial, DEFAULT_SEED)} />
      </div>
    </main>
    {exportOpen && <ExportDialog preset={preset} run={run} params={params} seed={seed} close={() => setExportOpen(false)} />}
  </>;
}
