// "Harbour Lights" — dub, 72 BPM, G minor. One-drop drums, a deep bass,
// organ skank on the offbeats, a theremin siren thrown into the echo.

import { makeSong, preset, hits, line, notes } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, SKANK = 3, SIREN = 4, MELODY = 5;
const empty = () => new Array(R).fill('');

// One drop: kick and rim together on the third beat only.
const kick = () => hits(R, '........x.......', 'C-4', KIT);
const rim = (extra) => hits(R, extra ? '........x.....o.' : '........x.......', 'C#4', KIT);
const hats = () => hits(R, 'x.o.x.o.x.o.x.oo', 'F#4', KIT, { soft: 0x24 });

const bassBar = [
  'G-2 - - - - - A#2 - C-3 - - A#2 - - G-2 -',
  'C-3 - - - - - D#3 - C-3 - - A#2 - - G-2 -',
  'G-2 - - - - - A#2 - C-3 - - D-3 - - F-2 -',
  'D-2 - - - - - F#2 - A-2 - - F#2 - - D-2 -',
];
const bass = () => line(R, bassBar.join(' '), BASS);

// Skank: short chords on beats 2 and 4, cut a row later.
function skank() {
  const chords = [['G-3', 'H37'], ['C-4', 'H37'], ['G-3', 'H37'], ['D-4', 'H47']];
  const list = [];
  chords.forEach(([n, h], bar) => {
    for (const r of [4, 12]) list.push([bar * 16 + r, n, '..', h], [bar * 16 + r + 1, '===']);
  });
  return notes(R, list, SKANK);
}

// Siren: theremin swooping up and down with portamento.
function siren() {
  return notes(R, [
    [0, 'G-5', '20', '120'], [8, '...', '..', '220'], [16, '...', '..', '120'], [24, '===', '..'],
    [40, 'D-6', '18', '240'], [48, '...', '..', '140'], [56, '==='],
  ], SIREN);
}

const melody = () => line(R, [
  'D-5 - - - - - A#4 - C-5 - - - D-5 - - -',
  'D#5 - - - D-5 - - - C-5 - - - A#4 - - -',
  'G-4 - - - A#4 - - - C-5 - - - D-5 - F-5 -',
  'D-5 - - - - - - - = - - - - - - -',
].join(' '), MELODY);

export function dub() {
  return makeSong({
    title: 'Harbour Lights',
    bpm: 72,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Rim', volume: 1.2, sends: [0.35, 0.55] },
      { name: 'Hats', volume: 0.85, pan: 0.3 },
      { name: 'Bass', volume: 0.95 },
      { name: 'Skank', volume: 0.6, pan: -0.2, sends: [0.3, 0.35] },
      { name: 'Siren', volume: 0.35, pan: 0.25, sends: [0.35, 0.75] },
      { name: 'Melodica', volume: 0.4, pan: 0.1, sends: [0.3, 0.3] },
    ],
    instruments: [
      preset('drums', 'Kit analog boom', { name: 'Dub kit' }),
      preset('sid', 'Tri lead', { name: 'Deep bass', adsr: [0, 9, 13, 4], vib: [0, 0, 0] }),
      preset('tonewheel', 'Organ skank'),
      preset('theremin', 'Theremin eerie', { name: 'Siren', glide: 120 }),
      preset('pad', 'Glass', { name: 'Melodica', saw: 0.2, square: 0.8, voices: 2, detune: 6, sub: 0, air: 0.25, attack: 30, decay: 300, sustain: 0.8, release: 150, cutoff: 1800, envAmount: 0.3, vowel: 0.3, vowelType: 'o' }),
    ],
    sends: [
      { params: { size: 0.4, decay: 2.5, damping: 0.1, predelay: 15, width: 0.6 } },
      { params: { sync: 1, rows: 3, feedback: 0.68, pingpong: 0, tone: 0.35 }, volume: 0.8 },
    ],
    patterns: [
      { rows: R, tracks: [kick(), rim(false), hats(), bass(), empty(), empty(), empty()] },
      { rows: R, tracks: [kick(), rim(true), hats(), bass(), skank(), empty(), empty()] },
      { rows: R, tracks: [kick(), rim(true), empty(), bass(), empty(), siren(), empty()] },
      { rows: R, tracks: [kick(), rim(true), hats(), bass(), skank(), empty(), melody()] },
    ],
    orders: [0, 1, 3, 2, 1, 3, 2],
    restart: 1,
  });
}
