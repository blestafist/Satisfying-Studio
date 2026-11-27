import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AUTO_TAIL_SECONDS, MP4_PROFILE, measureAutoFrames } from '../media/profile';
import { TICKS_PER_SECOND } from '../simulation/clock';
import type { Parameters, Preset, Run } from '../simulation/preset';
import { drawFrame } from './Preview';
import { Icon } from '../ui/Icon';

type Format = 'mp4' | 'png';
type DurationMode = 'fixed' | 'auto';
type Job = { label: string; progress?: number };

function Download({ file, filename }: { file: Blob; filename: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <a className="button filled" href={url} download={filename}><Icon name="download" /> Скачать {filename.split('.').at(-1)?.toUpperCase()}</a> : null;
}

const formats = { mp4: 'MP4 · H.264', png: 'PNG' } as const;

async function exportPng(run: Run, params: Parameters) {
  const canvas = document.createElement('canvas');
  canvas.width = MP4_PROFILE.width;
  canvas.height = MP4_PROFILE.height;
  try {
    drawFrame(canvas, run, params);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((file) => {
      if (file) resolve(file);
      else reject(new Error('Не удалось сформировать PNG.'));
    }, 'image/png'));
  } finally { canvas.width = canvas.height = 0; }
}

export function ExportDialog({ preset, run, params, seed, close }: {
  preset: Preset; run: Run; params: Parameters; seed: number; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [format, setFormat] = useState<Format>('mp4');
  const [mode, setDurationMode] = useState<DurationMode>('fixed');
  const endless = preset.endless?.(params) ?? false;
  const durationMode: DurationMode = endless ? 'fixed' : mode;
  const [duration, setDuration] = useState('10');
  const [job, setJob] = useState<Job | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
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
    if (format === 'mp4' && durationMode === 'fixed' && (!/^\d{1,2}$/.test(duration) || seconds < minDuration || seconds > maxDuration)) {
      setError(true); setMessage(`Введите целое число от ${minDuration} до ${maxDuration} секунд.`); return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    const progress = format === 'mp4' ? 'Проверяем кодировщик H.264…' : 'Готовим снимок…';
    setJob({ label: progress });
    try {
      if (format === 'png') {
        const png = await exportPng(run, params);
        signal.throwIfAborted();
        setFile(png);
        setMessage('Файл готов к скачиванию.');
      } else {
        const { checkMp4Support, exportMp4 } = await import('../media/mp4');
        signal.throwIfAborted();
        if (!await checkMp4Support(signal)) {
          setUnsupported(true);
          setError(true);
          setMessage('В этом браузере недоступен H.264 для выбранного профиля. Можно сохранить PNG или открыть студию в браузере с поддержкой H.264 и WebCodecs.');
          return;
        }
        const snapshot = { ...params };
        const auto = durationMode === 'auto' ? measureAutoFrames(preset, snapshot, seed, fps) : null;
        const scene = preset.create(snapshot, seed);
        let shownPercent = -1;
        const mp4 = await exportMp4({
          duration: auto ? undefined : seconds,
          frameCount: auto?.frames,
          signal,
          draw(ctx, frame) {
            const target = Math.floor(frame * TICKS_PER_SECOND / fps);
            while (scene.tick < target && !scene.finished) scene.step();
            scene.draw(ctx, snapshot, target);
          },
          onProgress(fraction) {
            const percent = fraction >= 1 ? 100 : Math.min(99, Math.floor(fraction * 100));
            if (percent === shownPercent) return;
            shownPercent = percent;
            setJob({ label: 'Рендер и кодирование…', progress: percent });
          },
        });
        signal.throwIfAborted();
        setFile(mp4);
        if (auto && !auto.finished) setMessage(`Сцена не завершилась за ${maxDuration} с — ролик остановлен по лимиту.`);
        else if (auto && auto.hitLimit) setMessage(`Файл готов (${maxDuration}.0 с — достигнут предел длительности).`);
        else if (auto) setMessage(`Файл готов к скачиванию (${(auto.frames / fps).toFixed(2)} с).`);
        else setMessage('Файл готов к скачиванию.');
      }
    } catch (cause) {
      if (signal.aborted) setMessage('Экспорт отменён.');
      else {
        console.error('Export failed', cause);
        setError(true);
        setMessage('Не удалось создать файл. Попробуйте снова или выберите PNG.');
      }
    } finally {
      active.current = null;
      setJob(null);
    }
  }

  return <dialog className="export-dialog" ref={dialog} aria-labelledby="export-title"
    onCancel={(event) => { event.preventDefault(); dismiss(); }}>
    <header className="export-head"><div className="export-mark"><Icon name="download" /></div><p className="eyebrow">Вывод сцены</p><h2 id="export-title">Экспорт</h2></header>
    <div className="export-format connected" role="group" aria-label="Формат файла">
      {(Object.keys(formats) as Format[]).map((id) => <button key={id} type="button" className="button tonal" aria-pressed={format === id} disabled={!!job}
        onClick={() => { if (id !== format) { setFormat(id); clearFeedback(); } }}>{format === id && <Icon name="check" />}{formats[id]}</button>)}
    </div>
    <p className="export-copy"><strong>{width} × {height} · 9:16</strong>{format === 'mp4' && ` · ${fps} FPS · без звука`}</p>
    <p className="export-copy">{format === 'mp4' ? 'Ролик строится с начала по текущим настройкам и seed. Предпросмотр не перематывается.' : 'Снимок текущего кадра, без интерфейса и водяных знаков.'}</p>
    {format === 'mp4' && <>
      <div className="export-mode connected" role="group" aria-label="Длительность ролика">
        <button type="button" className="button tonal" aria-pressed={durationMode === 'fixed'} disabled={!!job}
          onClick={() => { if (durationMode !== 'fixed') { setDurationMode('fixed'); clearFeedback(); } }}>
          {durationMode === 'fixed' && <Icon name="check" />}Задать время</button>
        <button type="button" className="button tonal" aria-pressed={durationMode === 'auto'} disabled={!!job || endless}
          title={endless ? 'Сцена бесконечная — у неё нет финала.' : undefined}
          onClick={() => { if (durationMode !== 'auto') { setDurationMode('auto'); clearFeedback(); } }}>
          {durationMode === 'auto' && <Icon name="check" />}До финала + {AUTO_TAIL_SECONDS} с</button>
      </div>
      {endless && <p className="export-copy">Сцена бесконечная, поэтому режим «До финала» недоступен.</p>}
      {durationMode === 'fixed' ? <label className="export-duration">Длительность, с
        <input type="text" inputMode="numeric" maxLength={2} value={duration} disabled={!!job} onChange={(event) => { setDuration(event.target.value); clearFeedback(); }} />
      </label> : <p className="export-copy">С начала до выхода из последнего кольца (или финала) + {AUTO_TAIL_SECONDS} с, максимум {maxDuration} с.</p>}
    </>}
    {job && <div className="export-progress">
      <div className="export-progress-label"><p role="status">{job.label}</p>{job.progress !== undefined && <span aria-hidden="true">{job.progress}%</span>}</div>
      <div className="progress-track">
        <progress aria-label="Прогресс экспорта" max={100} value={job.progress} />
        {job.progress !== undefined && <div className="progress-wave" aria-hidden="true"><span style={{ width: `${job.progress}%` }} /></div>}
      </div>
    </div>}
    {unsupported && format === 'mp4' && !message && <p className="notice error" role="alert">H.264 недоступен. Выберите PNG или переключитесь на браузер с WebCodecs и H.264.</p>}
    {message && <p className={`notice ${error ? 'error' : 'result'}`} role={error ? 'alert' : 'status'}>{message}</p>}
    <footer className="export-actions">
      <button type="button" className="button subtle" onClick={dismiss}>{job ? 'Отменить' : 'Закрыть'}</button>
      {file ? <Download file={file} filename={`${preset.id}-${seed}.${format}`} />
        : <button type="button" className="button filled" disabled={!!job || unsupported && format === 'mp4'} onClick={start}>Сформировать {format.toUpperCase()}</button>}
    </footer>
  </dialog>;
}
