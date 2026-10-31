// Send and master effects: each one on its own, then the routing in the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS, createEffect } from '../src/devices/index.js';
import { Engine } from '../src/engine/engine.js';
import { createSong, patternFromText } from '../src/engine/song.js';

const SR = 48000;
const ENV = { bpm: 125, speed: 6, sampleRate: SR };

function run(id, params, input) {
  const fx = EFFECTS[id].create(SR);
  fx.set({ ...createEffect(id).params, ...params }, ENV);
  const l = Float32Array.from(input);
  const r = Float32Array.from(input);
  for (let i = 0; i < l.length; i += 128) fx.process(l.subarray(i, i + 128), r.subarray(i, i + 128), Math.min(128, l.length - i));
  return { l, r };
}

function impulse(seconds) {
  const x = new Float32Array(Math.round(seconds * SR));
  x[0] = 1;
  return x;
}

test('every effect declares sane params and stays finite on noise', () => {
  for (const [id, def] of Object.entries(EFFECTS)) {
    for (const p of def.params) {
      assert.ok(p.id && p.name && p.default !== undefined, `${id}.${p.id}`);
      if (!p.options) assert.ok(p.min <= p.default && p.default <= p.max, `${id}.${p.id} default in range`);
    }
    const noise = Float32Array.from({ length: SR }, () => Math.random() * 2 - 1);
    const { l, r } = run(id, {}, noise);
    for (let i = 0; i < l.length; i++) assert.ok(Number.isFinite(l[i]) && Number.isFinite(r[i]), id);
  }
});

test('delay echoes after the set time, synced to rows', () => {
  const { l } = run('delay', { sync: 0, time: 100, pingpong: 0, tone: 1, feedback: 0 }, impulse(0.3));
  const at = l.findIndex((x, i) => i > 10 && Math.abs(x) > 0.3);
  assert.ok(Math.abs(at - 0.1 * SR) < 4, `echo at ${at}`);
  // 2 rows at speed 6, 125 BPM: 2 * 6 * 20 ms = 240 ms.
  const synced = run('delay', { sync: 1, rows: 2, pingpong: 0, tone: 1, feedback: 0 }, impulse(0.5)).l;
  const at2 = synced.findIndex((x, i) => i > 10 && Math.abs(x) > 0.3);
  assert.ok(Math.abs(at2 - 0.24 * SR) < 4, `synced echo at ${at2}`);
});

test('reverb tail lasts about the decay time', () => {
  const { l } = run('reverb', { decay: 1, predelay: 0 }, impulse(2));
  const rms = (a, b) => Math.sqrt(l.slice(a * SR, b * SR).reduce((s, x) => s + x * x, 0) / ((b - a) * SR));
  const early = rms(0.05, 0.15);
  const late = rms(0.95, 1.05);
  assert.ok(early > 0, 'tail exists');
  const db = 20 * Math.log10(late / early);
  assert.ok(db < -40 && db > -80, `drop after 1 s: ${db.toFixed(1)} dB`);
});

test('limiter keeps peaks under the ceiling', () => {
  const loud = Float32Array.from({ length: SR / 2 }, (_, i) => Math.sin(i / 10) * 3);
  const { l } = run('limiter', { ceiling: -1 }, loud);
  const ceiling = Math.pow(10, -1 / 20);
  assert.ok(Math.max(...l.map(Math.abs)) <= ceiling + 1e-6);
});

test('tracks reach a send bus only through their send amount', () => {
  const song = createSong(1);
  song.patterns = [patternFromText([['C-4 01']], 16)];
  song.orders = [0];
  song.sends = [{ ...createEffect('delay'), params: { ...createEffect('delay').params, sync: 0, time: 50, feedback: 0, pingpong: 0, mix: 1 }, volume: 1 }];
  song.tracks[0].sends = [0];
  const tail = (sendAmount) => {
    song.tracks[0].sends = [sendAmount];
    const e = new Engine(SR);
    e.setSong(structuredClone(song));
    e.play();
    const n = SR / 2;
    const l = new Float32Array(n);
    e.render(l, new Float32Array(n), n);
    e.stop();
    // After stop, only the echo of the last 50 ms can sound.
    const l2 = new Float32Array(SR / 4);
    e.render(l2, new Float32Array(l2.length), l2.length);
    return l2.slice(SR / 50).reduce((s, x) => s + x * x, 0);
  };
  const dry = tail(0);
  const wet = tail(1);
  assert.ok(wet > dry * 10, `send adds the echo: ${dry} vs ${wet}`);
});

test('setValue changes one song value and the effects follow', () => {
  const e = new Engine(SR);
  const song = createSong(1);
  e.setSong(song);
  e.setValue(['sends', 1, 'params', 'time'], 123);
  assert.equal(e.song.sends[1].params.time, 123);
  e.setValue(['tracks', 0, 'sends', 0], 0.5);
  assert.equal(e.song.tracks[0].sends[0], 0.5);
  e.setValue(['nope', 3, 'x'], 1);
});

test('panic silences notes and effect tails at once', () => {
  const song = createSong(1);
  song.patterns = [patternFromText([['C-4 01']], 16)];
  song.orders = [0];
  song.tracks[0].sends = [1, 1];
  const e = new Engine(SR);
  e.setSong(song);
  e.play();
  const n = SR / 2;
  e.render(new Float32Array(n), new Float32Array(n), n);
  e.panic();
  const l = new Float32Array(SR / 10);
  e.render(l, new Float32Array(l.length), l.length);
  assert.ok(l.every((x) => x === 0), 'silent after panic');
  assert.equal(e.playing, false);
});
