// "Thin Air" — super saw trance on the Ottomila synth, 140 BPM, D minor
// (Dm Bb F C). Everything but the drums is Ottomila: a mono square bass, a
// pad of chords, a plucked arpeggio, the super saw lead and a hoover that
// answers it in the breakdown.

import { makeSong, preset, hits, line, notes, repeat } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, PLUCK = 4, LEAD = 5, HOOVER = 6;

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 0C', 'A-4 01 2C', 'F#4 01 10']);
const roots = ['D-2', 'A#1', 'F-2', 'C-2'];

// Offbeat bass, an octave jump at the end of every bar.
function bass() {
  const list = [];
  roots.forEach((root, bar) => {
    for (let beat = 0; beat < 4; beat++) {
      list.push([bar * 16 + beat * 4 + 2, root]);
      list.push([bar * 16 + beat * 4 + 3, '===']);
    }
    const up = root.slice(0, 2) + (Number(root[2]) + 1);
    list.push([bar * 16 + 14, up]);
    list.push([bar * 16 + 15, '===']);
  });
  return notes(R, list, BASS);
}

function pad() {
  return notes(R, [[0, 'D-3', '..', 'H37'], [16, 'A#2', '..', 'H47'], [32, 'F-3', '..', 'H47'], [48, 'C-3', '..', 'H47']], PAD);
}

function pluck() {
  const shapes = [
    ['D-4', 'F-4', 'A-4', 'D-5', 'A-4', 'F-4', 'A-4', 'E-5'],
    ['D-4', 'F-4', 'A#4', 'D-5', 'A#4', 'F-4', 'A#4', 'F-5'],
    ['C-4', 'F-4', 'A-4', 'C-5', 'A-4', 'F-4', 'A-4', 'F-5'],
    ['C-4', 'E-4', 'G-4', 'C-5', 'G-4', 'E-4', 'G-4', 'E-5'],
  ];
  return line(R, shapes.map((s) => [...s, ...s].join(' ')).join(' '), PLUCK, 1);
}

// The lead plays stabs of chords: the note plus two above it.
function lead() {
  const bar = (root, chord) => [
    [0, root, '..', chord], [3, root, '30', chord], [6, root, '..', chord],
    [8, '==='], [10, root, '34', chord], [12, root, '..', chord], [15, '==='],
  ];
  const list = [];
  [['D-4', 'H37'], ['A#3', 'H47'], ['F-4', 'H47'], ['C-4', 'H47']].forEach(([root, chord], b) => {
    for (const [row, ...rest] of bar(root, chord)) list.push([b * 16 + row, ...rest]);
  });
  return notes(R, list, LEAD);
}

function melody() {
  return line(R, [
    'A-5 - - F-5 - - D-5 - E-5 - F-5 - A-5 - - -',
    'A#5 - - F-5 - - D-5 - F-5 - A#5 - D-6 - - -',
    'C-6 - - A-5 - - F-5 - A-5 - C-6 - A-5 - - -',
    'G-5 - - E-5 - - C-5 - E-5 - G-5 - C-6 - = -',
  ].join(' '), LEAD, 1);
}

// A mono legato patch: every new row glides from the one before.
function hoover() {
  return line(R, [
    'D-3 - - - F-3 - - - A-3 - - - D-4 - C-4 -',
    'A#2 - - - D-3 - - - F-3 - - - A#3 - A-3 -',
    'F-3 - - - A-3 - - - C-4 - - - F-4 - E-4 -',
    'C-3 - - - E-3 - - - G-3 - C-4 - E-4 - = -',
  ].join(' '), HOOVER, 1);
}

export function supersaw() {
  return makeSong({
    title: 'Thin Air',
    bpm: 140,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Clap', volume: 0.9, sends: [0.25, 0] },
      { name: 'Hats', volume: 0.8, pan: 0.2 },
      { name: 'Bass', volume: 0.8 },
      { name: 'Pad', volume: 0.45, sends: [0.4, 0] },
      { name: 'Pluck', volume: 0.6, pan: -0.25, sends: [0.25, 0] },
      { name: 'Lead', volume: 0.55, pan: 0.1, sends: [0.3, 0] },
      { name: 'Hoover', volume: 0.5, sends: [0.3, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Mono bass' }),
      preset('ottomila', 'Warm pad', { name: 'Saw pad' }),
      preset('ottomila', 'Trance pluck', { name: 'Pluck', delayTime: 321, delayLevel: 0.3 }),
      preset('ottomila', 'Super saw lead', { name: 'Super saw', ampR: 180, delayTime: 321, delayLevel: 0.2 }),
      preset('ottomila', 'Hoover'),
    ],
    sends: [{ params: { decay: 3, size: 1.2 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), empty(), pad(), pluck(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), lead(), empty()] },
      { rows: R, tracks: [empty(), empty(), hats(), empty(), pad(), empty(), empty(), hoover()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), melody(), empty()] },
    ],
    orders: [0, 1, 2, 3, 4, 2],
    restart: 1,
  });
}
