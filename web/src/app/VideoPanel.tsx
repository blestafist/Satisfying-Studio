import { useId, useState } from 'react';
import { splitParts } from '../composition/parts';
import type { VideoInfo } from '../composition/video-source';
import { MP4_PROFILE } from '../media/profile';
import { Icon } from '../ui/Icon';
import { uiText, useLang } from '../ui/i18n';

export type VideoJob = { state: 'idle' } | { state: 'downloading'; progress: number } | { state: 'error'; code: string };

export type VideoPanelProps = {
  video: VideoInfo | null;
  job: VideoJob;
  /** Preset share of the frame height, 0..100. */
  share: number;
  parts: number;
  continueSim: boolean;
  previewSound: boolean;
  onDownload: (url: string) => void;
  onCancelDownload: () => void;
  onFile: (file: File) => void;
  onClear: () => void;
  onShare: (percent: number) => void;
  onParts: (count: number) => void;
  onContinueSim: (value: boolean) => void;
  onPreviewSound: (value: boolean) => void;
};

function PartsInput({ id, parts, change }: { id: string; parts: number; change: (count: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input id={id} className="numeric-value video-parts-input" type="text" inputMode="numeric" maxLength={2}
    value={draft ?? String(parts)}
    onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
    onBlur={() => {
      if (draft === null) return;
      const value = Number(draft);
      if (draft !== '' && value >= 1) change(Math.min(99, value));
      setDraft(null);
    }}
    onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

export function VideoPanel({ video, job, share, parts, continueSim, previewSound, onDownload, onCancelDownload, onFile, onClear, onShare, onParts, onContinueSim, onPreviewSound }: VideoPanelProps) {
  const t = uiText[useLang()];
  const urlId = useId();
  const fileId = useId();
  const shareId = useId();
  const partsId = useId();
  const simName = useId();
  const [url, setUrl] = useState('');
  const downloading = job.state === 'downloading';
  const error = job.state === 'error'
    ? (t.videoErrors as Record<string, string>)[job.code] ?? t.videoErrors.youtubeFailed
    : '';
  const submit = () => { if (url.trim() && !downloading) onDownload(url.trim()); };
  const plan = video ? splitParts(video.duration, parts, MP4_PROFILE.fps) : null;
  return <div className="parameter-list">
    <div className="parameter">
      <div className="parameter-heading"><label htmlFor={urlId}>{t.videoLinkLabel}</label></div>
      <p className="parameter-hint" id={`${urlId}-hint`}>{t.videoLinkHint}</p>
      <div className="sound-row">
        <input id={urlId} className="video-url" type="url" inputMode="url" autoComplete="off" placeholder={t.videoLinkPlaceholder}
          aria-describedby={`${urlId}-hint`} value={url} disabled={downloading}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit(); } }} />
        <button type="button" className="button tonal" disabled={downloading || !url.trim()} onClick={submit}>
          <Icon name="download" /> {downloading ? t.videoDownloading : t.videoDownloadBtn}
        </button>
        {downloading && <button type="button" className="button subtle" onClick={onCancelDownload}>{t.videoCancelDownload}</button>}
      </div>
      {job.state === 'downloading' && <div className="progress-track">
        <progress aria-label={t.videoDownloading} max={100} value={job.progress} />
      </div>}
      {error && <p className="notice error" role="alert">{error}</p>}
    </div>
    <div className="parameter">
      <div className="parameter-heading"><label htmlFor={fileId}>{t.videoFileLabel}</label></div>
      <p className="parameter-hint" id={`${fileId}-hint`}>{t.videoFileHint}</p>
      <div className="sound-row">
        <label className="button tonal sound-upload">
          <span>{t.videoFileBtn}</span>
          <input id={fileId} type="file" accept="video/*" aria-describedby={`${fileId}-hint`} onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onFile(file);
            event.target.value = '';
          }} />
        </label>
        <span className="sound-file" title={video?.title ?? t.videoNoFile}>{video?.title ?? t.videoNoFile}</span>
        {video && <button type="button" className="icon-button subtle" aria-label={t.videoClearAria} title={t.videoClearAria} onClick={onClear}><Icon name="close" /></button>}
      </div>
      {video && <p className="parameter-hint">{t.videoDuration(video.duration.toFixed(1))}</p>}
    </div>
    {video && <>
      <div className="parameter">
        <div className="parameter-heading"><label id={`${shareId}-label`} htmlFor={shareId}>{t.videoShareLabel}<small> · %</small></label></div>
        <p className="parameter-hint" id={`${shareId}-hint`}>{t.videoShareHint}</p>
        <div className="numeric">
          <input id={shareId} type="range" aria-describedby={`${shareId}-hint`} aria-valuetext={`${share}%`} min={0} max={100} step={5} value={share}
            style={{ backgroundImage: `linear-gradient(to right, var(--md-sys-color-primary) ${share}%, var(--md-sys-color-secondary-container) 0)` }}
            onChange={(event) => onShare(+event.target.value)} />
          <output className="numeric-value" htmlFor={shareId}>{share}%</output>
        </div>
      </div>
      <div className="parameter">
        <div className="parameter-heading"><label htmlFor={partsId}>{t.videoPartsLabel}</label></div>
        <p className="parameter-hint">{t.videoPartsHint}</p>
        <div className="sound-row">
          <PartsInput id={partsId} parts={parts} change={onParts} />
          <span className="parameter-hint video-parts-info">{plan && t.videoPartsInfo(plan.length, (video.duration / plan.length).toFixed(1))}</span>
        </div>
      </div>
      <div className="parameter">
        <div className="parameter-heading"><span className="parameter-label">{t.videoSimAria}</span></div>
        <div className="connected" role="radiogroup" aria-label={t.videoSimAria}>
          <label className="button tonal inspector-section">
            <input type="radio" name={simName} checked={!continueSim} onChange={() => onContinueSim(false)} />
            {!continueSim && <Icon name="check" />} {t.videoSimRestart}
          </label>
          <label className="button tonal inspector-section">
            <input type="radio" name={simName} checked={continueSim} onChange={() => onContinueSim(true)} />
            {continueSim && <Icon name="check" />} {t.videoSimContinue}
          </label>
        </div>
      </div>
      <div className="parameter">
        <div className="sound-row">
          <button type="button" className="button tonal" aria-pressed={previewSound} onClick={() => onPreviewSound(!previewSound)}>
            <Icon name={previewSound ? 'volume' : 'volumeOff'} /> {previewSound ? t.videoPreviewSoundOn : t.videoPreviewSoundOff}
          </button>
        </div>
      </div>
    </>}
  </div>;
}
