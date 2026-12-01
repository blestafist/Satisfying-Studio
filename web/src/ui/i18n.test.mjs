import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults } from '../simulation/preset.ts';
import { presets } from '../simulation/registry.ts';
import { translateField, translateMessage, translatePreset, uiText } from './i18n.ts';

const cyrillic = /[А-Яа-яЁё]/;

test('English translations cover every preset, field, unit, hint, and option without leftover Cyrillic', () => {
  for (const key of Object.keys(uiText.ru)) {
    assert.ok(Object.hasOwn(uiText.en, key), `Missing uiText.en.${key}`);
  }

  for (const preset of presets) {
    const info = translatePreset(preset.id, preset, 'en');
    assert.ok(!cyrillic.test(info.name), `${preset.id} name not translated: ${info.name}`);
    assert.ok(!cyrillic.test(info.description), `${preset.id} description not translated: ${info.description}`);
    assert.ok(!cyrillic.test(info.statusLabel), `${preset.id} statusLabel not translated: ${info.statusLabel}`);

    for (const [key, field] of Object.entries(preset.schema)) {
      assert.ok(field.hint && field.hint.trim().length > 0, `${preset.id}.${key} missing hint`);
      const en = translateField(preset.id, key, field, 'en');
      assert.ok(!cyrillic.test(en.label), `${preset.id}.${key} label not translated: ${en.label}`);
      assert.ok(!cyrillic.test(en.group), `${preset.id}.${key} group not translated: ${en.group}`);
      assert.ok(en.hint && !cyrillic.test(en.hint), `${preset.id}.${key} hint not translated: ${en.hint}`);
      if (en.kind === 'number' && en.unit) assert.ok(!cyrillic.test(en.unit), `${preset.id}.${key} unit not translated: ${en.unit}`);
      if (en.kind === 'choice') {
        for (const [optKey, optLabel] of Object.entries(en.options)) {
          assert.ok(!cyrillic.test(optLabel), `${preset.id}.${key}.${optKey} option not translated: ${optLabel}`);
        }
      }
    }

    const base = defaults(preset.schema);
    const firstKey = Object.keys(preset.schema)[0];
    const invalidMsg = preset.validate({ ...base, [firstKey]: NaN });
    assert.ok(invalidMsg);
    assert.ok(!cyrillic.test(translateMessage(invalidMsg, 'en', preset.id, preset.schema)));
  }

  const ring = presets.find(({ id }) => id === 'ring-escape');
  const base = defaults(ring.schema);
  for (const msg of [
    ring.validate({ ...base, count: 32 }),
    ring.validate({ ...base, count: 1, gap: 15, radius: 17 }),
    ring.validate({ ...base, y: 70 }),
    'Дуги движутся слишком быстро (предел 900 ед./с у края). Уменьшите вращение, орбиту или пульсацию.',
    'Слишком много сегментов: кольца × сегменты не больше 6000.',
    'Слишком много ячеек (25000, предел 20000). Увеличьте шаг или уменьшите поле.',
    'Победил шарик №3.',
    'Шариков не осталось. Пик — 42.',
  ]) {
    assert.ok(msg);
    assert.ok(!cyrillic.test(translateMessage(msg, 'en')), `Unresolved translation: ${msg}`);
  }
});

test('every preset has essential simple-mode fields in both Physics and Appearance', () => {
  for (const preset of presets) {
    const entries = Object.entries(preset.schema);
    const simpleReset = entries.filter(([, f]) => f.mode === 'reset' && !f.advanced);
    const simpleLive = entries.filter(([, f]) => f.mode === 'live' && !f.advanced);
    const expertReset = entries.filter(([, f]) => f.mode === 'reset');
    assert.ok(simpleReset.length >= 4 && simpleReset.length < expertReset.length, `${preset.id} simple reset count: ${simpleReset.length}/${expertReset.length}`);
    assert.ok(simpleLive.length >= 3, `${preset.id} simple live count: ${simpleLive.length}`);
  }
});
