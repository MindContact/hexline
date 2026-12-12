// "Long Way Round" — melodic trance on the Ottomila synth, 132 BPM,
// E minor, an eight-bar round (Em C G D, Em C Am B). Plucked keys state
// the tune alone, the arpeggio and the bass come in under them, and the
// super saw doubles the tune when the drums return.

import { makeSong, preset, hits, line, notes, repeat, pitch, chordTones, bassNote } from './compose.js';

const R = 128;
const KIT = 1, BASS = 2, PAD = 3, ARP = 4, KEYS = 5, LEAD = 6;
const CHORDS = [[52, 'H37'], [48, 'H47'], [55, 'H47'], [50, 'H47'], [52, 'H37'], [48, 'H47'], [57, 'H37'], [59, 'H47']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 0C', 'A-4 01 24', 'F#4 01 10']);

function roll() {
  const list = [];
  for (let s = 0; s < 32; s++) list.push([96 + s, 'D-4', (6 + Math.floor(s * 1.6)).toString(16).toUpperCase().padStart(2, '0')]);
  return notes(R, list, KIT);
}

// Offbeats, and a walk up to the next root at the end of each bar.
function bass() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = bassNote(chord);
    for (let beat = 0; beat < 4; beat++) list.push([bar * 16 + beat * 4 + 2, pitch(root)], [bar * 16 + beat * 4 + 3, '===']);
    list.push([bar * 16 + 15, pitch(root + 12), '28']);
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function arp() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    const shape = [a, c, b, c, a + 12, c, b, c];
    for (let s = 0; s < 16; s++) list.push([bar * 16 + s, pitch(shape[s % 8]), s % 4 ? '22' : '30']);
  });
  return notes(R, list, ARP);
}

const tune = (inst) => line(R, [
  'B-4 - - - E-5 - - - G-5 - - - F#5 - E-5 -',
  'E-5 - - - - - - - G-5 - - - E-5 - - -',
  'D-5 - - - G-5 - - - B-5 - - - A-5 - G-5 -',
  'F#5 - - - - - - - A-5 - - - F#5 - - -',
  'B-4 - - - E-5 - - - G-5 - - - F#5 - E-5 -',
  'E-5 - - - - - - - C-6 - - - B-5 - - -',
  'A-5 - - - - - G-5 - - - E-5 - - - - -',
  'F#5 - - - - - - - D#5 - - - F#5 - = -',
].join(' '), inst, 1);

export function longwayround() {
  return makeSong({
    title: 'Long Way Round',
    bpm: 132,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.35, 0] },
      { name: 'Hats', volume: 0.7, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.5, sends: [0.5, 0] },
      { name: 'Arp', volume: 0.4, pan: -0.3, sends: [0.35, 0] },
      { name: 'Keys', volume: 0.6, pan: 0.15, sends: [0.5, 0] },
      { name: 'Lead', volume: 0.45, pan: -0.1, sends: [0.45, 0] },
    ],
    instruments: [
      preset('drums', 'Kit analog boom'),
      preset('ottomila', 'Square bass', { name: 'Offbeat bass', cutoff: 300, filterEnvDepth: 2.6, portamento: 0, legato: false }),
      preset('ottomila', 'Warm pad', { name: 'Wide pad', ctrl1: 0.45, cutoff: 950 }),
      preset('ottomila', 'Trance pluck', { name: 'Arp pluck', cutoff: 600, filterEnvDepth: 3.5, ampD: 200, delayTime: 341, delayFeedback: 0.4, delayLevel: 0.3 }),
      preset('ottomila', 'Trance pluck', { name: 'Plucked keys', ctrl1: 0.25, ctrl2: 0.5, osc2: 'triangle', balance: -0.2, cutoff: 900, filterEnvDepth: 3, filterD: 700, ampD: 1400, ampR: 900, delayTime: 341, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Super saw lead', { name: 'Anthem lead', ctrl1: 0.6, ctrl2: 0.85, cutoff: 2800, ampA: 10, ampR: 350, delayTime: 341, delayLevel: 0.3, fxLevel: 0.5 }),
    ],
    sends: [{ params: { decay: 5.5, size: 1.6 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), empty(), pad(), arp(), empty(), empty()] },
      { rows: R, tracks: [empty(), empty(), empty(), empty(), pad(), empty(), tune(KEYS), empty()] },
      { rows: R, tracks: [empty(), roll(), empty(), bass(), pad(), arp(), tune(KEYS), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), arp(), tune(KEYS), tune(LEAD)] },
    ],
    orders: [0, 1, 2, 3, 3],
    restart: 1,
  });
}
