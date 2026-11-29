import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BackgroundImage } from '../media/background';
import { AUTO_TAIL_SECONDS, MP4_CODECS, MP4_PROFILE, measureAutoFrames } from '../media/profile';
import type { Mp4Codec } from '../media/profile';
import { TICKS_PER_SECOND } from '../simulation/clock';
import type { Parameters, Preset, Run } from '../simulation/preset';
import { drawFrame } from './Preview';
import { Icon } from '../ui/Icon';
import { uiText, useLang } from '../ui/i18n';

type Format = Mp4Codec | 'png';
type DurationMode = 'fixed' | 'auto';
type Job = { label: string; progress?: number };

function Download({ file, filename, label }: { file: Blob; filename: string; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <a className="button filled" href={url} download={filename}><Icon name="download" /> {label}</a> : null;
}

const formats = { avc: `MP4 · ${MP4_CODECS.avc.label}`, hevc: `MP4 · ${MP4_CODECS.hevc.label}`, png: 'PNG' } as const;

async function exportPng(run: Run, params: Parameters, background?: BackgroundImage | null) {
  const canvas = document.createElement('canvas');
  canvas.width = MP4_PROFILE.width;
  canvas.height = MP4_PROFILE.height;
  try {
    drawFrame(canvas, run, params, undefined, background);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((file) => {
      if (file) resolve(file);
      else reject(new Error('Не удалось сформировать PNG.'));
    }, 'image/png'));
  } finally { canvas.width = canvas.height = 0; }
}

export function ExportDialog({ preset, run, params, seed, backgroundImage, close }: {
  preset: Preset; run: Run; params: Parameters; seed: number; backgroundImage?: BackgroundImage | null; close: () => void;
}) {
  const t = uiText[useLang()];
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [format, setFormat] = useState<Format>('avc');
  const [mode, setDurationMode] = useState<DurationMode>('fixed');
  const endless = preset.endless?.(params) ?? false;
  const durationMode: DurationMode = endless ? 'fixed' : mode;
  const [duration, setDuration] = useState('10');
  const [job, setJob] = useState<Job | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState<Partial<Record<Mp4Codec, boolean>>>({});
  const isVideo = format !== 'png';
  const unsupported = isVideo && unavailable[format];
  const extension = isVideo ? 'mp4' : 'png';
  const fileSuffix = format === 'hevc' ? '-h265.mp4' : `.${extension}`;
  const { width, height, fps, minDuration, maxDuration } = MP4_PROFILE;

  useLayoutEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);
  useEffect(() => () => active.current?.abort(), []);

  function clearFeedback() { setMessage(''); setError(false); setFile(null); }
  function dismiss() {
    if (active.current) { active.current.abort(); return; }
    close();
  }

  async function start() {
    if (active.current) return;
    clearFeedback();
    const seconds = Number(duration);
    if (isVideo && durationMode === 'fixed' && (!/^\d{1,2}$/.test(duration) || seconds < minDuration || seconds > maxDuration)) {
      setError(true); setMessage(t.durationError(minDuration, maxDuration)); return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    const progress = isVideo ? t.checkingEncoder(MP4_CODECS[format].label) : t.preparingSnapshot;
    setJob({ label: progress });
    try {
      if (format === 'png') {
        const png = await exportPng(run, params, backgroundImage);
        signal.throwIfAborted();
        setFile(png);
        setMessage(t.fileReady);
      } else {
        const { checkMp4Support, exportMp4 } = await import('../media/mp4');
        signal.throwIfAborted();
        if (!await checkMp4Support(signal, format)) {
          setUnavailable((previous) => ({ ...previous, [format]: true }));
          return;
        }
        const snapshot = { ...params };
        const snapshotBg = backgroundImage ?? null;
        const auto = durationMode === 'auto' ? measureAutoFrames(preset, snapshot, seed, fps) : null;
        const scene = preset.create(snapshot, seed);
        let shownPercent = -1;
        const mp4 = await exportMp4({
          codec: format,
          duration: auto ? undefined : seconds,
          frameCount: auto?.frames,
          signal,
          draw(ctx, frame) {
            const target = Math.floor(frame * TICKS_PER_SECOND / fps);
            while (scene.tick < target && !scene.finished) scene.step();
            scene.draw(ctx, snapshot, target, snapshotBg);
          },
          onProgress(fraction) {
            const percent = fraction >= 1 ? 100 : Math.min(99, Math.floor(fraction * 100));
            if (percent === shownPercent) return;
            shownPercent = percent;
            setJob({ label: t.renderingEncoding, progress: percent });
          },
        });
        signal.throwIfAborted();
        setFile(mp4);
        if (auto && !auto.finished) setMessage(t.fileNotFinished(maxDuration));
        else if (auto && auto.hitLimit) setMessage(t.fileReadyAutoLimit(maxDuration));
        else if (auto) setMessage(t.fileReadyAuto((auto.frames / fps).toFixed(2)));
        else setMessage(t.fileReady);
      }
    } catch (cause) {
      if (signal.aborted) setMessage(t.exportCanceled);
      else {
        console.error('Export failed', cause);
        setError(true);
        setMessage(t.exportFailed);
      }
    } finally {
      active.current = null;
      setJob(null);
    }
  }

  return <dialog className="export-dialog" ref={dialog} aria-labelledby="export-title"
    onCancel={(event) => { event.preventDefault(); dismiss(); }}>
    <header className="export-head"><div className="export-mark"><Icon name="download" /></div><p className="eyebrow">{t.exportEyebrow}</p><h2 id="export-title">{t.exportTitle}</h2></header>
    <div className="export-format connected" role="group" aria-label={t.fileFormatAria}>
      {(Object.keys(formats) as Format[]).map((id) => <button key={id} type="button" className="button tonal" aria-pressed={format === id} disabled={!!job}
        onClick={() => { if (id !== format) { setFormat(id); clearFeedback(); } }}>{format === id && <Icon name="check" />}{formats[id]}</button>)}
    </div>
    <p className="export-copy"><strong>{width} × {height} · 9:16</strong>{isVideo && ` · ${fps} FPS · ${t.noAudio}`}</p>
    <p className="export-copy">{isVideo ? t.mp4Copy : t.pngCopy}</p>
    {isVideo && <>
      <div className="export-mode connected" role="group" aria-label={t.durationModeAria}>
        <button type="button" className="button tonal" aria-pressed={durationMode === 'fixed'} disabled={!!job}
          onClick={() => { if (durationMode !== 'fixed') { setDurationMode('fixed'); clearFeedback(); } }}>
          {durationMode === 'fixed' && <Icon name="check" />}{t.durationFixed}</button>
        <button type="button" className="button tonal" aria-pressed={durationMode === 'auto'} disabled={!!job || endless}
          title={endless ? t.endlessTitle : undefined}
          onClick={() => { if (durationMode !== 'auto') { setDurationMode('auto'); clearFeedback(); } }}>
          {durationMode === 'auto' && <Icon name="check" />}{t.durationAuto(AUTO_TAIL_SECONDS)}</button>
      </div>
      {endless && <p className="export-copy">{t.endlessCopy}</p>}
      {durationMode === 'fixed' ? <label className="export-duration">{t.durationLabel}
        <input type="text" inputMode="numeric" maxLength={2} value={duration} disabled={!!job} onChange={(event) => { setDuration(event.target.value); clearFeedback(); }} />
      </label> : <p className="export-copy">{t.autoCopy(AUTO_TAIL_SECONDS, maxDuration)}</p>}
    </>}
    {job && <div className="export-progress">
      <div className="export-progress-label"><p role="status">{job.label}</p>{job.progress !== undefined && <span aria-hidden="true">{job.progress}%</span>}</div>
      <div className="progress-track">
        <progress aria-label={t.progressAria} max={100} value={job.progress} />
        {job.progress !== undefined && <div className="progress-wave" aria-hidden="true"><span style={{ width: `${job.progress}%` }} /></div>}
      </div>
    </div>}
    {unsupported && !message && <p className="notice error" role="alert">{t.unsupportedMp4(MP4_CODECS[format].label)}</p>}
    {message && <p className={`notice ${error ? 'error' : 'result'}`} role={error ? 'alert' : 'status'}>{message}</p>}
    <footer className="export-actions">
      <button type="button" className="button subtle" onClick={dismiss}>{job ? t.cancel : t.close}</button>
      {file ? <Download file={file} filename={`${preset.id}-${seed}${fileSuffix}`} label={t.downloadBtn(extension.toUpperCase())} />
        : <button type="button" className="button filled" disabled={!!job || unsupported} onClick={start}>{t.generateBtn(extension.toUpperCase())}</button>}
    </footer>
  </dialog>;
}
