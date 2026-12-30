export type VideoInfo = {
  title: string;
  url: string;
  duration: number;
  blob?: Blob;
};

export class VideoSourceError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

type DownloadEvent = { type?: string; percent?: number; id?: string; title?: string; duration?: number; code?: string };

/** Downloads a YouTube video through the local Go server and reports its NDJSON progress. */
export async function downloadYouTube(url: string, options: { signal: AbortSignal; onProgress: (fraction: number) => void }): Promise<VideoInfo> {
  let response: Response;
  try {
    response = await fetch('/api/youtube/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: options.signal,
    });
  } catch (cause) {
    if (options.signal.aborted) throw cause;
    throw new VideoSourceError('youtubeServer');
  }
  if (!response.ok) {
    let code = 'youtubeServer';
    try {
      const data = await response.json() as { code?: unknown };
      if (typeof data.code === 'string') code = data.code;
    } catch {
      // Non-JSON error page: static hosting without the local server.
    }
    throw new VideoSourceError(code);
  }
  if (!response.body) throw new VideoSourceError('youtubeServer');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: VideoInfo | null = null;

  function handle(line: string) {
    if (!line.trim()) return;
    let event: DownloadEvent;
    try { event = JSON.parse(line) as DownloadEvent; } catch { return; }
    if (event.type === 'progress' && typeof event.percent === 'number') {
      options.onProgress(Math.min(1, Math.max(0, event.percent / 100)));
    } else if (event.type === 'done' && typeof event.id === 'string') {
      result = {
        title: typeof event.title === 'string' && event.title ? event.title : 'YouTube',
        url: `/api/youtube/file/${event.id}`,
        duration: typeof event.duration === 'number' && event.duration > 0 ? event.duration : 0,
      };
    } else if (event.type === 'error') {
      throw new VideoSourceError(event.code || 'youtubeFailed');
    }
  }

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let index = buffer.indexOf('\n'); index >= 0; index = buffer.indexOf('\n')) {
        handle(buffer.slice(0, index));
        buffer = buffer.slice(index + 1);
      }
    }
    buffer += decoder.decode();
    handle(buffer);
  } finally {
    reader.releaseLock();
  }
  if (!result) throw new VideoSourceError('youtubeFailed');
  return result;
}

function readDuration(url: string) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) resolve(video.duration);
      else reject(new Error('invalid duration'));
    };
    video.onerror = () => reject(new Error('decode failed'));
    video.src = url;
  });
}

/** Creates an object URL and reads the duration for a local video file; revokes it on failure. */
export async function loadLocalVideo(file: File): Promise<VideoInfo> {
  const url = URL.createObjectURL(file);
  try {
    const duration = await readDuration(url);
    return { title: file.name.replace(/\.[^.]+$/, '') || file.name, url, duration, blob: file };
  } catch {
    URL.revokeObjectURL(url);
    throw new VideoSourceError('videoDecodeError');
  }
}
