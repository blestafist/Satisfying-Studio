import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { arch, release, tmpdir, version } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const channel = process.env.MP4_BROWSER_CHANNEL ?? 'chromium'
const cwd = fileURLToPath(new URL('..', import.meta.url))
const file = process.argv[2]
  ? resolve(process.argv[2])
  : join(await mkdtemp(join(tmpdir(), 'studio-mp4-')), 'canvas.mp4')
const server = await createServer({
  configFile: false,
  root: cwd,
  cacheDir: 'node_modules/.vite-mp4-smoke',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { include: ['mediabunny'] },
})

try {
  await server.listen()
  const url = new URL('/mp4-smoke', server.resolvedUrls.local[0]).href
  const browser = await chromium.launch({ channel: channel === 'headless-shell' ? undefined : channel })
  try {
    const page = await browser.newPage()
    // Load only the standalone module, not the editor.
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
    await page.goto(url)
    console.log({ platform: version(), kernel: release(), arch: arch(), channel, browser: browser.version() })

    const duration = 10
    const result = await page.evaluate(async (duration) => {
      const { MP4_PROFILE, exportMp4, checkMp4Support } = await import('/src/media/mp4.ts')
      if (!await checkMp4Support()) {
        throw new Error(`H.264 encoding unavailable for ${JSON.stringify(MP4_PROFILE)}`)
      }

      const progress = []
      const draw = (context, frame) => {
        const { width, height } = context.canvas
        context.fillStyle = frame < MP4_PROFILE.fps ? '#e02020' : '#2020e0'
        context.fillRect(0, 0, width, height)
        context.fillStyle = 'white'
        context.fillRect(64 + 3 * (frame % 180), 600, 64, 64)
      }
      const options = { draw, duration, onProgress: () => {}, signal: new AbortController().signal }

      async function rejects(result, condition) {
        try {
          await result
        } catch (error) {
          if (condition(error)) return
          throw error
        }
        throw new Error('Expected MP4 export to reject.')
      }

      for (const invalid of [0, 1.5, 16, NaN]) {
        await rejects(exportMp4({ ...options, duration: invalid }), (error) => error instanceof RangeError)
      }
      await rejects(exportMp4({ ...options, draw: () => { throw new Error('Draw failed') } }),
        (error) => error.message === 'Draw failed')
      await rejects(exportMp4({ ...options, signal: AbortSignal.abort() }), (error) => error.name === 'AbortError')
      const cancel = new AbortController()
      let canceledFrames = 0
      await rejects(exportMp4({
        ...options,
        signal: cancel.signal,
        draw(context, frame) {
          canceledFrames++
          if (frame === 5) setTimeout(() => cancel.abort(), 0)
          draw(context, frame)
        },
      }), (error) => error.name === 'AbortError')
      if (canceledFrames < 6 || canceledFrames >= duration * MP4_PROFILE.fps) {
        throw new Error(`Cancellation did not stop frame rendering: ${canceledFrames}`)
      }

      let lastFrame = -1
      const start = performance.now()
      const blob = await exportMp4({
        ...options,
        draw(context, frame) {
          if (frame !== lastFrame + 1) throw new Error(`Unexpected frame ${frame}`)
          lastFrame = frame
          draw(context, frame)
        },
        onProgress: (fraction) => progress.push(fraction),
      })
      const encodeMs = Math.round(performance.now() - start)
      if (lastFrame + 1 !== duration * MP4_PROFILE.fps || progress[0] !== 0 || progress.at(-1) !== 1
        || progress.some((value, index) => index && value <= progress[index - 1])) {
        throw new Error('Incomplete or nonmonotonic export progress.')
      }

      // Decode two frames and confirm the canvas changed, not just the metadata.
      const video = document.createElement('video')
      const source = URL.createObjectURL(blob)
      const context = document.createElement('canvas').getContext('2d')
      const seek = (time) => new Promise((resolve, reject) => {
        video.onseeked = resolve
        video.onerror = () => reject(video.error)
        video.currentTime = time
      })
      try {
        video.src = source
        await seek(0.25)
        context.drawImage(video, 0, 0, 1, 1)
        const [redA, , blueA] = context.getImageData(0, 0, 1, 1).data
        await seek(1.25)
        context.drawImage(video, 0, 0, 1, 1)
        const [redB, , blueB] = context.getImageData(0, 0, 1, 1).data
        if (redA <= blueA || blueB <= redB) throw new Error('Decoded video did not show the changing canvas.')
      } finally {
        video.removeAttribute('src')
        video.load()
        URL.revokeObjectURL(source)
      }

      return {
        profile: MP4_PROFILE, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
        mimeType: blob.type, encodeMs, userAgent: navigator.userAgent,
      }
    }, duration)

    assert.equal(result.mimeType, 'video/mp4')
    await writeFile(file, Buffer.from(result.bytes), { flag: 'wx' })
    console.log({ file, userAgent: result.userAgent, profile: result.profile, bytes: result.bytes.length, encodeMs: result.encodeMs })
    const { format, streams } = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file,
    ], { encoding: 'utf8' }))
    assert.ok(format.format_name.split(',').includes('mp4'))
    assert.equal(streams.length, 1) // No audio.
    const [video] = streams
    assert.equal(video.codec_type, 'video')
    assert.equal(video.codec_name, 'h264')
    assert.equal(video.codec_tag_string, 'avc1')
    assert.equal(video.width, result.profile.width)
    assert.equal(video.height, result.profile.height)
    assert.equal(video.avg_frame_rate, `${result.profile.fps}/1`)
    assert.equal(Number(video.start_time), 0)
    assert.equal(Number(video.duration), duration)
    assert.equal(Number(format.duration), duration)
    assert.equal(Number(video.nb_read_frames), duration * result.profile.fps)
    console.log({ codec: video.codec_name, profile: video.profile, level: video.level, pixelFormat: video.pix_fmt,
      frames: video.nb_read_frames, fps: video.avg_frame_rate, start: video.start_time, duration: format.duration })
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
