import { AppendOnlyStreamTarget, AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, canEncodeAudio } from 'mediabunny';
import type { VideoSample } from 'mediabunny';
import type { VideoPart } from '../composition/parts.ts';
import type { VideoInfo } from '../composition/video-source.ts';
import { FrameCursor } from './frame-cursor.ts';
import { MP4_CODECS, MP4_PROFILE, mp4CodecString } from './profile.ts';
import type { Mp4Codec, VideoProfile } from './profile.ts';
import { openVideoInput } from './video-input.ts';

export type VideoPartRenderer = (ctx: CanvasRenderingContext2D, frame: number, sample: VideoSample | null) => void;

export type ExportVideoPartOptions = {
  source: VideoInfo;
  codec: Mp4Codec;
  profile: VideoProfile;
  part: VideoPart;
  fps?: number;
  render: VideoPartRenderer;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
  /** When set, the MP4 is written sequentially into this stream instead of an in-memory buffer. */
  writable?: WritableStream<Uint8Array>;
};

export type ExportVideoPartResult = {
  buffer: ArrayBuffer | null;
  /** False when the source has no audio track or this browser cannot encode AAC. */
  audio: boolean;
};

type WrappedBuffer = { buffer: AudioBuffer; timestamp: number; duration: number };

function sliceAudio(buffer: AudioBuffer, timestamp: number, start: number, end: number): AudioBuffer | null {
  const head = Math.max(0, start - timestamp);
  const tail = Math.min(buffer.duration, end - timestamp);
  if (tail <= head) return null;
  if (head <= 0 && tail >= buffer.duration) return buffer;
  const first = Math.round(head * buffer.sampleRate);
  const last = Math.min(buffer.length, Math.round(tail * buffer.sampleRate));
  if (last <= first) return null;
  const slice = new AudioBuffer({ length: last - first, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    slice.copyToChannel(buffer.getChannelData(channel).subarray(first, last), channel);
  }
  return slice;
}

function silence(seconds: number, channels: number, sampleRate: number) {
  return new AudioBuffer({ length: Math.max(1, Math.round(seconds * sampleRate)), numberOfChannels: channels, sampleRate });
}

let aacReady: Promise<boolean> | null = null;

/** Checks native AAC encoding and lazily registers mediabunny's WASM encoder when the browser lacks it. */
function ensureAacEncoder(numberOfChannels: number, sampleRate: number): Promise<boolean> {
  aacReady ??= (async () => {
    let native = false;
    try {
      native = typeof AudioEncoder !== 'undefined'
        && (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', numberOfChannels, sampleRate, bitrate: 192_000 })).supported === true;
    } catch {
      native = false;
    }
    if (!native) {
      try {
        const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
        registerAacEncoder();
      } catch {
        return false;
      }
    }
    return canEncodeAudio('aac', { numberOfChannels, sampleRate, quality: new Quality('high') }).catch(() => false);
  })();
  return aacReady;
}

/** Renders one frame-aligned part of a source video with the preset baked in, streaming the MP4 to disk or memory. */
export async function exportVideoPart({ source, codec, profile, part, fps = MP4_PROFILE.fps, render, signal, onProgress, writable }: ExportVideoPartOptions): Promise<ExportVideoPartResult> {
  signal.throwIfAborted();
  const { label } = MP4_CODECS[codec];
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error(`${label} export requires WebCodecs in a secure browser context.`);
  }
  const opened = await openVideoInput(source);
  const { input, audioSink } = opened;
  const canvas = document.createElement('canvas');
  canvas.width = profile.width;
  canvas.height = profile.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    input.dispose();
    throw new Error('Could not create the export canvas.');
  }

  // Append-only writing requires fragmented MP4; in-memory buffers keep the regular layout.
  const target = writable ? new AppendOnlyStreamTarget(writable) : new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: writable ? 'fragmented' : false }), target });
  const videoSource = new CanvasSource(canvas, {
    codec,
    fullCodecString: mp4CodecString(codec, profile),
    bitrate: profile.bitrate,
    latencyMode: 'quality',
  });
  output.addVideoTrack(videoSource, { frameRate: fps });

  let audioSource: AudioBufferSource | null = null;
  if (audioSink && opened.audio) {
    try {
      const numberOfChannels = await opened.audio.getNumberOfChannels();
      const sampleRate = await opened.audio.getSampleRate();
      if (await ensureAacEncoder(numberOfChannels, sampleRate)) {
        audioSource = new AudioBufferSource({ codec: 'aac', quality: new Quality('high') });
        output.addAudioTrack(audioSource);
      }
    } catch {
      audioSource = null;
    }
  }

  let cursor: FrameCursor<VideoSample> | null = null;
  let framePump: AsyncIterator<WrappedBuffer> | null = audioSink ? audioSink.buffers(part.start, part.end)[Symbol.asyncIterator]() : null;
  let pending: WrappedBuffer | null = null;
  let audioWritten = 0;
  let audioInfo: { channels: number; sampleRate: number } | null = null;

  async function pumpAudio(until: number) {
    if (!audioSource || !framePump) return;
    for (;;) {
      if (!pending) {
        const next = await framePump.next();
        if (next.done) {
          framePump = null;
          return;
        }
        pending = next.value;
      }
      if (pending.timestamp >= until) return;
      audioInfo ??= { channels: pending.buffer.numberOfChannels, sampleRate: pending.buffer.sampleRate };
      const buffer = sliceAudio(pending.buffer, pending.timestamp, part.start, part.end);
      const edge = pending.timestamp;
      pending = null;
      if (!buffer) continue;
      const head = Math.max(0, edge - part.start);
      const gap = head - audioWritten;
      if (gap > 0.005) {
        await audioSource.add(silence(gap, audioInfo.channels, audioInfo.sampleRate));
        audioWritten += gap;
      }
      await audioSource.add(buffer);
      audioWritten += buffer.duration;
    }
  }

  let buffer: ArrayBuffer | null = null;
  try {
    await output.start();
    signal.throwIfAborted();
    cursor = new FrameCursor(opened.videoSink.samples(part.start, part.end));
    onProgress(0);
    for (let frame = 0; frame < part.frames; frame++) {
      signal.throwIfAborted();
      const time = part.start + frame / fps;
      const sample = await cursor.at(time);
      signal.throwIfAborted();
      render(ctx, frame, sample);
      await pumpAudio(time + 1 / fps);
      signal.throwIfAborted();
      if (canvas.width !== profile.width || canvas.height !== profile.height) throw new Error('Cannot resize the export canvas.');
      await videoSource.add(frame / fps, 1 / fps);
      signal.throwIfAborted();
      onProgress((frame + 1) / part.frames);
      // Backpressure may resolve in a microtask; yield so cancel clicks and audio decoding can run.
      if ((frame + 1) % 6 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await pumpAudio(part.end);
    signal.throwIfAborted();
    await output.finalize();
    signal.throwIfAborted();
    if (target instanceof BufferTarget) buffer = target.buffer ?? null;
    if (!writable && (!buffer?.byteLength)) throw new Error(`${label} encoder did not produce output.`);
    onProgress(1);
    return { buffer, audio: Boolean(audioSource) };
  } catch (cause) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw cause;
  } finally {
    await cursor?.close().catch(() => {});
    input.dispose();
    canvas.width = canvas.height = 0;
  }
}
