import { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny'

export const MP4_PROFILE = {
  width: 720,
  height: 1280,
  fps: 30,
  codec: 'avc1.42C01F', // H.264 Constrained Baseline, level 3.1
  bitrate: 4_000_000,
  minDuration: 1,
  maxDuration: 15,
  mimeType: 'video/mp4',
} as const

// shortcut: buffer only short clips; use a streaming target before raising the limit.
const MAX_BYTES = 16 * 1024 * 1024

type ExportOptions = {
  draw: (context: CanvasRenderingContext2D, frame: number) => void
  duration: number
  signal: AbortSignal
  onProgress: (fraction: number) => void
}

export async function checkMp4Support(): Promise<boolean> {
  try {
    // Checking the config alone does not prove the browser can allocate an encoder.
    await encode(1, (context) => context.fillRect(0, 0, 1, 1), new AbortController().signal, () => {})
    return true
  } catch {
    return false
  }
}

export async function exportMp4({ draw, duration, signal, onProgress }: ExportOptions): Promise<Blob> {
  if (!Number.isInteger(duration) || duration < MP4_PROFILE.minDuration || duration > MP4_PROFILE.maxDuration) {
    throw new RangeError(`MP4 duration must be an integer from ${MP4_PROFILE.minDuration} to ${MP4_PROFILE.maxDuration} seconds.`)
  }
  const buffer = await encode(duration * MP4_PROFILE.fps, draw, signal, onProgress)
  signal.throwIfAborted()
  return new Blob([buffer], { type: MP4_PROFILE.mimeType })
}

async function encode(
  frameCount: number,
  draw: ExportOptions['draw'],
  signal: AbortSignal,
  onProgress: ExportOptions['onProgress'],
): Promise<ArrayBuffer> {
  signal.throwIfAborted()
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('H.264 export requires WebCodecs in a secure browser context.')
  }

  const { width, height, fps, codec, bitrate } = MP4_PROFILE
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
    codec: 'avc',
    fullCodecString: codec,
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
      throw new Error('H.264 encoder did not produce every frame.')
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
    return await Promise.race([writeFrames(context), aborted])
  } finally {
    signal.removeEventListener('abort', abort)
    try {
      if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel()
    } finally {
      canvas.width = canvas.height = 0
    }
  }
}
