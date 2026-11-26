import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createClock, TICKS_PER_SECOND } from '../simulation/clock';
import type { Parameters, Run } from '../simulation/preset';
import { parseSeed } from '../simulation/seed';
import { MP4_PROFILE as FRAME } from '../media/profile';

const RATE_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

export function drawFrame(canvas: HTMLCanvasElement, run: Run, visual: Parameters, frameTick?: number) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Не удалось открыть холст Canvas 2D.');
  run.draw(ctx, visual, frameTick);
}

function SeedField({ seed, change }: { seed: number; change: (seed: number) => void }) {
  const [draft, setDraft] = useState(String(seed));
  const [invalid, setInvalid] = useState(false);
  function apply() {
    const parsed = parseSeed(draft);
    if (parsed === null) { setInvalid(true); return; }
    setDraft(String(parsed));
    change(parsed);
  }
  return <div className="seed">
    <label htmlFor="scene-seed">Seed</label>
    <input id="scene-seed" type="text" value={draft} inputMode="numeric" maxLength={10} aria-invalid={invalid} aria-describedby={invalid ? 'seed-error' : undefined}
      onChange={(e) => { setDraft(e.target.value); setInvalid(false); }} onBlur={apply} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    {invalid && <p id="seed-error" role="alert">Введите целое число от 0 до 4294967295.</p>}
  </div>;
}

function readStats(run: Run) { return { tick: run.tick, finished: run.finished, remaining: run.status }; }

export function Preview({ run, visual, playing, seed, statusLabel, setSeed, togglePlay, restart, stopped }: {
  run: Run; visual: Parameters; playing: boolean; seed: number; statusLabel: string;
  setSeed: (value: number) => void; togglePlay: () => void; restart: () => void; stopped: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(visual);
  const [stats, setStats] = useState(() => readStats(run));
  const [failure, setFailure] = useState('');
  const [speed, setSpeed] = useState(1);

  useLayoutEffect(() => {
    latest.current = visual;
    try { drawFrame(canvas.current!, run, visual); setFailure(''); }
    catch { setFailure('Canvas 2D недоступен. Проверьте настройки браузера.'); }
  }, [run, visual]);

  useLayoutEffect(() => { setStats(readStats(run)); }, [run, playing]);

  useEffect(() => {
    if (!playing || failure) return;
    const clock = createClock();
    let raf = 0, lastStats = -Infinity;
    function animate(now: number) {
      if (document.hidden) return;
      const tick = run.tick;
      clock.frame(now, speed, () => run.step());
      if (run.tick !== tick) drawFrame(canvas.current!, run, latest.current);
      if (run.finished || now - lastStats >= 100) { setStats(readStats(run)); lastStats = now; }
      if (run.finished) { stopped(); return; }
      raf = requestAnimationFrame(animate);
    }
    function visibilityChanged() {
      cancelAnimationFrame(raf);
      clock.reset();
      if (!document.hidden) raf = requestAnimationFrame(animate);
    }
    document.addEventListener('visibilitychange', visibilityChanged);
    visibilityChanged();
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', visibilityChanged); };
  }, [run, speed, playing, failure, stopped]);

  function step() {
    run.step();
    drawFrame(canvas.current!, run, latest.current);
    setStats(readStats(run));
  }

  return <section className="workspace panel" aria-labelledby="preview-title">
    <header className="workspace-heading"><div><p className="eyebrow">Сцена</p><h2 id="preview-title">Предпросмотр</h2></div><span className="badge">9:16 <span aria-hidden="true">·</span> 720 × 1280</span></header>
    <div className="stage"><canvas ref={canvas} width={FRAME.width} height={FRAME.height} aria-label="Кадр процедурной анимации" />
      {failure && <p className="notice error" role="alert">{failure}</p>}
    </div>
    <footer className="workspace-footer">
      <div className="transport" role="group" aria-label="Воспроизведение">
        <button className={`button filled play ${playing ? 'on' : ''}`} type="button" onClick={togglePlay} disabled={!!failure} title="Пробел — пауза или воспроизведение">
          <span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span> {playing ? 'Пауза' : 'Играть'}</button>
        <button className="button subtle transport-icon" type="button" onClick={restart} title="Сначала" aria-label="Сначала">↺</button>
        <button className="button subtle transport-icon" type="button" onClick={step} disabled={playing || stats.finished || !!failure} title="Один шаг симуляции" aria-label="Один шаг">▸▏</button>
        <select aria-label="Скорость воспроизведения" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{RATE_OPTIONS.map((value) => <option key={value} value={value}>{value}×</option>)}</select>
      </div>
      <div className="scene-data"><span className="telemetry">{(stats.tick / TICKS_PER_SECOND).toFixed(2)} с <span aria-hidden="true">·</span> {statusLabel}: {stats.remaining[0]} / {stats.remaining[1]}</span>
        <SeedField key={seed} seed={seed} change={setSeed} /></div>
      {stats.finished && <p className="finish-message" role="status">Раунд завершён. Нажмите «Играть», чтобы повторить.</p>}
    </footer>
  </section>;
}
