import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const fixture = fileURLToPath(new URL('./fixtures/video.mp4', import.meta.url));
const longFixture = fileURLToPath(new URL('./fixtures/long.mp4', import.meta.url));

test.use({ reducedMotion: 'reduce' });

function probe(path) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_format', '-show_streams', '-of', 'json', path], { encoding: 'utf8' }));
}

async function openVideoTab(page) {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Видео' }).check();
  return page.locator('.sound-row', { has: page.locator('input[type=file][accept="video/*"]') });
}

async function prepareShortRound(page) {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Физика' }).check();
  const count = page.getByRole('textbox', { name: 'Количество колец' });
  await count.fill('1');
  await count.press('Enter');
  await page.getByRole('radio', { name: 'Видео' }).check();
  await page.locator('input[type=file][accept="video/*"]').setInputFiles(longFixture);
  const fileRow = page.locator('.sound-row', { has: page.locator('input[type=file][accept="video/*"]') });
  await expect(fileRow.locator('.sound-file')).toHaveText('long');
  await expect.poll(() => page.locator('.video-source').evaluate((video) => video.readyState)).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Играть', exact: true }).click();
  await expect(page.locator('.next-scene')).toBeVisible({ timeout: 15_000 });
}

test('splits a local video into parts, streams them into a folder and keeps source audio', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    window.__saved = {};
    window.showDirectoryPicker = async () => ({
      name: 'exports',
      async getFileHandle(name) {
        return {
          async createWritable() {
            const chunks = [];
            return new WritableStream({
              write(chunk) { chunks.push(chunk); },
              close() { window.__saved[name] = new Blob(chunks, { type: 'video/mp4' }); },
            });
          },
        };
      },
      async removeEntry(name) { delete window.__saved[name]; },
    });
  });
  const fileRow = await openVideoTab(page);
  const canvas = page.locator('.scene-frame');
  const before = await canvas.evaluate((element) => element.toDataURL());

  await page.locator('input[type=file][accept="video/*"]').setInputFiles({
    name: 'ИГРАЮТСЯ СБЕЖАТЬ ИЗ ТЮРЬМЫ.mp4', mimeType: 'video/mp4', buffer: await readFile(fixture),
  });
  await expect(fileRow.locator('.sound-file')).toHaveText('ИГРАЮТСЯ СБЕЖАТЬ ИЗ ТЮРЬМЫ');
  await expect(page.locator('.video-source')).toHaveCount(1);
  await expect.poll(() => page.locator('.video-source').evaluate((video) => video.readyState)).toBeGreaterThan(1);
  await expect.poll(() => canvas.evaluate((element) => element.toDataURL())).not.toBe(before);
  await expect(page.locator('.video-parts-info')).toHaveText('Частей: 1 · примерно по 2.0 с.');
  const soundToggle = page.getByRole('button', { name: 'Звук видео: вкл' });
  await expect(soundToggle).toHaveAttribute('aria-pressed', 'true');

  const parts = page.locator('.video-parts-input');
  await parts.fill('2');
  await parts.press('Enter');
  await expect(page.locator('.video-parts-info')).toHaveText('Частей: 2 · примерно по 1.0 с.');
  await page.getByRole('radio', { name: 'Продолжать симуляцию' }).check();
  // A long video title must ellipsize inside the file row instead of stretching the inspector grid.
  await expect.poll(() => page.evaluate(() => {
    const inspector = document.querySelector('.inspector').getBoundingClientRect();
    const overflowing = [...document.querySelectorAll('.inspector *')].filter((element) => element.getBoundingClientRect().right > inspector.right + 1).length;
    return { overflowing, scrollWidth: document.documentElement.scrollWidth };
  })).toEqual({ overflowing: 0, scrollWidth: 1440 });

  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Частей: 2 · примерно по 1.0 с.');
  await expect(dialog).toContainText('Продолжать симуляцию');
  await dialog.getByRole('button', { name: 'Сформировать MP4' }).click();
  await expect(dialog.locator('.notice.result')).toContainText('Сохранено файлов: 2 → exports', { timeout: 90_000 });

  const saved = await page.evaluate(async () => {
    const out = {};
    for (const [name, blob] of Object.entries(window.__saved)) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      out[name] = btoa(binary);
    }
    return out;
  });
  expect(Object.keys(saved).sort()).toEqual(['ИГРАЮТСЯ-СБЕЖАТЬ-ИЗ-ТЮРЬМЫ-part-1.mp4', 'ИГРАЮТСЯ-СБЕЖАТЬ-ИЗ-ТЮРЬМЫ-part-2.mp4']);
  const dir = await mkdtemp(join(tmpdir(), 'studio-e2e-'));
  for (const [name, data] of Object.entries(saved)) {
    const path = join(dir, name);
    await writeFile(path, Buffer.from(data, 'base64'));
    const { streams, format } = probe(path);
    expect(format.format_name.split(',')).toContain('mp4');
    const video = streams.find((stream) => stream.codec_type === 'video');
    const audio = streams.find((stream) => stream.codec_type === 'audio');
    expect(video).toMatchObject({ codec_name: 'h264', codec_tag_string: 'avc1', width: 720, height: 1280, avg_frame_rate: '30/1', nb_read_frames: '30' });
    expect(Number(video.duration)).toBe(1);
    expect(audio).toMatchObject({ codec_name: 'aac' });
    expect(Number(audio.duration)).toBeGreaterThan(0.9);
    expect(Number(audio.duration)).toBeLessThan(1.2);
  }
});

test('falls back to MP4 download links without the File System Access API and exports a composited PNG', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true });
  });
  const fileRow = await openVideoTab(page);
  await page.locator('input[type=file][accept="video/*"]').setInputFiles(fixture);
  await expect(fileRow.locator('.sound-file')).toHaveText('video');
  const parts = page.locator('.video-parts-input');
  await parts.fill('2');
  await parts.press('Enter');

  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Сформировать MP4' }).click();
  await expect(dialog.locator('.export-files a')).toHaveCount(2, { timeout: 90_000 });
  const links = dialog.locator('.export-files a');
  await expect(links.nth(0)).toHaveAttribute('download', 'video-part-1.mp4');
  await expect(links.nth(1)).toHaveAttribute('download', 'video-part-2.mp4');
  await expect(dialog.locator('.notice.result')).toHaveText('Файл готов к скачиванию.');

  const downloaded = page.waitForEvent('download');
  await links.nth(0).click();
  const mp4 = await downloaded;
  expect(mp4.suggestedFilename()).toBe('video-part-1.mp4');
  const buffer = await readFile(await mp4.path());
  expect(buffer.byteLength).toBeGreaterThan(10_000);
  expect(probe(await mp4.path()).streams.map((stream) => stream.codec_name)).toEqual(['h264', 'aac']);

  await dialog.getByRole('button', { name: 'PNG', exact: true }).click();
  await dialog.getByRole('button', { name: 'Сформировать PNG' }).click();
  await expect(dialog.getByRole('link', { name: 'Скачать PNG' })).toHaveAttribute('download', 'ring-escape-42017.png');
  const pngDownload = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать PNG' }).click();
  const png = await pngDownload;
  const pngBytes = await readFile(await png.path());
  expect(pngBytes.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  expect(pngBytes.byteLength).toBeGreaterThan(2000);
});

test('offers a random next scene when the preset finishes before the video ends', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareShortRound(page);
  const prompt = page.locator('.next-scene');
  await expect(prompt).toContainText('Сцена закончилась, а видео ещё идёт');
  const video = page.locator('.video-source');
  await expect(video).toHaveJSProperty('paused', false);
  const before = await video.evaluate((element) => element.currentTime);
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeGreaterThan(before + 0.2);

  await prompt.getByRole('button', { name: 'Случайная сцена' }).click();
  await expect(prompt).toHaveCount(0);
  await expect(video).toHaveJSProperty('paused', false);
  const after = await video.evaluate((element) => element.currentTime);
  expect(after).toBeGreaterThanOrEqual(before);
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeGreaterThan(after + 0.2);
  const telemetry = await page.locator('.telemetry').textContent();
  expect(Number(telemetry.match(/\/\s*(\d+)/)[1])).toBeGreaterThan(1);
});

test('manual choice pauses the video, keeps its position and resumes after Play with a fresh scene', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareShortRound(page);
  const prompt = page.locator('.next-scene');
  const video = page.locator('.video-source');
  await prompt.getByRole('button', { name: 'Настроить вручную' }).click();
  await expect(video).toHaveJSProperty('paused', true);
  await expect(prompt).toBeVisible();
  const pausedAt = await video.evaluate((element) => element.currentTime);
  expect(pausedAt).toBeGreaterThan(0.2);
  await page.waitForTimeout(250);
  expect(await video.evaluate((element) => element.currentTime)).toBe(pausedAt);

  await page.getByRole('button', { name: 'Играть', exact: true }).click();
  await expect(prompt).toHaveCount(0);
  await expect(video).toHaveJSProperty('paused', false);
  expect(await video.evaluate((element) => element.currentTime)).toBeGreaterThanOrEqual(pausedAt - 0.02);
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeGreaterThan(pausedAt + 0.2);
});
