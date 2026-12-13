// "Pump House" — deep house on the Ottomila synth, 120 BPM, F minor
// (Fm7 Dbmaj7 Ebsus Cm7). The pad and the bass duck under every kick: the
// pumping is a volume envelope with a point on each beat, drawn in the
// lane of the piano roll, not a compressor. The stabs' delay opens in the
// last bar of every pattern.

import { makeSong, preset, hits, roll, envelope, trackTarget, ottomilaTarget, pitch, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, STAB = 4, BELL = 5;
const T = { kick: 0, clap: 1, hats: 2, bass: 3, pad: 4, stabs: 5, bell: 6 };
const CHORDS = [[53, 'H3A'], [49, 'H4B'], [51, 'H57'], [48, 'H3A']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => hits(R, 'g.xg', 'F#4', KIT, { ghost: 0x0c });

// Held notes: the envelope does the rhythm.
const bass = () => roll(R, CHORDS.flatMap((chord, bar) => {
  const root = bassNote(chord);
  return [[bar * 16, pitch(root), 11], [bar * 16 + 11, pitch(root + 12), 2, 0x30], [bar * 16 + 13, pitch(root), 3]];
}), BASS);

const pad = () => CHORDS.map(([root, h], bar) => [bar * 16, `${pitch(root)} 03 .. ${h}`])
  .reduce((lines, [row, text]) => { lines[row] = text; return lines; }, empty());

function stabs() {
  const lines = empty();
  CHORDS.forEach(([root, h], bar) => {
    for (const [s, vol] of [[3, '..'], [6, '30'], [11, '..']]) {
      lines[bar * 16 + s] = `${pitch(root + 12)} 04 ${vol} ${h}`;
      lines[bar * 16 + s + 1] = '===';
    }
  });
  return lines;
}

const bell = () => roll(R, [
  [0, 'C-6', 6], [6, 'G#5', 6], [12, 'F-5', 4],
  [16, 'G#5', 6], [22, 'F-5', 6], [28, 'C#5', 4],
  [32, 'A#5', 6], [38, 'G#5', 6], [44, 'D#5', 4],
  [48, 'G-5', 6], [54, 'D#5', 4], [58, 'C-5', 6],
], BELL);

// Down on the beat, back up before the next: one shape, every beat.
function pump(track, top, floor) {
  const points = [];
  for (let beat = 0; beat < R / 4; beat++) points.push([beat * 4, floor], [beat * 4 + 3, top]);
  return envelope(track, trackTarget.volume(track), points);
}

const delay = ottomilaTarget(STAB, 'Delay stabs', 'delayLevel');
const throwDelay = () => envelope(T.stabs, delay, [[0, 0.1], [47, 0.1], [48, 0.6], [63, 0.6]], 'step');

export function pumphouse() {
  const pumping = () => [pump(T.pad, 0.6, 0.08), pump(T.bass, 0.8, 0.15)];
  return makeSong({
    title: 'Pump House',
    bpm: 120,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.55, pan: 0.2 },
      { name: 'Bass', volume: 0.8 },
      { name: 'Pad', volume: 0.6, sends: [0.4, 0] },
      { name: 'Stabs', volume: 0.45, pan: -0.2, sends: [0.35, 0] },
      { name: 'Bell', volume: 0.4, pan: 0.25, sends: [0.5, 0] },
    ],
    instruments: [
      preset('drums', 'Kit analog boom'),
      preset('ottomila', 'Square bass', { name: 'Held bass', osc1: 'saw', balance: -0.5, cutoff: 380, resonance: 0.2, filterEnvDepth: 1.2, ampS: 0.9, portamento: 30 }),
      preset('ottomila', 'Warm pad', { name: 'Pumping pad', ctrl1: 0.45, cutoff: 1400, ampA: 200, ampR: 900 }),
      preset('ottomila', 'Super saw lead', { name: 'Delay stabs', ctrl1: 0.35, cutoff: 1300, filterEnvDepth: 2.2, filterD: 180, filterS: 0.1, ampR: 150, delayTime: 375, delayFeedback: 0.55, delayLevel: 0.1 }),
      preset('ottomila', 'Ring bell', { name: 'Bell', ampD: 1500, ampR: 1300, delayTime: 375, delayFeedback: 0.45, delayLevel: 0.3 }),
    ],
    sends: [{ params: { decay: 3.5, size: 1.4 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), empty(), pad(), empty(), empty()], envelopes: [pump(T.pad, 0.6, 0.08)] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), stabs(), empty()], envelopes: [...pumping(), throwDelay()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), stabs(), bell()], envelopes: [...pumping(), throwDelay()] },
      // No kick: the pad stops pumping and swells once instead.
      {
        rows: R,
        tracks: [empty(), empty(), hats(), empty(), pad(), empty(), bell()],
        envelopes: [envelope(T.pad, trackTarget.volume(T.pad), [[0, 0.2], [56, 0.75], [63, 0.1]])],
      },
    ],
    orders: [0, 1, 2, 3, 2, 1],
    restart: 1,
  });
}
