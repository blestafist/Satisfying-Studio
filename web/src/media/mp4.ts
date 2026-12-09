import { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny'
import { MP4_CODECS, MP4_PROFILE, VIDEO_BITRATES, mp4CodecString, videoSizeError } from './profile.ts'
import type { Mp4Codec, VideoProfile } from './profile.ts'

export { MP4_PROFILE }

// shortcut: buffer only short clips; use a streaming target before raising the limit.
const MAX_BYTES = 16 * 1024 * 1024

type ExportOptions = {
  draw: (context: CanvasRenderingContext2D, frame: number) => void
  codec?: Mp4Codec
  profile?: VideoProfile
  duration?: number
  frameCount?: number
  signal: AbortSignal
  onProgress: (fraction: number) => void
}

export async function checkMp4Support(signal = new AbortController().signal, codec: Mp4Codec = 'avc', profile: VideoProfile = MP4_PROFILE): Promise<boolean> {
  try {
    // Checking the config alone does not prove the browser can allocate an encoder.
    await encode(codec, profile, 1, (context) => context.fillRect(0, 0, 1, 1), signal, () => {})
    return true
  } catch {
    signal.throwIfAborted()
    return false
  }
}

export async function exportMp4({ codec = 'avc', profile = MP4_PROFILE, draw, duration, frameCount, signal, onProgress }: ExportOptions): Promise<Blob> {
  const minFrames = MP4_PROFILE.minDuration * MP4_PROFILE.fps
  const maxFrames = MP4_PROFILE.maxDuration * MP4_PROFILE.fps
  let frames: number
  if (frameCount !== undefined) {
    if (!Number.isInteger(frameCount) || frameCount < minFrames || frameCount > maxFrames) {
      throw new RangeError(`MP4 frameCount must be an integer from ${minFrames} to ${maxFrames}.`)
    }
    frames = frameCount
  } else {
    if (duration === undefined || !Number.isInteger(duration) || duration < MP4_PROFILE.minDuration || duration > MP4_PROFILE.maxDuration) {
      throw new RangeError(`MP4 duration must be an integer from ${MP4_PROFILE.minDuration} to ${MP4_PROFILE.maxDuration} seconds.`)
    }
    frames = duration * MP4_PROFILE.fps
  }
  const buffer = await encode(codec, profile, frames, draw, signal, onProgress)
  signal.throwIfAborted()
  return new Blob([buffer], { type: MP4_PROFILE.mimeType })
}

async function encode(
  codec: Mp4Codec,
  profile: VideoProfile,
  frameCount: number,
  draw: ExportOptions['draw'],
  signal: AbortSignal,
  onProgress: ExportOptions['onProgress'],
): Promise<ArrayBuffer> {
  const { label } = MP4_CODECS[codec]
  signal.throwIfAborted()
  const { width, height, bitrate } = profile
  if (videoSizeError(profile) || !Object.values(VIDEO_BITRATES).some((value) => value === bitrate)) {
    throw new RangeError('Invalid MP4 dimensions or bitrate.')
  }
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error(`${label} export requires WebCodecs in a secure browser context.`)
  }

  const { fps } = MP4_PROFILE
  const fullCodecString = mp4CodecString(codec, profile)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Could not create the export canvas.')

  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
  let encodedFrames = 0
  let encodedBytes = 0
  const source = new CanvasSource(canvas, {
    codec,
    fullCodecString,
    bitrate,
    latencyMode: 'quality',
    onEncodedPacket(packet) {
      encodedFrames++
      encodedBytes += packet.byteLength
      if (encodedBytes > MAX_BYTES) throw new Error('MP4 exceeded the in-memory export limit.')
    },
  })
  output.addVideoTrack(source, { frameRate: fps })

  async function writeFrames(ctx: CanvasRenderingContext2D): Promise<ArrayBuffer> {
    await output.start()
    signal.throwIfAborted()
    onProgress(0)
    for (let frame = 0; frame < frameCount; frame++) {
      signal.throwIfAborted()
      draw(ctx, frame)
      signal.throwIfAborted()
      if (canvas.width !== width || canvas.height !== height) throw new Error('Cannot resize the export canvas.')
      const timestamp = frame / fps
      await source.add(timestamp, (frame + 1) / fps - timestamp)
      signal.throwIfAborted()
      onProgress((frame + 1) / (frameCount + 1))
      // Backpressure may resolve in a microtask; yield so cancel clicks can run.
      if ((frame + 1) % 6 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    signal.throwIfAborted()
    await output.finalize()
    signal.throwIfAborted()
    const buffer = target.buffer
    if (!buffer?.byteLength || encodedFrames !== frameCount) {
      throw new Error(`${label} encoder did not produce every frame.`)
    }
    if (buffer.byteLength > MAX_BYTES) throw new Error('MP4 exceeded the in-memory export limit.')
    onProgress(1)
    return buffer
  }

  let abort: () => void = () => {}
  const aborted = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
  })
  try {
    const work = writeFrames(context)
    work.catch(() => {}) // after an abort the race already rejected; silence the late writer failure
    return await Promise.race([work, aborted])
  } finally {
    signal.removeEventListener('abort', abort)
    try {
      if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel()
    } finally {
      canvas.width = canvas.height = 0
    }
  }
}
