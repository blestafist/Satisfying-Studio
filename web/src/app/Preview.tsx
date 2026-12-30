import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createCompositor, paintVideoElement } from '../composition/composite';
import type { VideoInfo } from '../composition/video-source';
import { createClock, TICKS_PER_SECOND } from '../simulation/clock';
import type { Parameters, Run, SimEvent } from '../simulation/preset';
import { parseSeed, randomSeed } from '../simulation/seed';
import type { BackgroundImage } from '../media/background';
import { MP4_PROFILE as FRAME } from '../media/profile';
import { Icon } from '../ui/Icon';
import { translateMessage, uiText, useLang } from '../ui/i18n';

const RATE_OPTIONS = [0.25, 0.5, 1, 1.5, 2];

export function drawFrame(canvas: HTMLCanvasElement, run: Run, visual: Parameters, frameTick?: number, background?: BackgroundImage | null) {
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Не удалось открыть холст Canvas 2D.');
  run.draw(ctx, visual, frameTick, background);
}

function SeedField({ seed, change }: { seed: number; change: (seed: number) => boolean }) {
  const lang = useLang();
  const t = uiText[lang];
  const [draft, setDraft] = useState(String(seed));
  const [invalid, setInvalid] = useState(false);
  const [rejected, setRejected] = useState(false);
  function apply() {
    const parsed = parseSeed(draft);
    if (parsed === null) { setInvalid(true); return; }
    if (parsed === seed) { setDraft(String(parsed)); return; }
    // The seed field lives next to the scene, so the rejection must be shown here too (the inspector may be a closed sheet).
    const accepted = change(parsed);
    setDraft(String(accepted ? parsed : seed));
    setRejected(!accepted);
  }
  return <div className="seed">
    <label htmlFor="scene-seed">{t.seed}</label>
    <input id="scene-seed" type="text" value={draft} inputMode="numeric" maxLength={10} aria-invalid={invalid || rejected} aria-describedby={invalid || rejected ? 'seed-error' : undefined}
      onChange={(e) => { setDraft(e.target.value); setInvalid(false); setRejected(false); }} onBlur={apply} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    <button type="button" className="icon-button subtle" aria-label={t.randomSeed} title={t.randomSeed}
      onClick={() => { const next = randomSeed(); const accepted = change(next); setDraft(String(accepted ? next : seed)); setInvalid(false); setRejected(!accepted); }}><Icon name="shuffle" /></button>
    {invalid && <p id="seed-error" role="alert">{t.seedInvalid}</p>}
    {rejected && <p id="seed-error" role="alert">{t.seedRejected}</p>}
  </div>;
}

function readStats(run: Run) { return { tick: run.tick, finished: run.finished, remaining: run.status, resultLabel: run.resultLabel }; }

export function Preview({ run, visual, playing, seed, seedKey, title, statusLabel, setSeed, togglePlay, restart, stopped, onEvents, onStep, backgroundImage,
  video, videoShare = 50, videoSound = false, onVideoEnded, onVideoTime, videoResetKey = 0, videoEnded = false, onNextRandom }: {
  run: Run; visual: Parameters; playing: boolean; seed: number; seedKey: string; title: string; statusLabel: string;
  setSeed: (value: number) => boolean; togglePlay: () => void; restart: () => void; stopped: () => void;
  onEvents?: (events: readonly SimEvent[]) => void; onStep?: () => void; backgroundImage?: BackgroundImage | null;
  video?: VideoInfo | null; videoShare?: number; videoSound?: boolean;
  onVideoEnded?: () => void; onVideoTime?: (time: number) => void;
  videoResetKey?: number; videoEnded?: boolean; onNextRandom?: () => void;
}) {
  const lang = useLang();
  const t = uiText[lang];
  const canvas = useRef<HTMLCanvasElement>(null);
  const videoElement = useRef<HTMLVideoElement>(null);
  const compositor = useRef<ReturnType<typeof createCompositor> | null>(null);
  const latest = useRef(visual);
  const latestEvents = useRef(onEvents);
  const latestBg = useRef(backgroundImage);
  const latestVideo = useRef(video);
  const latestShare = useRef(videoShare);
  latestVideo.current = video;
  latestShare.current = videoShare;
  const [stats, setStats] = useState(() => readStats(run));
  const [failure, setFailure] = useState(false);
  const [speed, setSpeed] = useState(1);

  function paint(targetRun: Run, targetVisual: Parameters, targetBackground?: BackgroundImage | null) {
    const element = canvas.current;
    if (!element) return;
    const source = latestVideo.current;
    const videoEl = videoElement.current;
    if (!source || !videoEl) {
      drawFrame(element, targetRun, targetVisual, undefined, targetBackground);
      return;
    }
    const ctx = element.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Не удалось открыть холст Canvas 2D.');
    compositor.current ??= createCompositor();
    compositor.current.draw(ctx, {
      width: element.width, height: element.height, share: latestShare.current / 100,
      paintVideo: (target, rect) => paintVideoElement(target, rect, videoEl),
      drawBalls: (target) => targetRun.draw(target, targetVisual, undefined, targetBackground),
    });
    onVideoTime?.(videoEl.currentTime);
  }
  const paintRef = useRef(paint);
  paintRef.current = paint;

  useLayoutEffect(() => {
    latest.current = visual;
    latestEvents.current = onEvents;
    latestBg.current = backgroundImage;
    try { paintRef.current(run, visual, backgroundImage); setFailure(false); }
    catch { setFailure(true); }
  }, [run, visual, onEvents, backgroundImage, video, videoShare]);

  useLayoutEffect(() => { setStats(readStats(run)); }, [run, playing]);

  useEffect(() => {
    const el = videoElement.current;
    if (!el || !video) return;
    el.muted = !videoSound;
    el.playbackRate = speed;
    if (!playing) { el.pause(); return; }
    const started = el.play();
    if (started) void started.catch(() => {
      if (el.muted) return;
      // Autoplay with sound was blocked: keep the picture in sync muted until the next user gesture.
      el.muted = true;
      void el.play().catch(() => {});
    });
  }, [playing, speed, video, videoSound]);

  // Only an explicit full restart rewinds the video; scene-only restarts keep playing from the current position.
  useEffect(() => {
    const el = videoElement.current;
    if (el && video && el.readyState >= 1) el.currentTime = 0;
  }, [videoResetKey]);

  useEffect(() => {
    if (!playing || failure) return;
    const clock = createClock();
    let raf = 0, lastStats = -Infinity;
    function animate(now: number) {
      if (document.hidden) return;
      const tick = run.tick;
      clock.frame(now, speed, () => { if (!run.finished) run.step(); });
      const events = run.drainEvents?.();
      if (events?.length) latestEvents.current?.(events);
      if (run.tick !== tick || latestVideo.current) {
        try { paintRef.current(run, latest.current, latestBg.current); }
        catch { setFailure(true); return; }
      }
      if (run.finished || now - lastStats >= 100) { setStats(readStats(run)); lastStats = now; }
      // With a video the preview keeps playing after the preset finishes; it pauses at the video end instead.
      if (run.finished && !latestVideo.current) { stopped(); return; }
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
    onStep?.();
    run.step();
    const events = run.drainEvents?.();
    if (events?.length) latestEvents.current?.(events);
    try { paintRef.current(run, latest.current, latestBg.current); setFailure(false); }
    catch { setFailure(true); }
    setStats(readStats(run));
  }

  return <section className="workspace panel" aria-labelledby="preview-title">
    <header className="workspace-heading"><div><p className="eyebrow">{t.previewEyebrow}</p><h2 id="preview-title">{title}</h2></div><span className="badge" title="720 × 1280"><Icon name="crop" /> 9:16</span></header>
    <div className="stage"><canvas className="scene-frame" ref={canvas} width={FRAME.width} height={FRAME.height} aria-label={t.canvasAria} />
      {video && <video ref={videoElement} className="video-source" src={video.url} muted={!videoSound} playsInline preload="auto"
        onLoadedData={() => { if (!playing) { try { paintRef.current(run, latest.current, latestBg.current); } catch { setFailure(true); } } }}
        onSeeked={() => { if (!playing) { try { paintRef.current(run, latest.current, latestBg.current); } catch { setFailure(true); } } }}
        onEnded={() => { try { paintRef.current(run, latest.current, latestBg.current); } catch { setFailure(true); } onVideoEnded?.(); }} />}
      {failure && <p className="notice error" role="alert">{t.canvasError}</p>}
    </div>
    <footer className="workspace-footer">
      <div className="transport" role="group" aria-label={t.playbackAria}>
        <button className={`button filled play ${playing ? 'on' : ''}`} type="button" onClick={togglePlay} disabled={failure} title={t.playTitle}>
          <Icon name={playing ? 'pause' : 'play'} /> {playing ? t.pause : t.play}</button>
        <div className="connected" role="group" aria-label={t.stepGroupAria}>
          <button className="icon-button tonal" type="button" onClick={restart} title={t.restart} aria-label={t.restart}><Icon name="restart" /></button>
          <button className="icon-button tonal" type="button" onClick={step} disabled={playing || stats.finished || failure} title={t.stepTitle} aria-label={t.step}><Icon name="step" /></button>
        </div>
        <select className="speed" aria-label={t.playbackSpeedAria} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>{RATE_OPTIONS.map((value) => <option key={value} value={value}>{value}×</option>)}</select>
      </div>
      <div className="scene-data"><span className="telemetry"><Icon name="clock" /> {(stats.tick / TICKS_PER_SECOND).toFixed(2)} {t.secUnit} <span aria-hidden="true">·</span> {statusLabel}: {stats.remaining[0]} / {stats.remaining[1]}</span>
        <SeedField key={`${seedKey}-${seed}`} seed={seed} change={setSeed} /></div>
      {stats.finished && video && !videoEnded
        ? <div className="finish-message next-scene">
          <p role="status">{t.sceneFinishedVideoContinues}</p>
          <div className="next-scene-actions">
            <button type="button" className="button filled" onClick={() => onNextRandom?.()}><Icon name="shuffle" /> {t.nextRandom}</button>
            <button type="button" className="button tonal" onClick={() => stopped()}><Icon name="sliders" /> {t.nextManual}</button>
          </div>
          <p className="next-scene-hint">{t.nextSetupHint}</p>
        </div>
        : stats.finished && <p className="finish-message" role="status">{stats.resultLabel ? translateMessage(stats.resultLabel, lang) : t.roundFinished} {t.repeatHint}</p>}
    </footer>
  </section>;
}
