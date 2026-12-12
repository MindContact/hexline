// "Red Shift" — hard trance on the Ottomila synth, 145 BPM, E minor. A
// distorted sync lead plays the riff, a hoover answers, the bass sits on
// the offbeat and the super saw holds chords in the second half.

import { makeSong, preset, hits, line, notes, repeat } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, SYNC = 3, HOOVER = 4, SAW = 5, NOISE = 6;

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x..o', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 10', 'A-4 01 34', 'F#4 01 18']);

// E for two bars, then C and D.
const roots = ['E-2', 'E-2', 'C-2', 'D-2'];

function bass() {
  const list = [];
  roots.forEach((root, bar) => {
    for (let beat = 0; beat < 4; beat++) list.push([bar * 16 + beat * 4 + 2, root], [bar * 16 + beat * 4 + 3, '===']);
  });
  return notes(R, list, BASS);
}

// The riff: a mono legato patch, so the rows glide into each other.
function riff() {
  return line(R, [
    'E-4 . E-4 G-4 . E-4 . B-4 . A-4 . G-4 E-4 . D-4 .',
    'E-4 . E-4 G-4 . E-4 . B-4 . D-5 . B-4 A-4 . G-4 .',
    'C-4 . C-4 E-4 . C-4 . G-4 . F#4 . E-4 C-4 . B-3 .',
    'D-4 . D-4 F#4 . D-4 . A-4 . B-4 . A-4 F#4 . D-4 =',
  ].join(' '), SYNC, 1);
}

function hoover() {
  return notes(R, [
    [12, 'E-3'], [15, '==='], [28, 'B-3'], [31, '==='],
    [44, 'C-3'], [47, '==='], [56, 'D-3'], [60, 'F#3'], [63, '==='],
  ], HOOVER);
}

function chords() {
  const list = [];
  [['E-4', 'H37'], ['E-4', 'H37'], ['C-4', 'H47'], ['D-4', 'H47']].forEach(([root, chord], bar) => {
    for (const s of [0, 3, 6, 10, 12]) list.push([bar * 16 + s, root, s % 2 ? '30' : '..', chord]);
    list.push([bar * 16 + 14, '===']);
  });
  return notes(R, list, SAW);
}

// A noise sweep into the drop.
function sweep() {
  return notes(R, [[32, 'C-4', '08', 'A20'], [62, '===']], NOISE);
}

export function hardtrance() {
  return makeSong({
    title: 'Red Shift',
    bpm: 145,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Clap', volume: 0.9, sends: [0.2, 0] },
      { name: 'Hats', volume: 0.8, pan: 0.2 },
      { name: 'Bass', volume: 0.85 },
      { name: 'Riff', volume: 0.55, pan: -0.1, sends: [0.2, 0] },
      { name: 'Hoover', volume: 0.45, pan: 0.2, sends: [0.3, 0] },
      { name: 'Chords', volume: 0.5, sends: [0.3, 0] },
      { name: 'Sweep', volume: 0.5, sends: [0.4, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch', { drive: 2.6 }),
      preset('ottomila', 'Square bass', { name: 'Offbeat bass', cutoff: 420, resonance: 0.3, portamento: 0, legato: false }),
      preset('ottomila', 'Sync lead', { name: 'Sync riff', osc2Range: 12, pitchEnvDepth: 5, pitchEnvD: 90, fxLevel: 0.45, delayTime: 310, delayLevel: 0.3, portamento: 35 }),
      preset('ottomila', 'Hoover', { name: 'Hoover stab', ampR: 200 }),
      preset('ottomila', 'Super saw lead', { name: 'Saw chords', ctrl1: 0.62, ampR: 150, cutoff: 3200 }),
      preset('ottomila', 'Wind', { name: 'Noise sweep', ampA: 2500, lfo1Rate: 0.06, lfo1Filter: 2.5, cutoff: 1600 }),
    ],
    sends: [{ params: { decay: 2.4, size: 1 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), bass(), empty(), hoover(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), riff(), empty(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), riff(), hoover(), empty(), empty()] },
      { rows: R, tracks: [empty(), empty(), hats(), empty(), empty(), hoover(), chords(), sweep()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), riff(), hoover(), chords(), empty()] },
    ],
    orders: [0, 1, 2, 3, 4, 4],
    restart: 1,
  });
}
