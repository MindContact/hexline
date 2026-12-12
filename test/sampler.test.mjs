// The sampler inside Hexline: instruments of two devices on one track, the
// 9xx command through the replayer, the registry's checks. The voice, the
// codec and the device itself are tested in their library (lib/campione).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOP_NONE } from '../lib/campione/src/voice.js';
import { encodeSamples } from '../lib/campione/src/sample-data.js';
import { createInstrument } from '../src/devices/index.js';
import { Engine } from '../src/engine/engine.js';
import { createSong, patternFromText } from '../src/engine/song.js';

const SR = 48000;

// A song with a SID instrument and a sampler instrument on one track.
function mixedSong(cells) {
  const song = createSong(1);
  const ramp = new Float32Array(44100).map((_, i) => (i % 100) / 100 - 0.5);
  song.instruments.push({
    ...createInstrument('sampler', 'Ramp'),
    sample: { id: 'ramp', name: 'ramp', rate: 44100, data: encodeSamples(ramp), loopMode: LOOP_NONE, loopStart: 0, loopEnd: 0 },
  });
  song.speed = 2;
  song.patterns = [patternFromText([cells], cells.length)];
  song.orders = [0];
  return song;
}

test('one track plays SID and sampler instruments and lets the old one ring', () => {
  const engine = new Engine(SR);
  engine.setSong(mixedSong(['C-4 01', 'C-4 05', '===']));
  engine.play();
  const ch = engine.channels[0];
  const buf = new Float32Array(SR);
  engine.render(buf, buf.slice(), Math.round(engine.tickSamples * 1.5));
  assert.ok(ch.devices.sid && !ch.devices.sampler, 'sampler made only when needed');
  engine.render(buf, buf.slice(), Math.round(engine.tickSamples * 2));
  assert.ok(ch.devices.sampler, 'sampler made on its first note');
  assert.equal(ch.device, ch.devices.sampler);
  assert.equal(ch.devices.sid.chip.gate(0), false, 'SID note released on the switch');
});

test('9xx starts the sample further in', () => {
  const engine = new Engine(SR);
  engine.setSong(mixedSong(['C-4 05 .. 902']));
  engine.play();
  engine.clockTick();
  assert.ok(Math.abs(engine.channels[0].devices.sampler.voice.head.pos - 512) < 2);
});

test('a sampler instrument without a sample stays silent', () => {
  const song = createSong(1);
  song.instruments = [createInstrument('sampler', 'Empty')];
  song.patterns = [patternFromText([['C-4 01']], 4)];
  song.orders = [0];
  const engine = new Engine(SR);
  engine.setSong(song);
  engine.play();
  const l = new Float32Array(4800);
  engine.render(l, new Float32Array(4800), 4800);
  assert.ok(l.every((x) => x === 0));
});

test('the registry refuses devices that break the contract', async () => {
  const { registerDevice } = await import('../src/devices/index.js');
  const base = { api: 1, id: 'x', name: 'X', tag: 'X', createInstrument: () => ({}), create: () => ({}) };
  assert.throws(() => registerDevice({ ...base, api: 2 }), /api/);
  assert.throws(() => registerDevice({ ...base, commands: { A: {} } }), /not free/);
  assert.throws(() => registerDevice({ ...base, commands: { pw: {} } }), /not free/);
});
