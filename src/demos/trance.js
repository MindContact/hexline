// "Glasshouse" — uplifting trance, 138 BPM, A minor (Am F C G).

import { makeSong, preset, hits, line, notes, repeat, withFx } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, PLUCK = 4, LEAD = 5;

const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 10', 'A-4 01 30', 'F#4 01 14']);
const roots = ['A-2', 'F-2', 'C-3', 'G-2'];

// Rolling offbeat bass: three 16ths after every kick.
function bass() {
  const list = [];
  roots.forEach((root, bar) => {
    for (let beat = 0; beat < 4; beat++) for (const s of [1, 2, 3]) list.push([bar * 16 + beat * 4 + s, root]);
  });
  return notes(R, list, BASS);
}

function pad() {
  return notes(R, [[0, 'A-3', '..', 'H37'], [16, 'F-3', '..', 'H47'], [32, 'C-4', '..', 'H47'], [48, 'G-3', '..', 'H47']], PAD);
}

// 16th arpeggio over each chord.
function pluck() {
  const shapes = [
    ['A-4', 'C-5', 'E-5', 'A-5', 'E-5', 'C-5', 'E-5', 'B-4'],
    ['F-4', 'A-4', 'C-5', 'F-5', 'C-5', 'A-4', 'C-5', 'A-4'],
    ['C-5', 'E-5', 'G-5', 'C-6', 'G-5', 'E-5', 'G-5', 'D-5'],
    ['G-4', 'B-4', 'D-5', 'G-5', 'D-5', 'B-4', 'D-5', 'B-4'],
  ];
  return line(R, shapes.map((s) => [...s, ...s].join(' ')).join(' '), PLUCK, 1);
}

function lead() {
  return line(R, [
    'E-5 - - - C-5 - A-4 - B-4 - C-5 - D-5 - - -',
    'C-5 - - - A-4 - F-4 - A-4 - C-5 - F-5 - - -',
    'E-5 - - - G-5 - E-5 - C-5 - D-5 - E-5 - - -',
    'D-5 - - - B-4 - G-4 - B-4 - D-5 - G-5 - = -',
  ].join(' '), LEAD, 2);
}

// Breakdown: claps speeding up over the last bar.
function roll() {
  const list = [];
  for (let r = 48; r < 56; r += 2) list.push([r, 'D#4', hex(0x10 + (r - 48) * 2)]);
  for (let r = 56; r < 64; r++) list.push([r, 'D#4', hex(0x20 + (r - 56) * 4)]);
  return notes(R, list, KIT);
}
const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');

const empty = () => new Array(R).fill('');

export function trance() {
  return makeSong({
    title: 'Glasshouse',
    bpm: 138,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Clap', volume: 1, sends: [0.25, 0] },
      { name: 'Hats', volume: 0.85, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.5, sends: [0.45, 0] },
      { name: 'Pluck', volume: 0.9, pan: -0.25, sends: [0.3, 0.5] },
      { name: 'Lead', volume: 0.7, pan: 0.15, sends: [0.35, 0.3] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('sid', 'Saw bass', { name: 'Offbeat bass', adsr: [0, 6, 5, 1] }),
      preset('pad', 'Warm strings', { name: 'Trance pad', cutoff: 1800 }),
      preset('pad', 'Glass', { name: 'Trance pluck', saw: 1, square: 0.2, attack: 2, decay: 260, sustain: 0, release: 260, cutoff: 1800, envAmount: 2.2, voices: 7, detune: 14 }),
      preset('pad', 'Glass', { name: 'Supersaw lead', saw: 1, square: 0, voices: 9, detune: 24, attack: 8, decay: 600, sustain: 0.75, release: 400, cutoff: 3500, envAmount: 0.6, lfoDepth: 0.1 }),
    ],
    sends: [{ params: { decay: 3.5, size: 1.3 } }, { params: { sync: 1, rows: 3, feedback: 0.45 } }],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), empty(), pad(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), lead()] },
      { rows: R, tracks: [empty(), roll(), empty(), empty(), pad(), pluck(), withFx(lead(), '...')] },
    ],
    orders: [0, 1, 2, 3, 2, 1],
    restart: 1,
  });
}
