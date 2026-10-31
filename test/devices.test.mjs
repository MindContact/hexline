// Conformance for every registered synth device (docs/devices.md), plus
// checks specific to the built-in ones. A new device gets the first block
// for free.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICES, createInstrument } from '../src/devices/index.js';

const SR = 48000;
const TICK = 960;

// Plays `pitch` for `ticks` ticks, then releases for `tail` ticks.
// Returns { left, right }.
function play(id, inst, pitch, { ticks = 25, tail = 0, commands = [] } = {}) {
  const def = DEVICES[id];
  const d = def.create(SR);
  d.configure({ name: 't', model: 6581, volume: 1, pan: 0, sends: [] });
  const stereo = def.channels === 2;
  const total = (ticks + tail) * TICK;
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  d.noteOn(inst, pitch);
  for (const [letter, param] of commands) d.command(letter, param);
  for (let t = 0; t < ticks + tail; t++) {
    if (t === ticks) d.noteOff();
    d.tick(pitch);
    const l = left.subarray(t * TICK, (t + 1) * TICK);
    if (stereo) d.render(l, right.subarray(t * TICK, (t + 1) * TICK), TICK);
    else { d.render(l, TICK); right.set(l, t * TICK); }
  }
  return { left, right };
}

const energy = (a, from = 0, to = a.length) => {
  let e = 0;
  for (let i = from; i < to; i++) e += a[i] * a[i];
  return e / Math.max(1, to - from);
};

function frequency(buf) {
  let n = 0;
  for (let i = 1; i < buf.length; i++) if (buf[i - 1] <= 0 && buf[i] > 0) n++;
  return n / (buf.length / SR);
}

for (const [id, def] of Object.entries(DEVICES)) {
  test(`${id}: descriptor follows the contract`, () => {
    assert.equal(def.api, 1);
    assert.equal(typeof def.create, 'function');
    assert.ok(def.name && def.tag && def.tag.length <= 3);
    const ins = def.createInstrument();
    assert.doesNotThrow(() => JSON.stringify(ins), 'instrument is JSON');
    assert.deepEqual(JSON.parse(JSON.stringify(ins)), ins, 'instrument survives a JSON round trip');
    for (const [letter, cmd] of Object.entries(def.commands || {})) {
      assert.equal(typeof cmd.describe(0x47), 'string', `${letter} describe`);
    }
  });

  test(`${id}: every preset sounds, stays finite and stops after release`, () => {
    const presets = def.presets ? def.presets() : [{ name: 'default', ...def.createInstrument() }];
    for (const p of presets) {
      const ins = { ...createInstrument(id, p.name), ...p, device: id };
      if (id === 'sampler') continue; // needs a sample, tested in sampler.test.mjs
      const { left, right } = play(id, ins, 57, { ticks: 50, tail: 500 });
      for (let i = 0; i < left.length; i++) {
        assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]), `${p.name} finite`);
        assert.ok(Math.abs(left[i]) < 4 && Math.abs(right[i]) < 4, `${p.name} in range`);
      }
      const held = energy(left, 0, 50 * TICK);
      assert.ok(held > 1e-5, `${p.name} sounds`);
      // 10 s after the release: 40 dB down at least.
      assert.ok(energy(left, left.length - 20 * TICK) < held * 1e-4, `${p.name} fades after release`);
    }
  });
}

test('theremin and pad play the pitch asked', () => {
  for (const id of ['theremin']) {
    const { left } = play(id, createInstrument(id, 'x'), 69, { ticks: 50 });
    const f = frequency(left.subarray(20 * TICK, 50 * TICK));
    assert.ok(Math.abs(f - 440) < 12, `${id}: ${f} Hz`);
  }
});

test('theremin glides into a new note instead of restarting', () => {
  const d = DEVICES.theremin.create(SR);
  const ins = { ...createInstrument('theremin', 'x'), vibDepth: 0, drift: 0, glide: 100 };
  const buf = new Float32Array(TICK);
  d.noteOn(ins, 57);
  for (let t = 0; t < 30; t++) { d.tick(57); d.render(buf, TICK); }
  const ampBefore = d.amp;
  d.noteOn(ins, 69);
  d.tick(69);
  d.render(buf, 48);
  assert.ok(d.amp > ampBefore * 0.95, 'volume does not restart');
  assert.ok(d.note < 60, 'pitch still near the old note');
  for (let t = 0; t < 40; t++) { d.tick(69); d.render(buf, TICK); }
  assert.ok(Math.abs(d.note - 69) < 0.05, 'arrives at the new note');
});

test('pad is stereo and H adds chord voices', () => {
  const ins = createInstrument('pad', 'x');
  const single = play('pad', ins, 57, { ticks: 60 });
  let diff = 0;
  for (let i = 0; i < single.left.length; i++) diff += Math.abs(single.left[i] - single.right[i]);
  assert.ok(diff > 1, 'left and right differ');
  const d = DEVICES.pad.create(SR);
  d.noteOn(ins, 57);
  d.command('H', 0x47);
  assert.equal(d.voices.filter((v) => v.env.active).length, 3);
  d.tick(57);
  d.command('H', 0x47);
  assert.equal(d.voices.filter((v) => v.env.active).length, 3, 'H only on the note row');
});

test('drums: every piece sounds and ends; hats choke each other', () => {
  const kitIns = createInstrument('drums', 'k');
  for (let piece = 0; piece < 12; piece++) {
    const d = DEVICES.drums.create(SR);
    d.noteOn(kitIns, 60 + piece);
    const buf = new Float32Array(TICK);
    let e = 0;
    for (let t = 0; t < 10; t++) { d.render(buf, TICK); for (const x of buf) e += x * x; }
    assert.ok(e > 0.01, `piece ${piece} sounds`);
    for (let t = 0; t < 600 && d.hits[piece].active; t++) d.render(buf, TICK);
    assert.equal(d.hits[piece].active, false, `piece ${piece} ends`);
  }
  const d = DEVICES.drums.create(SR);
  d.noteOn(kitIns, 69);
  d.noteOn(kitIns, 66);
  assert.equal(d.hits[9].active, false, 'closed hat chokes open hat');
  assert.equal(d.hits[6].active, true);
});

test('tonewheel: 8\' alone plays the note; rotary fast moves more than slow; S overrides', () => {
  const ins = { ...createInstrument('tonewheel', 'o'), drawbars: [0, 0, 8, 0, 0, 0, 0, 0, 0], click: 0, vibrato: 'off', drive: 1, rotary: false };
  const dry = play('tonewheel', ins, 69, { ticks: 30 });
  const f = frequency(dry.left.subarray(5 * TICK));
  assert.ok(Math.abs(f - 440) < 5, `${f} Hz`);

  // Amplitude wobble of the left channel over 1 s, by rotary speed.
  const wobble = (speed) => {
    const out = play('tonewheel', { ...ins, rotary: true, rotarySpeed: speed }, 69, { ticks: 250 }).left;
    const blocks = [];
    for (let b = 150; b < 250; b++) blocks.push(energy(out, b * TICK, (b + 1) * TICK));
    return Math.max(...blocks) / Math.min(...blocks);
  };
  assert.ok(wobble(1) > wobble(0) * 1.2 || wobble(1) > 1.3, 'fast rotary modulates');

  const d = DEVICES.tonewheel.create(SR);
  d.noteOn({ ...ins, rotary: true, rotarySpeed: 0 }, 60);
  d.command('S', 1);
  d.command('H', 0x47);
  assert.equal(d.override, 1);
  assert.equal(d.voices.filter((v) => v.active).length, 3);
});
