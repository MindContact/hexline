// "Last Tram Home" — dream trance on the Ottomila synth, 136 BPM, F minor
// (Fm C# G# D#). A soft pad, a bright arpeggio over two octaves, a feedback
// lead that sings the tune with portamento, and a breakdown without drums.

import { makeSong, preset, hits, line, notes, repeat } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, ARP = 4, LEAD = 5, STAB = 6;

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 0C', 'A-4 01 26', 'F#4 01 12']);
const roots = ['F-2', 'C#2', 'G#1', 'D#2'];

function bass() {
  const list = [];
  roots.forEach((root, bar) => {
    for (let beat = 0; beat < 4; beat++) list.push([bar * 16 + beat * 4 + 2, root], [bar * 16 + beat * 4 + 3, root, '2C']);
  });
  return notes(R, list, BASS);
}

function pad() {
  return notes(R, [[0, 'F-3', '..', 'H37'], [16, 'C#3', '..', 'H47'], [32, 'G#3', '..', 'H47'], [48, 'D#3', '..', 'H47']], PAD);
}

// Up and down two octaves of each chord.
function arp() {
  const shapes = [
    ['F-4', 'G#4', 'C-5', 'F-5', 'G#5', 'F-5', 'C-5', 'G#4'],
    ['F-4', 'G#4', 'C#5', 'F-5', 'G#5', 'F-5', 'C#5', 'G#4'],
    ['D#4', 'G#4', 'C-5', 'D#5', 'G#5', 'D#5', 'C-5', 'G#4'],
    ['D#4', 'G-4', 'A#4', 'D#5', 'G-5', 'D#5', 'A#4', 'G-4'],
  ];
  return line(R, shapes.map((s) => [...s, ...s].join(' ')).join(' '), ARP, 1);
}

function lead() {
  return line(R, [
    'C-5 - - - - - G#4 - - - A#4 - C-5 - - -',
    'C#5 - - - - - G#4 - - - C#5 - F-5 - - -',
    'D#5 - - - - - C-5 - - - G#4 - C-5 - - -',
    'A#4 - - - - - G-4 - - - A#4 - D#5 - = -',
  ].join(' '), LEAD, 1);
}

function stabs() {
  const list = [];
  [['F-4', 'H37'], ['C#4', 'H47'], ['G#4', 'H47'], ['D#4', 'H47']].forEach(([root, chord], bar) => {
    for (const s of [2, 6, 10, 14]) list.push([bar * 16 + s, root, '34', chord], [bar * 16 + s + 1, '===']);
  });
  return notes(R, list, STAB);
}

export function dreamtrance() {
  return makeSong({
    title: 'Last Tram Home',
    bpm: 136,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.35, 0] },
      { name: 'Hats', volume: 0.7, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.5, sends: [0.5, 0] },
      { name: 'Arp', volume: 0.5, pan: -0.25, sends: [0.35, 0] },
      { name: 'Lead', volume: 0.5, pan: 0.1, sends: [0.45, 0] },
      { name: 'Stabs', volume: 0.45, pan: 0.25, sends: [0.3, 0] },
    ],
    instruments: [
      preset('drums', 'Kit analog boom'),
      preset('ottomila', 'Square bass', { name: 'Soft bass', cutoff: 300, filterEnvDepth: 2.5, portamento: 0, legato: false }),
      preset('ottomila', 'Warm pad', { name: 'Dream pad', ctrl1: 0.42, cutoff: 1100 }),
      preset('ottomila', 'Trance pluck', { name: 'Glass arp', cutoff: 1200, filterEnvDepth: 3, resonance: 0.3, ampD: 220, delayTime: 331, delayFeedback: 0.45, delayLevel: 0.35 }),
      preset('ottomila', 'Feedback lead', { name: 'Singing lead', portamento: 120, lfo1Fade: 300, delayTime: 441, delayLevel: 0.35, fxLevel: 0.1 }),
      preset('ottomila', 'Super saw lead', { name: 'Saw stabs', ctrl1: 0.55, cutoff: 2000, filterEnvDepth: 2.5, filterD: 200, filterS: 0.1, ampR: 160 }),
    ],
    sends: [{ params: { decay: 5, size: 1.5 } }, {}],
    patterns: [
      { rows: R, tracks: [empty(), empty(), empty(), empty(), pad(), arp(), empty(), empty()] },
      { rows: R, tracks: [kick(), empty(), hats(), bass(), pad(), arp(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), arp(), lead(), empty()] },
      { rows: R, tracks: [empty(), empty(), empty(), empty(), pad(), empty(), lead(), stabs()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), arp(), lead(), stabs()] },
    ],
    orders: [0, 1, 2, 3, 4, 4],
    restart: 1,
  });
}
