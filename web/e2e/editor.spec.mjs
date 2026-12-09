import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { MP4_CODECS, MP4_PROFILE } from '../src/media/profile.ts';

test.use({ reducedMotion: 'reduce' });

test('edits a paused ring scene and preserves a locked field', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const canvas = page.locator('.scene-frame');
  const frame = () => canvas.evaluate((element) => element.toDataURL());
  await expect(canvas).toBeVisible();
  const initial = await frame();
  await page.getByRole('button', { name: 'Один шаг' }).click();
  expect(await frame()).not.toBe(initial);
  await page.getByRole('button', { name: 'Сначала' }).click();
  expect(await frame()).toBe(initial);

  const count = page.getByRole('textbox', { name: 'Количество колец' });
  await count.fill('0');
  await count.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Количество колец');
  await expect(count).toHaveValue('30');
  await count.fill('32');
  await count.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Шарику тесно между кольцами');
  await expect(count).toHaveValue('30');
  await count.fill('10');
  await count.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(count).toHaveValue('10');
  await page.getByRole('button', { name: 'Блокировка: Количество колец' }).click();
  await page.getByRole('button', { name: 'Вариация' }).click();
  await expect(count).toHaveValue('10');

  await page.getByRole('button', { name: 'Играть' }).click();
  await expect(page.getByRole('button', { name: 'Пауза' })).toBeVisible();
  await expect.poll(() => page.locator('.telemetry').textContent()).not.toContain('0.00 с');
  await page.getByRole('button', { name: 'Пауза' }).click();
  const time = await page.locator('.telemetry').textContent();
  const physics = page.getByRole('radio', { name: 'Физика' });
  const appearance = page.getByRole('radio', { name: 'Внешний вид' });
  await physics.focus();
  await physics.press('ArrowRight');
  await expect(appearance).toBeChecked();
  await expect(appearance).toBeFocused();
  await expect(count).not.toBeVisible();
  await page.getByLabel('Палитра', { exact: true }).selectOption('mint');
  await expect(page.locator('.telemetry')).toHaveText(time);
  await appearance.focus();
  await appearance.press('ArrowLeft');
  await expect(count).toHaveValue('10');
  expect(errors).toEqual([]);
});

test('keeps canvas and transport visible without page overflow at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await expect(page.locator('.scene-frame')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Играть' })).toBeInViewport();
  await expect(page.getByRole('group', { name: 'Воспроизведение' })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

for (const width of [1280, 360]) {
  test(`explains compatible ring and ball sizes at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    if (width === 360) await page.getByRole('button', { name: 'Настройки', exact: true }).click();

    const inspector = page.getByRole('complementary', { name: 'Инспектор' });
    const count = inspector.getByRole('textbox', { name: 'Количество колец' });
    const countSlider = inspector.getByRole('slider', { name: 'Количество колец' });
    const radius = inspector.getByRole('textbox', { name: 'Радиус шарика' });
    const thickness = inspector.getByRole('textbox', { name: 'Толщина стенки' });
    const set = async (field, value) => { await field.fill(value); await field.press('Enter'); };

    await expect(inspector.getByRole('radio', { name: 'Основные' })).toBeChecked();
    await expect(inspector.getByRole('combobox', { name: 'Кольцо после прохода' })).toHaveValue('remove');
    await expect(countSlider).toHaveAttribute('max', '31');
    await expect(inspector.getByText('Максимум при текущих размерах: 31')).toBeVisible();
    await expect(thickness).not.toBeVisible();

    await set(radius, '4');
    await expect(radius).toHaveValue('3');
    await expect(radius).toHaveAccessibleDescription(/не больше 25/);
    await expect(inspector.getByRole('alert')).toBeVisible();
    await set(count, '25');
    await set(radius, '4');
    await expect(radius).toHaveValue('4');
    await expect(countSlider).toHaveAttribute('max', '25');
    await expect(inspector.getByRole('alert')).toHaveCount(0);

    await inspector.getByRole('radio', { name: 'Расширенные' }).check();
    await set(thickness, '7');
    const layout = inspector.getByRole('radiogroup', { name: 'Расстановка колец' });
    const dense = layout.getByRole('radio', { name: 'Плотный' });
    const spaced = layout.getByRole('radio', { name: 'Обычный' });
    const canvas = page.locator('.scene-frame');
    const frame = () => canvas.evaluate((el) => el.toDataURL());
    const initial = await frame();
    await expect(dense).toBeChecked();
    await dense.focus();
    await dense.press('ArrowRight');
    await expect(spaced).toBeChecked();
    await expect(count).toHaveValue('25');
    await expect(countSlider).toHaveAttribute('max', '32');
    expect(await frame()).not.toBe(initial);
    await spaced.press('ArrowLeft');
    await expect(dense).toBeChecked();
    expect(await frame()).toBe(initial);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('downloads a PNG of the current canvas and returns focus on close', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Один шаг' }).click();
  const canvas = page.locator('.scene-frame');
  const source = await canvas.evaluate((element) => element.toDataURL());
  const exportButton = page.getByRole('button', { name: 'Экспорт', exact: true });
  await exportButton.click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт' });
  await dialog.getByRole('button', { name: 'PNG', exact: true }).click();
  await dialog.getByRole('button', { name: 'Сформировать PNG' }).click();
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать PNG' }).click();
  const png = await downloaded;
  expect(png.suggestedFilename()).toBe('ring-escape-42017.png');
  const exported = (await readFile(await png.path())).toString('base64');
  const sameFrame = await page.evaluate(async ([sourceUrl, file]) => {
    async function pixels(url) {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (image.width !== 720 || image.height !== 1280) throw new Error('Unexpected PNG dimensions');
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const [a, b] = await Promise.all([pixels(sourceUrl), pixels(`data:image/png;base64,${file}`)]);
    return a.every((channel, index) => channel === b[index]);
  }, [source, exported]);
  expect(sameFrame).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(exportButton).toBeFocused();
});

test('exports actual H.264 from the start without changing the preview', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Один шаг' }).click();
  const frame = () => page.locator('.scene-frame').evaluate((element) => element.toDataURL());
  const before = await frame();
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const duration = dialog.getByRole('textbox', { name: 'Длительность, с' });
  await duration.fill('0');
  const submit = dialog.getByRole('button', { name: 'Сформировать MP4' });
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('от 1 до 15');
  await duration.fill('15');
  await submit.click();
  await dialog.getByRole('button', { name: 'Отменить' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Экспорт отменён.');
  await expect(dialog.getByRole('link', { name: 'Скачать MP4' })).toHaveCount(0);
  await duration.fill('10');
  await submit.click();
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать MP4' }).click();
  const mp4 = await downloaded;
  expect(mp4.suggestedFilename()).toBe('ring-escape-42017.mp4');
  const { streams, format } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_format', '-show_streams', '-of', 'json', await mp4.path(),
  ], { encoding: 'utf8' }));
  expect(format.format_name.split(',')).toContain('mp4');
  expect(streams).toHaveLength(1);
  expect(streams[0]).toMatchObject({ codec_name: 'h264', width: 720, height: 1280, avg_frame_rate: '30/1', nb_read_frames: '300' });
  expect(Number(format.duration)).toBe(10);
  expect(await frame()).toBe(before);
});

test('exports exact custom video dimensions at light quality and retries unavailable profiles', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() => {
    const check = VideoEncoder.isConfigSupported.bind(VideoEncoder);
    VideoEncoder.isConfigSupported = (config) => config.width === 1280
      ? Promise.resolve({ config, supported: false }) : check(config);
    const configure = VideoEncoder.prototype.configure;
    globalThis.videoConfigs = [];
    VideoEncoder.prototype.configure = function (config) {
      globalThis.videoConfigs.push({ width: config.width, height: config.height, bitrate: config.bitrate });
      return configure.call(this, config);
    };
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const ratio = dialog.getByRole('combobox', { name: 'Соотношение сторон' });
  const width = dialog.getByRole('textbox', { name: 'Ширина, px' });
  const height = dialog.getByRole('textbox', { name: 'Высота, px' });
  const submit = dialog.getByRole('button', { name: 'Сформировать MP4' });
  await ratio.selectOption('16:9');
  await expect(width).toHaveValue('1280');
  await expect(height).toHaveValue('720');
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('недоступен H.264');
  await expect(submit).toBeDisabled();
  await width.fill('1401');
  await expect(ratio).toHaveValue('custom');
  await expect(dialog.getByRole('alert')).toContainText('должны быть чётными');
  await expect(submit).toBeDisabled();
  await width.fill('1400');
  await height.fill('800');
  await expect(submit).toBeEnabled();
  await expect(dialog.getByRole('img', { name: 'Первый кадр ролика' })).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Качество видео' }).selectOption('light');
  await dialog.getByRole('textbox', { name: 'Длительность, с' }).fill('1');
  await submit.click();
  const downloadLink = dialog.getByRole('link', { name: 'Скачать MP4' });
  const downloaded = page.waitForEvent('download');
  await downloadLink.click();
  const file = await downloaded;
  const { streams } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', await file.path(),
  ], { encoding: 'utf8' }));
  expect(streams).toHaveLength(1);
  expect(streams[0]).toMatchObject({ codec_name: 'h264', width: 1400, height: 800, avg_frame_rate: '30/1', nb_read_frames: '30' });
  const configs = await page.evaluate(() => globalThis.videoConfigs);
  expect(configs.length).toBeGreaterThanOrEqual(2); // Support probe and actual export.
  for (const config of configs) expect(config).toEqual({ width: 1400, height: 800, bitrate: 2_000_000 });
  const bounds = await downloadLink.evaluate(async (link) => {
    const video = document.createElement('video');
    video.muted = true;
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error('Could not decode the exported first frame.'));
      video.src = link.href;
    });
    // Chromium can fire loadeddata before the paused, detached video can be drawn.
    await new Promise((resolve) => {
      video.onseeked = resolve;
      video.currentTime = 0.01; // Still inside frame zero at 30 fps.
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    const { width, height } = canvas;
    const { data } = ctx.getImageData(0, 0, width, height);
    let left = width, right = 0, top = height, bottom = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4] < 100) continue; // Ignore the dark background and compression near it.
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { left, right, top, bottom };
  });
  // The full 9:16 composition fits in a 450 × 800 area centered in a 1400 × 800 file.
  expect(bounds.left).toBeGreaterThanOrEqual(475);
  expect(bounds.right).toBeLessThan(925);
  expect(bounds.right - bounds.left).toBeGreaterThan(350);
  expect(bounds.bottom - bounds.top).toBeGreaterThan(350);
});

test('discloses missing H.264 without offering a mislabeled download', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'VideoEncoder', { value: undefined }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Сформировать MP4' });
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('недоступен H.264');
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('link')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'PNG', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Сформировать PNG' })).toBeEnabled();
});

test('reports an unavailable H.265 encoder independently of H.264', async ({ page }) => {
  await page.addInitScript(() => {
    const check = VideoEncoder.isConfigSupported.bind(VideoEncoder);
    VideoEncoder.isConfigSupported = (config) => config.codec.startsWith('hvc1.')
      ? Promise.resolve({ config, supported: false })
      : check(config);
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const hevc = dialog.getByRole('button', { name: 'MP4 · H.265' });
  const avc = dialog.getByRole('button', { name: 'MP4 · H.264' });
  const submit = dialog.getByRole('button', { name: 'Сформировать MP4' });
  await expect(avc).toHaveAttribute('aria-pressed', 'true');
  await hevc.click();
  await submit.click();
  await expect(dialog.getByRole('alert')).toContainText('недоступен H.265');
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole('link')).toHaveCount(0);
  await avc.click();
  await expect(submit).toBeEnabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test('downloads a real H.265 MP4 when the browser supports HEVC encoding', async ({ page }) => {
  await page.goto('/');
  const { width, height, fps, bitrate } = MP4_PROFILE;
  const supported = await page.evaluate(async (config) => {
    if (typeof VideoEncoder === 'undefined') return false;
    return (await VideoEncoder.isConfigSupported(config)).supported;
  }, { codec: MP4_CODECS.hevc.fullCodecString, width, height, framerate: fps, bitrate, latencyMode: 'quality' });
  test.skip(!supported, 'WebCodecs HEVC encoder unavailable');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'MP4 · H.265' }).click();
  await dialog.getByRole('textbox', { name: 'Длительность, с' }).fill('1');
  await dialog.getByRole('button', { name: 'Сформировать MP4' }).click();
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать MP4' }).click();
  const mp4 = await downloaded;
  expect(mp4.suggestedFilename()).toBe('ring-escape-42017-h265.mp4');
  const { streams, format } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_format', '-show_streams', '-of', 'json', await mp4.path(),
  ], { encoding: 'utf8' }));
  expect(format.format_name.split(',')).toContain('mp4');
  expect(streams).toHaveLength(1);
  expect(streams[0]).toMatchObject({ codec_name: 'hevc', codec_tag_string: 'hvc1', width, height, avg_frame_rate: `${fps}/1`, nb_read_frames: `${fps}` });
  expect(Number(format.duration)).toBe(1);
});

test('exports Ring Escape with live neon lighting at the verified H.264 profile', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByText('Неоновые кольца', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Один шаг' }).click();
  const time = await page.locator('.telemetry').textContent();
  const canvas = page.locator('.scene-frame');
  const initial = await canvas.evaluate((el) => el.toDataURL());
  await page.getByRole('radio', { name: 'Внешний вид' }).check();
  await page.getByRole('radiogroup', { name: 'Оформление колец' }).getByRole('radio', { name: 'Неон' }).check();
  await expect(page.getByRole('combobox', { name: 'Неоновая палитра' })).toBeVisible();
  await expect(page.locator('.telemetry')).toHaveText(time);
  expect(await canvas.evaluate((el) => el.toDataURL())).not.toBe(initial);
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Длительность, с' }).fill('2');
  await dialog.getByRole('button', { name: 'Сформировать MP4' }).click();
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Скачать MP4' }).click();
  const mp4 = await downloaded;
  expect(mp4.suggestedFilename()).toBe('ring-escape-42017.mp4');
  const { streams, format } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-count_frames', '-show_format', '-show_streams', '-of', 'json', await mp4.path(),
  ], { encoding: 'utf8' }));
  expect(format.format_name.split(',')).toContain('mp4');
  expect(streams).toHaveLength(1);
  expect(streams[0]).toMatchObject({ codec_name: 'h264', width: 720, height: 1280, avg_frame_rate: '30/1', nb_read_frames: '60' });
  expect(Number(format.duration)).toBe(2);
});

test('switches with the keyboard, restores each draft, and exports the active preset', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Воспроизведение' })).toBeInViewport({ ratio: 1 });
  const rings = page.getByRole('radio', { name: 'Побег из колец' });
  const fans = page.getByRole('radio', { name: 'Частицы и веера' });
  const seed = page.getByRole('textbox', { name: 'Seed' });
  await seed.fill('123');
  await seed.press('Enter');
  await page.getByRole('button', { name: 'Блокировка: Количество колец' }).click();
  await rings.focus();
  await rings.press('ArrowRight');
  await expect(fans).toBeChecked();
  await expect(page.getByRole('heading', { name: 'Частицы и веера' })).toBeVisible();
  await expect(seed).toHaveValue('42017');
  await expect(page.locator('.telemetry')).toContainText('Шариков в раунде: 3 / 3');

  const canvas = page.locator('.scene-frame');
  const firstFrame = await canvas.evaluate((element) => element.toDataURL());
  await page.getByRole('button', { name: 'Один шаг' }).click();
  expect(await canvas.evaluate((element) => element.toDataURL())).not.toBe(firstFrame);
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'PNG', exact: true }).click();
  await dialog.getByRole('button', { name: 'Сформировать PNG' }).click();
  await expect(dialog.getByRole('link', { name: 'Скачать PNG' })).toHaveAttribute('download', 'particle-fans-42017.png');
  await page.keyboard.press('Escape');
  await fans.focus();
  await fans.press('ArrowLeft');
  await expect(rings).toBeChecked();
  await expect(seed).toHaveValue('123');
  await expect(page.getByRole('button', { name: 'Блокировка: Количество колец' })).toHaveAttribute('aria-pressed', 'true');
});

test('uses accessible bottom sheets and changes only the UI theme on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const presets = page.getByRole('button', { name: 'Пресеты' });
  await presets.click();
  const picker = page.getByRole('dialog', { name: 'Выбор сцены' });
  await picker.getByText('Частицы и веера').click();
  await expect(picker.getByRole('radio', { name: 'Частицы и веера' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(presets).toBeFocused();
  const settings = page.getByRole('button', { name: 'Настройки', exact: true });
  await settings.click();
  const inspector = page.getByRole('dialog', { name: 'Настройки сцены' });
  await expect(inspector.getByText('Инспектор')).toBeVisible();
  const appearance = inspector.getByRole('radio', { name: 'Внешний вид' });
  await appearance.check();
  await expect(appearance).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await settings.click();
  await expect(appearance).toBeChecked();
  await page.keyboard.press('Escape');

  const canvas = page.locator('.scene-frame');
  const frame = () => canvas.evaluate((element) => element.toDataURL());
  const original = await frame();
  const theme = page.getByRole('combobox', { name: 'Тема интерфейса' });
  await theme.selectOption('light');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(253, 247, 255)');
  expect(await frame()).toBe(original);
  await page.emulateMedia({ colorScheme: 'dark' });
  await theme.selectOption('system');
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(21, 18, 27)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
