// Pattern effects, checked tick by tick through a probe device that logs
// what the engine asks of it instead of making sound. The probe is also the
// shortest complete device (docs/devices.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerDevice } from '../src/devices/index.js';
import { Engine } from '../src/engine/engine.js';
import { createSong, patternFromText, MAX_VOLUME } from '../src/engine/song.js';

class ProbeDevice {
  constructor() { this.log = []; }
  configure() {}
  noteOn(_inst, pitch) { this.log.push(['on', pitch]); }
  noteOff() { this.log.push(['off']); }
  command(letter, param) { this.log.push(['cmd', letter, param]); }
  tick(pitch) { this.log.push(['tick', pitch]); }
  render(buffer, n) { buffer.fill(0, 0, n); }
}
registerDevice({
  api: 1,
  id: 'probe',
  name: 'Probe',
  tag: 'PRB',
  createInstrument: () => ({}),
  commands: { P: { name: 'p', describe: String }, R: { name: 'r', describe: String } },
  create: () => new ProbeDevice(),
});

const SR = 48000;

// Plays `cells` (one per row) on one probe track at speed `speed` for
// `rows` rows; returns the engine and a per-tick record.
function run(cells, { speed = 4, rows = cells.length } = {}) {
  const song = createSong(1);
  song.instruments[0].device = 'probe';
  song.speed = speed;
  song.patterns = [patternFromText([cells], Math.max(rows, cells.length))];
  song.orders = [0];
  const engine = new Engine(SR);
  engine.setSong(song);
  engine.play();
  const ch = engine.channels[0];
  const ticks = [];
  // The probe exists once the first note has asked for it.
  const log = () => (ch.devices.probe ? ch.devices.probe.log : []);
  for (let i = 0; i < rows * speed; i++) {
    engine.clockTick();
    const last = log().filter((e) => e[0] === 'tick').pop();
    ticks.push({ pitch: last ? last[1] : null, volume: ch.volume });
  }
  return { engine, ch, ticks, log: log() };
}

const pitches = (r) => r.ticks.map((t) => +t.pitch.toFixed(4));

test('0xy arpeggio cycles note, +x, +y', () => {
  const r = run(['C-4 01 .. 047'], { speed: 6, rows: 1 });
  assert.deepEqual(pitches(r), [60, 64, 67, 60, 64, 67]);
});

test('1xx / 2xx slide in sixteenths of a semitone after tick 0', () => {
  assert.deepEqual(pitches(run(['C-4 01 .. 110'])), [60, 61, 62, 63]);
  assert.deepEqual(pitches(run(['C-4 01 .. 208'])), [60, 59.5, 59, 58.5]);
});

test('1xx with 00 reuses the last speed', () => {
  assert.deepEqual(pitches(run(['C-4 01 .. 110', '... .. .. 100'])), [60, 61, 62, 63, 63, 64, 65, 66]);
});

test('3xx glides to the new note without re-striking and stops there', () => {
  const r = run(['C-4 01', 'D-4 .. .. 310', '... .. .. 300', '... .. .. 300']);
  assert.deepEqual(pitches(r).slice(4), [60, 61, 62, 62, 62, 62, 62, 62, 62, 62, 62, 62]);
  assert.equal(r.log.filter((e) => e[0] === 'on').length, 1);
});

test('4xy vibrato swings around the note and leaves it unchanged', () => {
  const r = run(['C-4 01 .. 4F8', '... .. .. 400'], { speed: 8 });
  const p = pitches(r);
  assert.ok(Math.max(...p) > 60.9 && Math.min(...p) < 59.1, p.join(' '));
  assert.equal(r.ch.pitch, 60);
});

test('Axy slides volume, Cxx sets it, volume column wins over instrument', () => {
  assert.deepEqual(run(['C-4 01 .. A02']).ticks.map((t) => t.volume), [64, 62, 60, 58]);
  assert.deepEqual(run(['C-4 01 20 A20']).ticks.map((t) => t.volume), [32, 34, 36, 38]);
  assert.equal(run(['C-4 01 .. C70']).ch.volume, MAX_VOLUME);
  assert.equal(run(['C-4 01 .. C10']).ch.volume, 0x10);
});

test('E1x / E2x fine slides once per row', () => {
  assert.deepEqual(pitches(run(['C-4 01 .. E18'])), [60.5, 60.5, 60.5, 60.5]);
  assert.deepEqual(pitches(run(['C-4 01 .. E24'])), [59.75, 59.75, 59.75, 59.75]);
});

test('EAx / EBx fine volume slides', () => {
  assert.equal(run(['C-4 01 20 EA4']).ch.volume, 0x24);
  assert.equal(run(['C-4 01 20 EB4']).ch.volume, 0x1c);
});

test('E9x re-strikes every x ticks', () => {
  const r = run(['C-4 01 .. E92'], { speed: 6, rows: 1 });
  assert.equal(r.log.filter((e) => e[0] === 'on').length, 3);
});

test('ECx and Kxx release on tick x', () => {
  for (const fx of ['EC2', 'K02']) {
    const r = run([`C-4 01 .. ${fx}`]);
    const offAt = r.log.findIndex((e) => e[0] === 'off');
    assert.equal(r.log.slice(0, offAt).filter((e) => e[0] === 'tick').length, 2, fx);
  }
});

test('EDx delays the note to tick x', () => {
  const r = run(['C-4 01', 'G-4 01 .. ED2']);
  const ons = [];
  let tick = 0;
  for (const e of r.log) {
    if (e[0] === 'tick') tick++;
    if (e[0] === 'on') ons.push([tick, e[1]]);
  }
  assert.deepEqual(ons, [[0, 60], [6, 67]]);
});

test('note off and 8xx pan', () => {
  const r = run(['C-4 01', '=== .. .. 800']);
  assert.ok(r.log.some((e) => e[0] === 'off'));
  assert.equal(r.ch.pan, -1);
  assert.equal(run(['... .. .. 8FF']).ch.pan, 1);
});

test('device commands G-Z go to the device with their parameter', () => {
  const r = run(['C-4 01 .. P80', '... .. .. R1F']);
  assert.deepEqual(r.log.filter((e) => e[0] === 'cmd'), [['cmd', 'P', 0x80], ['cmd', 'R', 0x1f]]);
});
