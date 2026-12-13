// Envelopes: the curve, the edits, and the engine playing them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSong, patternFromText, migrateSong } from '../src/engine/song.js';
import { Engine } from '../src/engine/engine.js';
import { envelopeAt, envelopeValue, setPoint, removePoint, shiftEnvelopes } from '../src/engine/envelopes.js';
import { applyText } from '../src/text/parse.js';
import { songToText } from '../src/text/write.js';

const SR = 48000;
const env = (fields) => ({ track: 0, name: 'Volume', path: ['tracks', 0, 'volume'], min: 0, max: 1.5, step: 0.01, curve: 'linear', points: [], ...fields });

test('a line between points, flat outside them, held in step mode', () => {
  const e = env({ points: [[4, 0], [8, 1]] });
  assert.equal(envelopeAt(env(), 3), null);
  assert.equal(envelopeAt(e, 0), 0);
  assert.equal(envelopeAt(e, 6), 0.5);
  assert.equal(envelopeAt(e, 20), 1);
  assert.equal(envelopeValue(e, 6), 0.75);
  assert.equal(envelopeAt({ ...e, curve: 'step' }, 7.9), 0);
  assert.equal(envelopeValue(env({ min: 0, max: 8, step: 1, points: [[0, 0.4]] }), 0), 3);
});

test('points stay in row order, one per row', () => {
  const e = env();
  setPoint(e, 8, 1);
  setPoint(e, 2, 0.5);
  assert.equal(setPoint(e, 8, 2), 1);
  assert.deepEqual(e.points, [[2, 0.5], [8, 1]]);
  removePoint(e, 0);
  assert.deepEqual(e.points, [[8, 1]]);
});

function songWithEnvelope(points) {
  const song = createSong(1);
  song.speed = 6;
  song.patterns = [patternFromText([['C-4 01', ...new Array(15).fill('')]], 16)];
  song.patterns[0].envelopes = [env({ points })];
  return song;
}

function level(song, rows) {
  const engine = new Engine(SR);
  engine.setSong(song);
  engine.play({ pattern: 0 });
  const n = Math.round(engine.tickSamples * song.speed);
  const out = [];
  for (let r = 0; r < rows; r++) {
    const l = new Float32Array(n);
    engine.render(l, new Float32Array(n), n);
    out.push(Math.sqrt(l.reduce((a, b) => a + b * b, 0) / n));
  }
  return { engine, out };
}

test('the engine follows the envelope while it plays and puts the value back', () => {
  const song = songWithEnvelope([[0, 0.6], [8, 0]]);
  const { engine, out } = level(song, 12);
  assert.ok(out[1] > 0.01, 'sounds at the start');
  assert.ok(out[4] < out[1] * 0.8, 'fades');
  assert.ok(out[10] < out[1] * 0.02, 'silent after the last point');
  assert.equal(engine.song.tracks[0].volume, 0);
  engine.stop();
  assert.equal(engine.song.tracks[0].volume, 1);
  // Without points nothing is touched.
  const still = level(songWithEnvelope([]), 4);
  assert.equal(still.engine.song.tracks[0].volume, 1);
});

test('envelopes follow tracks and instruments that move, and go with the ones removed', () => {
  const song = createSong(3);
  song.patterns[0].envelopes = [
    env({ track: 0 }),
    env({ track: 2, path: ['tracks', 2, 'pan'] }),
    env({ track: 2, path: ['instruments', 1, 'x'] }),
  ];
  shiftEnvelopes(song, 'tracks', 0);
  assert.deepEqual(song.patterns[0].envelopes.map((e) => [e.track, ...e.path]), [[1, 'tracks', 1, 'pan'], [1, 'instruments', 1, 'x']]);
  shiftEnvelopes(song, 'instruments', 0);
  assert.deepEqual(song.patterns[0].envelopes[1].path, ['instruments', 0, 'x']);
  shiftEnvelopes(song, 'instruments', 0);
  assert.equal(song.patterns[0].envelopes.length, 1);
});

test('a song from a file loses envelopes that name nothing, and bad points', () => {
  const song = songWithEnvelope([[20, 1], [4, 2], [4, 0.5], [1, 0.25]]);
  song.patterns[0].envelopes.push(env({ path: ['tracks', 7, 'volume'] }), env({ path: ['title'] }));
  const out = migrateSong(JSON.parse(JSON.stringify(song)));
  assert.equal(out.patterns[0].envelopes.length, 1);
  assert.deepEqual(out.patterns[0].envelopes[0].points, [[1, 0.25], [4, 1]]);
});

test('editing the pattern as text keeps its envelopes', () => {
  const song = songWithEnvelope([[0, 1], [12, 0]]);
  const { song: out } = applyText(song, songToText(song).replace('C4', 'D4'));
  assert.ok(out, 'the text applies');
  assert.deepEqual(out.patterns[0].envelopes, song.patterns[0].envelopes);
});
