import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  createSong, cellText, parseCell, patternFromText, migrateSong, noteName, NOTE_OFF, EMPTY,
} from '../src/engine/song.js';
import { Engine } from '../src/engine/engine.js';
import { demoSong } from '../src/engine/demo.js';
import { renderSong, encodeWav } from '../src/engine/wav.js';

const SR = 48000;

function rowsVisited(song, rows, play = {}) {
  const engine = new Engine(SR);
  engine.setSong(song);
  const seen = [];
  engine.onRow = (order, pattern, row) => seen.push(`${order}:${pattern}:${row}`);
  engine.play(play);
  const buf = new Float32Array(SR);
  while (seen.length < rows) engine.render(buf, new Float32Array(SR), 1024);
  return seen.slice(0, rows);
}

function songWith(patterns, orders, speed = 1) {
  const song = createSong(1);
  song.patterns = patterns.map((p) => patternFromText([p], 4));
  song.orders = orders;
  song.speed = speed;
  return song;
}

test('cell text round-trips', () => {
  for (const text of ['C-4 01 40 A0F', '... .. .. ...', 'G#7 FF .. K10', '=== .. 00 ...']) {
    assert.equal(cellText(parseCell(text)), text);
  }
  assert.deepEqual(parseCell(''), [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
  assert.equal(parseCell('===')[0], NOTE_OFF);
  assert.equal(noteName(48), 'C-4');
  assert.throws(() => parseCell('H-4'));
});

test('migrateSong fills defaults and rejects foreign data', () => {
  const song = migrateSong({
    format: 'hexline', version: 1,
    tracks: [{ name: 'X', device: 'sid' }],
    instruments: [{ name: 'I' }, { name: 'S', device: 'sampler' }],
  });
  assert.equal(song.tracks[0].model, 6581);
  assert.equal(song.tracks[0].device, undefined);
  assert.equal(song.instruments[0].adsr.length, 4);
  assert.equal(song.instruments[1].root, 60);
  assert.equal(song.instruments[1].adsr, undefined);
  assert.throws(() => migrateSong({ format: 'other' }));
  assert.throws(() => migrateSong({ format: 'hexline', version: 99 }));
});

test('rows advance through the order list and wrap to restart', () => {
  const song = songWith([[], []], [0, 1]);
  song.restart = 1;
  assert.deepEqual(rowsVisited(song, 10), [
    '0:0:0', '0:0:1', '0:0:2', '0:0:3', '1:1:0', '1:1:1', '1:1:2', '1:1:3', '1:1:0', '1:1:1',
  ]);
});

test('Bxx jumps and Dxx breaks', () => {
  const song = songWith([['', '... .. .. D02'], ['... .. .. B00']], [0, 1]);
  assert.deepEqual(rowsVisited(song, 5), ['0:0:0', '0:0:1', '1:1:2', '1:1:3', '0:0:0']);
});

test('pattern mode loops one pattern', () => {
  const song = songWith([[], []], [0, 1]);
  assert.deepEqual(rowsVisited(song, 6, { pattern: 1 }), ['0:1:0', '0:1:1', '0:1:2', '0:1:3', '0:1:0', '0:1:1']);
});

test('Fxx sets speed and BPM', () => {
  const engine = new Engine(SR);
  engine.setSong(songWith([['... .. .. F03', '... .. .. F96']], [0]));
  engine.play();
  const buf = new Float32Array(4096);
  engine.render(buf, buf, 10);
  assert.equal(engine.speed, 3);
  while (engine.row < 2) engine.render(buf, buf, 256);
  assert.equal(engine.bpm, 0x96);
  assert.equal(engine.tickSamples, (SR * 5) / (0x96 * 2));
});

test('demo song renders, loops once, stays in range', () => {
  const audio = renderSong(demoSong());
  const seconds = audio.left.length / audio.sampleRate;
  assert.ok(Math.abs(seconds - 4 * 32 * 0.12) < 0.05, `length ${seconds}`);
  let peak = 0;
  let energy = 0;
  for (const x of audio.left) {
    assert.ok(Number.isFinite(x));
    peak = Math.max(peak, Math.abs(x));
    energy += x * x;
  }
  assert.ok(peak > 0.1 && peak <= 1, `peak ${peak}`);
  assert.ok(energy > 0);
});

// If this changes, the engine's sound changed: fine when meant, update the
// hash in the same commit.
test('demo render is stable', () => {
  const wav = encodeWav(renderSong(demoSong(), { seconds: 2 }));
  const hash = createHash('sha256').update(wav).digest('hex').slice(0, 16);
  assert.equal(hash, '8ea367690336c781');
});

test('live notes are polyphonic: one voice per held key', () => {
  const engine = new Engine(SR);
  engine.setSong(demoSong());
  engine.preview(1, 48, 3, 'KeyZ');
  engine.preview(1, 52, 3, 'KeyC');
  engine.preview(1, 55, 3, 'KeyB');
  assert.equal(engine.jam.length, 3);
  assert.ok(engine.jam.every((j) => j.held));
  engine.previewOff(1, 'KeyC');
  assert.deepEqual(engine.jam.map((j) => j.held), [true, false, true]);
  const l = new Float32Array(4800);
  engine.render(l, new Float32Array(4800), 4800);
  assert.ok(l.some((x) => x !== 0));
  // The same key again reuses its voice.
  engine.preview(1, 60, 3, 'KeyZ');
  assert.equal(engine.jam.length, 3);
});
