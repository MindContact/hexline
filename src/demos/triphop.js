// "Grey Afternoon" — trip hop, 88 BPM, D minor (Dm Bb Gm A). Dusty beat,
// dark pad, a theremin line and a bit-crushed master.

import { makeSong, preset, hits, line, notes } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, THEREMIN = 4, KEYS = 5;
const empty = () => new Array(R).fill('');

const kick = () => hits(R, 'x......x.x......x.........x.....', 'C-4', KIT);
const snare = () => hits(R, '....x.......x...', 'D-4', KIT);
const hats = () => hits(R, 'o.g.o.g.o.g.o.gg', 'F#4', KIT, { soft: 0x2C, ghost: 0x18 });

const bass = () => line(R, [
  'D-2 - - - - - - - - - D-2 - A-1 - - -',
  'A#1 - - - - - - - - - A#1 - F-1 - - -',
  'G-1 - - - - - - - - - G-1 - A#1 - - -',
  'A-1 - - - - - - - C#2 - - - E-2 - - -',
].join(' '), BASS);

const pad = () => notes(R, [[0, 'D-3', '..', 'H37'], [16, 'A#2', '..', 'H47'], [32, 'G-2', '..', 'H37'], [48, 'A-2', '..', 'H47']], PAD);

const theremin = () => line(R, [
  'A-4 - - - - - - - F-4 - - - G-4 - - -',
  'F-4 - - - - - D-4 - - - - - - - - -',
  'D-5 - - - - - - - C-5 - - - A#4 - - -',
  'A-4 - - - - - - - - - - - = - - -',
].join(' '), THEREMIN);

// Sparse organ notes, an octave up, answering the theremin.
const keys = () => notes(R, [
  [10, 'F-5', '30'], [12, 'E-5', '24'], [26, 'D-5', '30'], [44, 'G-5', '30'], [46, 'F-5', '24'], [58, 'E-5', '30'], [60, '==='],
], KEYS);

export function triphop() {
  return makeSong({
    title: 'Grey Afternoon',
    bpm: 88,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Snare', volume: 0.75, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.9, pan: -0.25 },
      { name: 'Bass', volume: 0.85 },
      { name: 'Pad', volume: 0.45, sends: [0.4, 0] },
      { name: 'Theremin', volume: 0.4, pan: 0.15, sends: [0.45, 0.3] },
      { name: 'Keys', volume: 0.65, pan: -0.3, sends: [0.3, 0.4] },
    ],
    instruments: [
      preset('drums', 'Kit lo-fi dusty'),
      preset('sid', 'Saw bass', { name: 'Round bass', adsr: [0, 9, 10, 5], filter: { cutoff: 380, resonance: 6, mode: 1, speed: 0, min: 100, max: 1800 } }),
      preset('pad', 'Dark drone', { name: 'Grey pad', release: 3000 }),
      preset('theremin', 'Theremin eerie'),
      preset('tonewheel', 'Organ soft', { name: 'Distant organ', rotary: true, rotarySpeed: 0 }),
    ],
    sends: [
      { params: { size: 1.2, decay: 3.8, damping: 0.55, predelay: 30 } },
      { params: { sync: 1, rows: 6, feedback: 0.5, tone: 0.4 } },
    ],
    master: [{ device: 'crusher', params: { bits: 12, rate: 22050, drive: 1.3, mix: 0.45 } }, 'limiter'],
    patterns: [
      { rows: R, tracks: [empty(), empty(), hats(), empty(), pad(), theremin(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(), pad(), empty(), keys()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(), pad(), theremin(), keys()] },
      { rows: R, tracks: [empty(), snare(), empty(), bass(), pad(), theremin(), empty()] },
    ],
    orders: [0, 1, 2, 2, 3, 1, 2],
    restart: 1,
  });
}
