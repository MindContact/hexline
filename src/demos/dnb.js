// "Night Bus" — liquid drum 'n bass, 174 BPM, F minor (Fm Db Ab Eb).

import { makeSong, preset, hits, line, notes, repeat } from './compose.js';

const R = 64;
const KIT = 1, REESE = 2, PAD = 3, KEYS = 4, LEAD = 5;
const empty = () => new Array(R).fill('');

// Two-step break with ghost snares; the fourth bar answers.
const kick = (fill) => repeat(R, [
  ...hits(16, 'x.........x.....', 'C-4', KIT),
  ...hits(16, 'x.........x.....', 'C-4', KIT),
  ...hits(16, 'x.........x.....', 'C-4', KIT),
  ...hits(16, fill ? 'x.x.......x..x..' : 'x.........x.....', 'C-4', KIT),
]);
const snare = (fill) => repeat(R, [
  ...hits(16, '....x..g.g..x..g', 'D-4', KIT),
  ...hits(16, '....x..g....x...', 'D-4', KIT),
  ...hits(16, '....x..g.g..x..g', 'D-4', KIT),
  ...hits(16, fill ? '....x..g.gx.xgxx' : '....x..g....x..g', 'D-4', KIT),
]);
const hats = () => hits(R, 'xgogxgogxgogxgox', 'F#4', KIT, { soft: 0x18, ghost: 0x0c });
const ride = () => hits(R, '..o...o...o...o.', 'B-4', KIT, { soft: 0x14 });

const chords = [['F-3', 'H37'], ['C#3', 'H47'], ['G#3', 'H47'], ['D#3', 'H47']];
const pad = () => notes(R, chords.map(([n, h], k) => [k * 16, n, '..', h]), PAD);

function reese(variant) {
  const roots = ['F-2', 'C#2', 'G#1', 'D#2'];
  const list = [];
  roots.forEach((root, bar) => {
    const b = bar * 16;
    list.push([b, root], [b + 7, '==='], [b + 10, root]);
    if (variant) list.push([b + 13, root.replace(/\d/, (d) => String(Number(d) + 1))]);
    list.push([b + 15, '===']);
  });
  return notes(R, list, REESE);
}

// Short organ stabs on the offbeats.
function keys() {
  const list = [];
  chords.forEach(([n, h], bar) => {
    const up = n.replace(/\d/, (d) => String(Number(d) + 1));
    list.push([bar * 16 + 6, up, '..', h], [bar * 16 + 8, '==='], [bar * 16 + 14, up, '20', h], [bar * 16 + 15, '===']);
  });
  return notes(R, list, KEYS);
}

const lead = () => line(R, [
  'C-5 - - - - - G#4 - A#4 - - - C-5 - D#5 -',
  'F-5 - - - - - D#5 - C#5 - - - C-5 - - -',
  'C-5 - - - - - D#5 - C-5 - A#4 - G#4 - - -',
  'G-4 - - - A#4 - - - G#4 - - - = - - -',
].join(' '), LEAD, 1);

export function dnb() {
  return makeSong({
    title: 'Night Bus',
    bpm: 174,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Snare', volume: 1, sends: [0.18, 0] },
      { name: 'Hats', volume: 0.8, pan: 0.25 },
      { name: 'Ride', volume: 0.6, pan: -0.3, sends: [0.2, 0] },
      { name: 'Reese', volume: 0.7 },
      { name: 'Pad', volume: 0.42, sends: [0.5, 0] },
      { name: 'Keys', volume: 0.7, pan: -0.15, sends: [0.3, 0.35] },
      { name: 'Lead', volume: 0.6, pan: 0.2, sends: [0.4, 0.45] },
    ],
    instruments: [
      preset('drums', 'Kit jungle'),
      preset('pad', 'Dark drone', {
        name: 'Reese', saw: 1, square: 0, sub: 0.7, air: 0, voices: 3, detune: 28, spread: 0.3,
        cutoff: 320, resonance: 0.25, envAmount: 0.6, lfoRate: 0.3, lfoDepth: 0.5,
        attack: 4, decay: 400, sustain: 0.85, release: 90, volume: 1.3,
      }),
      preset('pad', 'Warm strings', { name: 'Liquid pad', cutoff: 1200, attack: 1500, release: 3000 }),
      preset('tonewheel', 'Organ soft', { name: 'Stab keys', rotary: true, rotarySpeed: 0, vibrato: 'c2' }),
      preset('pad', 'Glass', { name: 'Glass lead', voices: 3, detune: 8, attack: 20, decay: 500, sustain: 0.6, release: 500, cutoff: 2800 }),
    ],
    sends: [{ params: { decay: 4.5, size: 1.5, predelay: 30 } }, { params: { sync: 1, rows: 3, feedback: 0.4, tone: 0.45 } }],
    patterns: [
      { rows: R, tracks: [empty(), empty(), hats(), empty(), empty(), pad(), keys(), empty()] },
      { rows: R, tracks: [kick(false), snare(false), hats(), ride(), reese(false), pad(), keys(), empty()] },
      { rows: R, tracks: [kick(true), snare(true), hats(), ride(), reese(true), pad(), keys(), lead()] },
      { rows: R, tracks: [empty(), empty(), empty(), ride(), reese(false), pad(), empty(), lead()] },
    ],
    orders: [0, 1, 2, 1, 2, 3, 1, 2],
    restart: 1,
  });
}
