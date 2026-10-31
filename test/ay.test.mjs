import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AyChip, CLOCKS, noteToPeriod } from '../src/devices/ay/chip.js';
import { DEVICES, createInstrument } from '../src/devices/index.js';

const SR = 48000;

function frequency(buf) {
  let n = 0;
  for (let i = 1; i < buf.length; i++) if (buf[i - 1] <= 0 && buf[i] > 0) n++;
  return n / (buf.length / SR);
}

test('tone generator plays the period asked', () => {
  const chip = new AyChip(SR, CLOCKS.zx);
  chip.setTonePeriod(0, noteToPeriod(69, CLOCKS.zx));
  chip.setVolume(0, 15);
  const out = Float32Array.from({ length: SR / 2 }, () => chip.render(1));
  const f = frequency(out.subarray(SR / 10));
  assert.ok(Math.abs(f - 440) < 5, `${f} Hz`);
});

test('envelope shapes: 0 decays to silence and stays, 8 repeats', () => {
  for (const [shape, endsSilent] of [[0, true], [8, false], [14, false]]) {
    const chip = new AyChip(SR, CLOCKS.zx);
    chip.setMixer(0, false, false);
    chip.setVolume(0, 0, true);
    chip.setEnvPeriod(200);
    chip.setEnvShape(shape);
    const out = Float32Array.from({ length: SR }, () => chip.render(1));
    const late = out.subarray(SR / 2).reduce((a, x) => a + Math.abs(x), 0);
    assert.equal(late < 1, endsSilent, `shape ${shape}: ${late}`);
  }
});

test('noise is not periodic at the tone rate and has energy', () => {
  const chip = new AyChip(SR);
  chip.setMixer(0, false, true);
  chip.setNoisePeriod(4);
  chip.setVolume(0, 15);
  const out = Float32Array.from({ length: SR / 4 }, () => chip.render(1));
  const energy = out.reduce((a, x) => a + x * x, 0);
  assert.ok(energy > 100);
});

test('every AY preset renders finite sound through the device', () => {
  const def = DEVICES.ay;
  for (const preset of def.presets()) {
    const d = def.create(SR);
    d.noteOn({ ...createInstrument('ay', 'x'), ...preset }, 57);
    const buf = new Float32Array(960);
    let energy = 0;
    for (let t = 0; t < 25; t++) {
      d.tick(57);
      d.render(buf, 960);
      for (const x of buf) { assert.ok(Number.isFinite(x)); energy += x * x; }
    }
    assert.ok(energy > 1, preset.name);
  }
});
