import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_BG_DIM, MAX_IMAGE_BYTES, loadBackgroundImage } from '../media/background';
import type { BackgroundImage } from '../media/background';
import { createSoundEngine, DEFAULT_SOUND, MAX_AUDIO_BYTES } from '../media/audio';
import type { SoundConfig } from '../media/audio';
import { downloadYouTube, loadLocalVideo, VideoSourceError } from '../composition/video-source';
import type { VideoInfo } from '../composition/video-source';
import type { VideoJob, VideoPanelProps } from './VideoPanel';
import { defaults } from '../simulation/preset';
import type { Parameters, SimEvent } from '../simulation/preset';
import { presets } from '../simulation/registry';
import { DEFAULT_SEED, randomSeed } from '../simulation/seed';
import { vary } from '../simulation/variation';
import type { Variation } from '../simulation/variation';
import { Inspector } from './Inspector';
import type { InspectorLevel, InspectorSection } from './Inspector';
import { Preview } from './Preview';
import { ExportDialog } from './ExportDialog';
import { PresetPicker } from './PresetPicker';
import { Icon } from '../ui/Icon';
import { LangContext, translateMessage, translatePreset, uiText } from '../ui/i18n';
import type { Lang } from '../ui/i18n';
import { Sheet } from '../ui/Sheet';
import '../ui/theme.css';
import './app.css';

type Draft = { params: Parameters; seed: number; locked: ReadonlySet<string> };
const [firstPreset] = presets;
const compactLayout = '(max-width: 55rem)';

export function App() {
  const [preset, setPreset] = useState(firstPreset);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(presets.map((item) => [item.id, {
    params: defaults(item.schema), seed: DEFAULT_SEED, locked: new Set<string>(),
  }])));
  const { params, seed, locked } = drafts[preset.id] ?? {
    params: defaults(preset.schema), seed: DEFAULT_SEED, locked: new Set<string>(),
  };
  const [run, setRun] = useState(() => preset.create(params, seed));
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [compact, setCompact] = useState(() => matchMedia(compactLayout).matches);
  const [sheet, setSheet] = useState<'presets' | 'inspector' | null>(null);
  const [section, setSection] = useState<InspectorSection>('reset');
  const [level, setLevel] = useState<InspectorLevel>('simple');
  const [theme, setTheme] = useState<'dark' | 'light' | 'system'>('dark');
  const [lang, setLang] = useState<Lang>('ru');
  const [sound, setSound] = useState<SoundConfig>(DEFAULT_SOUND);
  const [soundError, setSoundError] = useState<'' | 'soundTooLarge' | 'soundDecodeError'>('');
  const [bgImage, setBgImage] = useState<BackgroundImage | null>(null);
  const [bgError, setBgError] = useState<'' | 'bgTooLarge' | 'bgDecodeError'>('');
  const [video, setVideo] = useState<VideoInfo | null>(null);
  const [videoJob, setVideoJob] = useState<VideoJob>({ state: 'idle' });
  const [videoShare, setVideoShare] = useState(50);
  const [videoParts, setVideoParts] = useState(1);
  const [videoContinueSim, setVideoContinueSim] = useState(false);
  const [videoPreviewSound, setVideoPreviewSound] = useState(true);
  const [videoEnded, setVideoEnded] = useState(false);
  const [videoResetKey, setVideoResetKey] = useState(0);
  const soundEngine = useMemo(() => createSoundEngine(), []);
  const latestSound = useRef(sound);
  latestSound.current = sound;
  const latestBg = useRef(bgImage);
  latestBg.current = bgImage;
  const videoAbort = useRef<AbortController | null>(null);
  const videoTime = useRef(0);
  const t = uiText[lang];

  useEffect(() => () => {
    videoAbort.current?.abort();
    soundEngine.dispose();
    latestBg.current?.close?.();
  }, [soundEngine]);

  useEffect(() => {
    const media = matchMedia(compactLayout);
    function resize() { setCompact(media.matches); setSheet(null); }
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  function apply(next: Parameters, nextSeed = seed, field?: string) {
    const problem = preset.validate(next);
    if (problem) { setError({ message: problem, field }); return; }
    if (nextSeed !== seed || Object.entries(preset.schema).some(([key, field]) => field.mode === 'reset' && next[key] !== params[key])) {
      setRun(preset.create(next, nextSeed));
    }
    setDrafts((previous) => ({ ...previous, [preset.id]: { ...previous[preset.id]!, params: next, seed: nextSeed } }));
    setError(null);
  }

  function choose(id: string) {
    const next = presets.find((item) => item.id === id);
    if (!next || next === preset) return;
    const draft = drafts[id] ?? {
      params: defaults(next.schema), seed: DEFAULT_SEED, locked: new Set<string>(),
    };
    if (!drafts[id]) setDrafts((previous) => ({ ...previous, [id]: draft }));
    setRun(next.create(draft.params, draft.seed));
    setPreset(next);
    setError(null);
  }

  function toggleLock(key: string) {
    setDrafts((previous) => {
      const draft = previous[preset.id]!;
      const next = new Set(draft.locked);
      if (next.has(key)) next.delete(key); else next.add(key);
      return { ...previous, [preset.id]: { ...draft, locked: next } };
    });
  }

  function applySeed(nextSeed: number): boolean {
    const baseParams = Object.fromEntries(Object.entries(preset.schema).map(([key, field]) => [
      key, locked.has(key) ? params[key]! : field.initial,
    ]));
    const generated = vary(preset, baseParams, locked, nextSeed, 'all');
    if (generated) { apply(generated, nextSeed); return true; }
    setError({ message: 'seedRejected' });
    return false;
  }

  function randomize(scope: Variation) {
    if (scope === 'trajectory') { apply(params, randomSeed()); return; }
    const nextSeed = randomSeed();
    const next = vary(preset, params, locked, nextSeed, scope);
    if (next) apply(next, scope === 'all' ? nextSeed : seed);
    else setError({ message: 'variationRejected' });
  }

  const stop = useCallback(() => setPlaying(false), []);
  const handleVideoEnded = useCallback(() => { setVideoEnded(true); setPlaying(false); }, []);
  const handleVideoTime = useCallback((time: number) => { videoTime.current = time; }, []);
  const restart = useCallback(() => {
    setVideoEnded(false);
    setVideoResetKey((value) => value + 1);
    setRun(preset.create(params, seed));
  }, [preset, params, seed]);
  const unlockIfSoundEnabled = useCallback(() => {
    if (preset.passSound && latestSound.current.preset !== 'none') soundEngine.unlock();
  }, [preset.passSound, soundEngine]);
  const togglePlay = useCallback(() => {
    if (video) {
      if (videoEnded) { unlockIfSoundEnabled(); restart(); setPlaying(true); return; }
      if (run.finished) {
        // Scene finished while the video continues: pause keeps the video, Play starts a fresh scene at the same video time.
        if (playing) { setPlaying(false); return; }
        unlockIfSoundEnabled();
        setVideoEnded(false);
        setRun(preset.create(params, seed));
        setPlaying(true);
        return;
      }
      if (!playing) unlockIfSoundEnabled();
      setPlaying((value) => !value);
      return;
    }
    if (run.finished) { unlockIfSoundEnabled(); restart(); setPlaying(true); }
    else {
      if (!playing) unlockIfSoundEnabled();
      setPlaying((value) => !value);
    }
  }, [run, video, videoEnded, playing, restart, unlockIfSoundEnabled, preset, params, seed]);

  const handleEvents = useCallback((events: readonly SimEvent[]) => {
    if (!preset.passSound) return;
    for (const event of events) {
      if (event.kind === 'ring-pass') soundEngine.play(latestSound.current, event.cleared - 1);
    }
  }, [preset.passSound, soundEngine]);

  const handleSoundChange = useCallback((next: SoundConfig) => {
    setSoundError('');
    if (next.preset !== 'none') soundEngine.unlock();
    setSound(next);
  }, [soundEngine]);

  const handleSoundFile = useCallback(async (file: File) => {
    if (file.size > MAX_AUDIO_BYTES) { setSoundError('soundTooLarge'); return; }
    soundEngine.unlock();
    try {
      const raw = await file.arrayBuffer();
      const decoded = await soundEngine.decodeCustom(raw);
      if (!decoded) { setSoundError('soundDecodeError'); return; }
      setSoundError('');
      setSound((prev) => ({ ...prev, preset: 'custom', customBuffer: raw, customName: file.name }));
    } catch {
      setSoundError('soundDecodeError');
    }
  }, [soundEngine]);

  const handleTestSound = useCallback(() => {
    soundEngine.unlock();
    soundEngine.play(latestSound.current, 0);
  }, [soundEngine]);

  function replaceVideo(next: VideoInfo | null) {
    if (video?.blob) URL.revokeObjectURL(video.url);
    setVideo(next);
    setVideoEnded(false);
    setRun(preset.create(params, seed));
  }
  function startRandomScene() {
    const nextSeed = randomSeed();
    const next = vary(preset, params, locked, nextSeed, 'all');
    if (!next) { setError({ message: 'variationRejected' }); return; }
    setDrafts((previous) => ({ ...previous, [preset.id]: { ...previous[preset.id]!, params: next, seed: nextSeed } }));
    setRun(preset.create(next, nextSeed));
    setError(null);
    setVideoEnded(false);
    setPlaying(true);
  }
  async function handleVideoUrl(url: string) {
    videoAbort.current?.abort();
    const controller = new AbortController();
    videoAbort.current = controller;
    setVideoJob({ state: 'downloading', progress: 0 });
    try {
      const info = await downloadYouTube(url, { signal: controller.signal, onProgress: (fraction) => {
        if (!controller.signal.aborted) setVideoJob({ state: 'downloading', progress: Math.round(fraction * 100) });
      } });
      if (controller.signal.aborted) return;
      videoAbort.current = null;
      replaceVideo(info);
      setVideoJob({ state: 'idle' });
    } catch (cause) {
      if (controller.signal.aborted) return;
      videoAbort.current = null;
      setVideoJob({ state: 'error', code: cause instanceof VideoSourceError ? cause.code : 'youtubeFailed' });
    }
  }
  async function handleVideoFile(file: File) {
    videoAbort.current?.abort();
    videoAbort.current = null;
    setVideoJob({ state: 'idle' });
    try { replaceVideo(await loadLocalVideo(file)); }
    catch (cause) { setVideoJob({ state: 'error', code: cause instanceof VideoSourceError ? cause.code : 'videoDecodeError' }); }
  }
  function cancelVideoJob() {
    videoAbort.current?.abort();
    videoAbort.current = null;
    setVideoJob({ state: 'idle' });
  }
  function clearVideo() {
    videoAbort.current?.abort();
    videoAbort.current = null;
    setVideoJob({ state: 'idle' });
    replaceVideo(null);
  }

  const handleBgFile = useCallback(async (file: File) => {
    if (file.size > MAX_IMAGE_BYTES) { setBgError('bgTooLarge'); return; }
    try {
      const next = await loadBackgroundImage(file, latestBg.current?.dim ?? DEFAULT_BG_DIM);
      latestBg.current?.close?.();
      latestBg.current = next;
      setBgError('');
      setBgImage(next);
    } catch {
      setBgError('bgDecodeError');
    }
  }, []);

  const handleBgDim = useCallback((dim: number) => {
    setBgImage((prev) => (prev ? { ...prev, dim } : null));
  }, []);

  const handleBgClear = useCallback(() => {
    latestBg.current?.close?.();
    latestBg.current = null;
    setBgError('');
    setBgImage(null);
  }, []);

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

  const translatedError = error?.message === 'seedRejected' ? t.seedRejected
    : error?.message === 'variationRejected' ? t.variationRejected
    : error ? translateMessage(error.message, lang, preset.id, preset.schema) : '';
  const translatedSoundError = soundError ? t[soundError] : '';
  const translatedBgError = bgError ? t[bgError] : '';
  const activePresetText = translatePreset(preset.id, preset, lang);
  const videoPanel: VideoPanelProps = {
    video, job: videoJob, share: videoShare, parts: videoParts, continueSim: videoContinueSim, previewSound: videoPreviewSound,
    onDownload: (url) => { void handleVideoUrl(url); },
    onCancelDownload: cancelVideoJob,
    onFile: (file) => { void handleVideoFile(file); },
    onClear: clearVideo,
    onShare: setVideoShare, onParts: setVideoParts, onContinueSim: setVideoContinueSim, onPreviewSound: setVideoPreviewSound,
  };
  const picker = <PresetPicker selected={preset.id} choose={choose} />;
  const inspector = <Inspector key={preset.id} preset={preset} params={params} locked={locked} error={translatedError} errorField={error?.field}
    section={section} selectSection={setSection} level={level} selectLevel={setLevel}
    change={(key, value) => apply({ ...params, [key]: value }, seed, key)} toggleLock={toggleLock} randomize={randomize}
    reset={() => { handleBgClear(); apply(defaults(preset.schema), DEFAULT_SEED); }}
    sound={sound} soundError={translatedSoundError} onSoundChange={handleSoundChange} onSoundFile={handleSoundFile} onTestSound={handleTestSound}
    backgroundImage={bgImage} backgroundError={translatedBgError} onBackgroundFile={handleBgFile} onBackgroundDim={handleBgDim} onBackgroundClear={handleBgClear}
    video={videoPanel} />;

  return <LangContext.Provider value={lang}>
    <header className="app-bar">
      <div className="app-bar-inner">
        <div className="brand"><div className="brand-mark"><Icon name="brand" /></div><h1>Satisfying Studio</h1></div>
        <div className="app-actions">
          <button type="button" className="button subtle lang-button" aria-label={t.langAria} title={t.langTitle}
            onClick={() => setLang((current) => (current === 'ru' ? 'en' : 'ru'))}>
            <Icon name="globe" /><span>{t.langCode}</span>
          </button>
          <div className="theme-control icon-button subtle">
            <Icon name={theme === 'system' ? 'screen' : theme === 'dark' ? 'moon' : 'sun'} />
            <select aria-label={t.themeAria} title={t.themeTitle(t.themes[theme])} value={theme} onChange={(event) => setTheme(event.target.value as 'dark' | 'light' | 'system')}>
              {Object.entries(t.themes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </div>
          <button type="button" className="button filled export-button" aria-label={t.export} title={t.export} onClick={() => setExportOpen(true)}><Icon name="download" /><span>{t.export}</span></button>
        </div>
      </div>
    </header>
    <main className="studio">
      {compact ? <div className="compact-actions">
        <button type="button" className="button tonal" aria-haspopup="dialog" aria-controls="presets-sheet" onClick={() => setSheet('presets')}><Icon name="layers" /> {t.presets}</button>
        <button type="button" className="button tonal" aria-haspopup="dialog" aria-controls="inspector-sheet" onClick={() => setSheet('inspector')}><Icon name="sliders" /> {t.settings}</button>
      </div> : picker}
      <div className="editor">
        <Preview run={run} visual={params} playing={playing} seed={seed} statusLabel={activePresetText.statusLabel} seedKey={preset.id} title={activePresetText.name}
          setSeed={(value) => value === seed || applySeed(value)} togglePlay={togglePlay} restart={restart} stopped={stop}
          onEvents={handleEvents} onStep={unlockIfSoundEnabled} backgroundImage={bgImage}
          video={video} videoShare={videoShare} videoSound={videoPreviewSound} onVideoEnded={handleVideoEnded} onVideoTime={handleVideoTime}
          videoResetKey={videoResetKey} videoEnded={videoEnded} onNextRandom={startRandomScene} />
        {!compact && inspector}
      </div>
    </main>
    {compact && <>
      <Sheet id="presets-sheet" title={t.chooseScene} open={sheet === 'presets'} close={() => setSheet(null)}>{picker}</Sheet>
      <Sheet id="inspector-sheet" title={t.sceneSettings} open={sheet === 'inspector'} close={() => setSheet(null)}>{inspector}</Sheet>
    </>}
    {exportOpen && <ExportDialog preset={preset} run={run} params={params} seed={seed} backgroundImage={bgImage}
      video={video} videoShare={videoShare} parts={videoParts} continueSim={videoContinueSim} videoTime={() => videoTime.current}
      close={() => setExportOpen(false)} />}
  </LangContext.Provider>;
}
