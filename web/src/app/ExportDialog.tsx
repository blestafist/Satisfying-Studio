import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createCompositor, paintCover, paintVideoElement } from '../composition/composite';
import { frameTick, splitParts } from '../composition/parts';
import type { VideoInfo } from '../composition/video-source';
import type { BackgroundImage } from '../media/background';
import { AUTO_TAIL_SECONDS, MAX_VIDEO_SIDE, MIN_VIDEO_SIDE, MP4_CODECS, MP4_PROFILE, VIDEO_BITRATES, VIDEO_SIZE_PRESETS, fitFrame, measureAutoFrames, videoSizeError } from '../media/profile';
import type { FrameSize, Mp4Codec } from '../media/profile';
import { createVideoFramePainter } from '../media/video-frame';
import { TICKS_PER_SECOND } from '../simulation/clock';
import type { Parameters, Preset, Run } from '../simulation/preset';
import { drawFrame } from './Preview';
import { Icon } from '../ui/Icon';
import { uiText, useLang } from '../ui/i18n';

type Format = Mp4Codec | 'png';
type DurationMode = 'fixed' | 'auto';
type Job = { label: string; progress?: number };
type OutputFile = { file: Blob; name: string };

type DirectoryHandle = {
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{ createWritable(): Promise<FileSystemWritableFileStream> }>;
  removeEntry?(name: string): Promise<void>;
};

function directoryPicker() {
  const pick = (window as unknown as { showDirectoryPicker?: (options?: { mode?: string }) => Promise<DirectoryHandle> }).showDirectoryPicker;
  return pick ? () => pick.call(window, { mode: 'readwrite' }) : null;
}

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
type Ratio = keyof typeof VIDEO_SIZE_PRESETS | 'custom';
type Quality = keyof typeof VIDEO_BITRATES;

function frameDraft({ width, height }: FrameSize) { return { width: String(width), height: String(height) }; }
function parseSide(draft: string) { return /^\d+$/.test(draft.trim()) ? Number(draft) : NaN; }

function VideoFramePreview({ size, run, params, background, label }: {
  size: FrameSize; run: Run; params: Parameters; background?: BackgroundImage | null; label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = fitFrame(size, { width: 144, height: 110 });
  const width = Math.max(1, Math.round(box.width));
  const height = Math.max(1, Math.round(box.height));
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    const painter = createVideoFramePainter({ width, height });
    try { painter.draw(ctx, (source) => run.draw(source, params, 0, background), String(params.background)); }
    finally { painter.dispose(); }
  }, [width, height, run, params, background]);
  return <canvas ref={canvas} width={width} height={height} role="img" aria-label={label} />;
}

async function toPng(draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = MP4_PROFILE.width;
  canvas.height = MP4_PROFILE.height;
  try {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Не удалось открыть холст Canvas 2D.');
    draw(ctx);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((file) => {
      if (file) resolve(file);
      else reject(new Error('Не удалось сформировать PNG.'));
    }, 'image/png'));
  } finally { canvas.width = canvas.height = 0; }
}

async function compositePng(video: VideoInfo, share: number, time: number, drawBalls: (ctx: CanvasRenderingContext2D) => void) {
  const element = document.createElement('video');
  element.muted = true;
  element.playsInline = true;
  element.preload = 'auto';
  element.src = video.url;
  try {
    await new Promise<void>((resolve, reject) => {
      element.onloadeddata = () => resolve();
      element.onerror = () => reject(new Error('Не удалось прочитать видео.'));
    });
    const target = Math.min(Math.max(0, time), Math.max(0, video.duration - 0.05));
    if (target > 0.001) {
      await new Promise<void>((resolve, reject) => {
        element.onseeked = () => resolve();
        element.onerror = () => reject(new Error('Не удалось перемотать видео.'));
        element.currentTime = target;
      });
    }
    return await toPng((ctx) => {
      const compositor = createCompositor();
      try {
        compositor.draw(ctx, {
          width: MP4_PROFILE.width, height: MP4_PROFILE.height, share: share / 100,
          paintVideo: (target, rect) => paintVideoElement(target, rect, element),
          drawBalls: (balls) => drawBalls(balls),
        });
      } finally { compositor.dispose(); }
    });
  } finally {
    element.removeAttribute('src');
    element.load();
  }
}

export function ExportDialog({ preset, run, params, seed, backgroundImage, video, videoShare = 50, parts = 1, continueSim = false, videoTime, close }: {
  preset: Preset; run: Run; params: Parameters; seed: number; backgroundImage?: BackgroundImage | null;
  video?: VideoInfo | null; videoShare?: number; parts?: number; continueSim?: boolean; videoTime?: () => number; close: () => void;
}) {
  const t = uiText[useLang()];
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [format, setFormat] = useState<Format>('avc');
  const [ratio, setRatio] = useState<Ratio>('9:16');
  const [draft, setDraft] = useState(() => frameDraft(MP4_PROFILE));
  const [quality, setQuality] = useState<Quality>('standard');
  const [firstFrame] = useState(() => preset.create(params, seed));
  const [mode, setDurationMode] = useState<DurationMode>('fixed');
  const endless = preset.endless?.(params) ?? false;
  const durationMode: DurationMode = endless ? 'fixed' : mode;
  const [duration, setDuration] = useState('10');
  const [job, setJob] = useState<Job | null>(null);
  const [files, setFiles] = useState<OutputFile[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState<Partial<Record<Mp4Codec, string>>>({});
  const isVideo = format !== 'png';
  const videoMode = Boolean(video) && isVideo;
  const size = { width: parseSide(draft.width), height: parseSide(draft.height) };
  const bitrate = VIDEO_BITRATES[quality];
  const profileKey = `${size.width}x${size.height}/${bitrate}`;
  const sizeError = videoSizeError(size);
  const unsupported = isVideo && unavailable[format] === profileKey;
  const extension = isVideo ? 'mp4' : 'png';
  const fileSuffix = format === 'hevc' ? '-h265.mp4' : `.${extension}`;
  const { fps, minDuration, maxDuration } = MP4_PROFILE;
  const plan = video && isVideo ? splitParts(video.duration, parts, fps) : null;
  const baseName = video ? video.title.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'video' : '';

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

  function clearFeedback() { setMessage(''); setError(false); setFiles([]); }
  function chooseRatio(value: Ratio) {
    setRatio(value);
    if (value !== 'custom') setDraft(frameDraft(VIDEO_SIZE_PRESETS[value]));
    clearFeedback();
  }
  function changeSide(side: keyof FrameSize, value: string) {
    setRatio('custom');
    setDraft({ ...draft, [side]: value });
    clearFeedback();
  }
  function dismiss() {
    if (active.current) { active.current.abort(); return; }
    close();
  }

  async function start() {
    if (active.current || (isVideo && sizeError)) return;
    clearFeedback();
    const seconds = Number(duration);
    if (!videoMode && isVideo && durationMode === 'fixed' && (!/^\d{1,2}$/.test(duration) || seconds < minDuration || seconds > maxDuration)) {
      setError(true); setMessage(t.durationError(minDuration, maxDuration)); return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    let directory: DirectoryHandle | null = null;
    if (videoMode) {
      const pick = directoryPicker();
      if (pick) {
        try { directory = await pick(); }
        catch (cause) {
          active.current = null;
          if ((cause as DOMException | null)?.name !== 'AbortError') { setError(true); setMessage(t.exportFailed); }
          return;
        }
      }
    }
    const progress = isVideo ? t.checkingEncoder(MP4_CODECS[format].label) : t.preparingSnapshot;
    setJob({ label: progress });
    try {
      if (format === 'png') {
        const png = video
          ? await compositePng(video, videoShare, videoTime?.() ?? 0, (ctx) => run.draw(ctx, params, undefined, backgroundImage))
          : await toPng((ctx) => drawFrame(ctx.canvas as HTMLCanvasElement, run, params, undefined, backgroundImage));
        signal.throwIfAborted();
        setFiles([{ file: png, name: `${preset.id}-${seed}.png` }]);
        setMessage(t.fileReady);
      } else {
        const { checkMp4Support, exportMp4 } = await import('../media/mp4');
        signal.throwIfAborted();
        const profile = { ...size, bitrate };
        if (!await checkMp4Support(signal, format, profile)) {
          setUnavailable((previous) => ({ ...previous, [format]: profileKey }));
          return;
        }
        const snapshot = { ...params };
        const snapshotBg = backgroundImage ?? null;
        if (videoMode && video && plan) {
          const { exportVideoPart } = await import('../media/video-export');
          const partFiles: OutputFile[] = [];
          let audioIncluded = true;
          for (const part of plan) {
            signal.throwIfAborted();
            const scene = preset.create(snapshot, seed);
            if (continueSim) while (scene.tick < part.startTick && !scene.finished) scene.step();
            const compositor = createCompositor();
            const partName = `${baseName}-part-${part.index + 1}.mp4`;
            let writable: WritableStream<Uint8Array> | undefined;
            let handle: FileSystemWritableFileStream | null = null;
            if (directory) {
              const fileHandle = await directory.getFileHandle(partName, { create: true });
              handle = await fileHandle.createWritable();
              writable = handle as unknown as WritableStream<Uint8Array>;
            }
            let finished = false;
            try {
              const result = await exportVideoPart({
                source: video, codec: format, profile, part, fps, writable, signal,
                render(ctx, frame, sample) {
                  const tick = frameTick(part, frame, fps, continueSim);
                  while (scene.tick < tick && !scene.finished) scene.step();
                  compositor.draw(ctx, {
                    width: profile.width, height: profile.height, share: videoShare / 100,
                    paintVideo: sample
                      ? (target, rect) => paintCover(target, rect, sample.displayWidth, sample.displayHeight, (paint, x, y, width, height) => sample.draw(paint, x, y, width, height))
                      : null,
                    drawBalls: (balls) => scene.draw(balls, snapshot, tick, snapshotBg),
                  });
                },
                onProgress(fraction) {
                  const overall = Math.min(99, Math.floor(((part.index + fraction) / plan.length) * 100));
                  setJob({ label: t.renderingPart(part.index + 1, plan.length), progress: overall });
                },
              });
              finished = true;
              if (!result.audio) audioIncluded = false;
              if (!directory) {
                if (!result.buffer) throw new Error('MP4 buffer is missing.');
                partFiles.push({ file: new Blob([result.buffer], { type: MP4_PROFILE.mimeType }), name: partName });
              }
            } catch (cause) {
              if (handle && !finished) {
                await handle.abort().catch(() => {});
                await directory?.removeEntry?.(partName).catch(() => {});
              }
              throw cause;
            } finally {
              compositor.dispose();
            }
          }
          signal.throwIfAborted();
          const audioNote = audioIncluded ? '' : ` ${t.audioSkipped}`;
          if (directory) setMessage(`${t.filesSaved(directory.name, plan.length)}${audioNote}`);
          else { setFiles(partFiles); setMessage(`${t.fileReady}${audioNote}`); }
          return;
        }

        const auto = durationMode === 'auto' ? measureAutoFrames(preset, snapshot, seed, fps) : null;
        const scene = preset.create(snapshot, seed);
        let shownPercent = -1;
        const painter = createVideoFramePainter(size);
        const mp4 = await exportMp4({
          codec: format,
          profile,
          duration: auto ? undefined : seconds,
          frameCount: auto?.frames,
          signal,
          draw(ctx, frame) {
            const target = Math.floor(frame * TICKS_PER_SECOND / fps);
            while (scene.tick < target && !scene.finished) scene.step();
            painter.draw(ctx, (source) => scene.draw(source, snapshot, target, snapshotBg), String(snapshot.background));
          },
          onProgress(fraction) {
            const percent = fraction >= 1 ? 100 : Math.min(99, Math.floor(fraction * 100));
            if (percent === shownPercent) return;
            shownPercent = percent;
            setJob({ label: t.renderingEncoding, progress: percent });
          },
        }).finally(() => painter.dispose());
        signal.throwIfAborted();
        setFiles([{ file: mp4, name: `${preset.id}-${seed}${fileSuffix}` }]);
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
    {!isVideo && <p className="export-copy"><strong>{MP4_PROFILE.width} × {MP4_PROFILE.height} · 9:16</strong></p>}
    <p className="export-copy">{isVideo ? t.mp4Copy : t.pngCopy}</p>
    {isVideo && <>
      <div className="export-frame">
        <div className="export-frame-fields">
          <label className="export-field">{t.aspectRatio}
            <select value={ratio} disabled={!!job} onChange={(event) => chooseRatio(event.target.value as Ratio)}>
              {Object.keys(VIDEO_SIZE_PRESETS).map((id) => <option key={id}>{id}</option>)}
              <option value="custom">{t.customRatio}</option>
            </select>
          </label>
          <div className="export-dimensions">
            {(['width', 'height'] as const).map((side) => <label className="export-field" key={side}>{side === 'width' ? t.videoWidth : t.videoHeight}
              <input type="text" inputMode="numeric" value={draft[side]} disabled={!!job}
                aria-invalid={!!sizeError} aria-describedby="video-size-hint" onChange={(event) => changeSide(side, event.target.value)} />
            </label>)}
          </div>
        </div>
        <div className="export-frame-preview">
          {!sizeError && <VideoFramePreview size={size} run={firstFrame} params={params} background={backgroundImage} label={t.videoFramePreview} />}
        </div>
        <p id="video-size-hint" className={`export-frame-hint${sizeError ? ' invalid' : ''}`} role={sizeError ? 'alert' : undefined}>
          {sizeError === 'range' ? t.videoSizeRange(MIN_VIDEO_SIDE, MAX_VIDEO_SIDE)
            : sizeError === 'even' ? t.videoSizeEven : sizeError === 'area' ? t.videoSizeArea : t.videoFrameFit}
        </p>
      </div>
      <label className="export-field export-quality">{t.videoQuality}
        <select value={quality} disabled={!!job} onChange={(event) => { setQuality(event.target.value as Quality); clearFeedback(); }}>
          <option value="standard">{t.qualityStandard}</option>
          <option value="light">{t.qualityLight}</option>
        </select>
      </label>
      <p className="export-copy">{!sizeError && <strong>{size.width} × {size.height} · </strong>}{fps} FPS · {t.videoBitrate(bitrate / 1_000_000)} · {videoMode ? t.withVideoAudio : t.noAudio}</p>
      {videoMode && video && plan ? <>
        <p className="export-copy">{t.videoPartsInfo(plan.length, (video.duration / plan.length).toFixed(1))}</p>
        <p className="export-copy">{continueSim ? t.videoSimContinue : t.videoSimRestart}</p>
      </> : <>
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
    {files.length > 0 && <div className="export-files">
      {files.map((item, index) => <Download key={`${item.name}-${index}`} file={item.file} filename={item.name}
        label={files.length > 1 ? t.partDownload(index + 1) : t.downloadBtn(extension.toUpperCase())} />)}
    </div>}
    <footer className="export-actions">
      <button type="button" className="button subtle" onClick={dismiss}>{job ? t.cancel : t.close}</button>
      {files.length === 0 && <button type="button" className="button filled" disabled={!!job || unsupported || (isVideo && !!sizeError)} onClick={start}>{t.generateBtn(extension.toUpperCase())}</button>}
    </footer>
  </dialog>;
}
