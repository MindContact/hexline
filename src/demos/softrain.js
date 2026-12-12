// "Soft Rain" — dreamy liquid drum 'n bass on the Ottomila synth, 172 BPM,
// D minor (Dm7 Bbmaj7 Fmaj7 Cadd9, two bars each). A slow pad, soft keys
// with delay on the offbeats, a gliding sub and a bell that plays the tune.

import { makeSong, preset, hits, line, notes, pitch, bassNote } from './compose.js';

const R = 128;
const KIT = 1, SUB = 2, PAD = 3, KEYS = 4, BELL = 5;
const CHORDS = [[50, 'H3A'], [46, 'H4B'], [53, 'H4B'], [48, 'H7E']];

const empty = () => new Array(R).fill('');
const two = (a, b) => (a + b).repeat(3) + a;
const kick = () => hits(R, two('x.........x.....', 'x......x..x.....') + 'x.x.......x..x..', 'C-4', KIT);
const snare = () => hits(R, two('....x..g.g..x...', '....x.....g.x..g') + '....x..g.gx.x.gx', 'D-4', KIT, { ghost: 0x0c });
const hats = () => hits(R, 'xgogxgogxgogxgox', 'F#4', KIT, { soft: 0x16, ghost: 0x0a });
const softHats = () => hits(R, '..g...g.', 'F#4', KIT, { ghost: 0x0c });
const ride = () => hits(R, 'o...o...o...o.o.', 'B-4', KIT, { soft: 0x12 });

const pad = () => notes(R, CHORDS.map(([root, h], k) => [k * 32, pitch(root), '..', h]), PAD);

// Long roots that glide into each other, an octave lift before the change.
function sub() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const root = bassNote(chord);
    const at = k * 32;
    list.push([at, pitch(root)], [at + 10, pitch(root)], [at + 16, pitch(root)], [at + 26, pitch(root + 12), '30'], [at + 28, pitch(root)]);
  });
  list.push([R - 1, '===']);
  return notes(R, list, SUB);
}

function keys() {
  const list = [];
  CHORDS.forEach(([root, h], k) => {
    const at = k * 32;
    list.push([at + 6, pitch(root + 12), '..', h], [at + 14, pitch(root + 12), '24', h], [at + 22, pitch(root + 12), '30', h]);
  });
  return notes(R, list, KEYS);
}

const tune = () => line(R, [
  'A-5 - - F-5 - - E-5 - - - D-5 - - - - -',
  'D-5 - - F-5 - - A-5 - - - G-5 - F-5 - - -',
  'E-5 - - C-5 - - A-4 - - - C-5 - - - E-5 -',
  'D-5 - - - - - E-5 - - - G-5 - - - - -',
].join(' '), BELL, 2);

// The first note of each phrase only, for the intro.
const drops = () => notes(R, [[0, 'A-5'], [32, 'D-5'], [64, 'E-5'], [96, 'D-5'], [108, 'G-5', '28']], BELL);

export function softrain() {
  return makeSong({
    title: 'Soft Rain',
    bpm: 172,
    tracks: [
      { name: 'Kick', volume: 0.85 },
      { name: 'Snare', volume: 0.85, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.6, pan: 0.25 },
      { name: 'Ride', volume: 0.5, pan: -0.3, sends: [0.3, 0] },
      { name: 'Sub', volume: 0.8 },
      { name: 'Pad', volume: 0.55, sends: [0.6, 0] },
      { name: 'Keys', volume: 0.5, pan: -0.2, sends: [0.5, 0.3] },
      { name: 'Bell', volume: 0.5, pan: 0.2, sends: [0.6, 0.35] },
    ],
    instruments: [
      preset('drums', 'Kit jungle'),
      preset('ottomila', 'Square bass', { name: 'Glide sub', osc1: 'triangle', osc2: 'saw', osc2Range: 0, balance: -0.7, cutoff: 380, resonance: 0.1, filterEnvDepth: 1, ampS: 0.9, ampR: 180, portamento: 70, bass: 3 }),
      preset('ottomila', 'Warm pad', { name: 'Rain pad', ctrl1: 0.4, cutoff: 950, ampA: 1200, ampR: 3200, filterR: 3000, lfo1Rate: 0.2, lfo1Filter: 0.6, fxLevel: 0.8 }),
      preset('ottomila', 'Ring bell', { name: 'Soft keys', ring: false, osc2Range: 12, osc2Fine: 5, balance: -0.5, cutoff: 1700, filterEnvDepth: 1.5, filterD: 600, ampD: 1700, ampS: 0.2, ampR: 900, fx: 'chorus', fxLevel: 0.6, delayTime: 262, delayFeedback: 0.45, delayLevel: 0.3 }),
      preset('ottomila', 'Ring bell', { name: 'Drop bell', cutoff: 4200, ampD: 2200, ampR: 2000, delayTime: 523, delayFeedback: 0.55, delayLevel: 0.45 }),
    ],
    sends: [{ params: { decay: 6.5, size: 1.8, predelay: 30 } }, { params: { sync: 1, rows: 6, feedback: 0.45, tone: 0.4 } }],
    patterns: [
      { rows: R, tracks: [empty(), empty(), softHats(), empty(), empty(), pad(), keys(), drops()] },
      { rows: R, tracks: [kick(), snare(), hats(), ride(), sub(), pad(), keys(), drops()] },
      { rows: R, tracks: [kick(), snare(), hats(), ride(), sub(), pad(), keys(), tune()] },
      { rows: R, tracks: [empty(), empty(), softHats(), ride(), sub(), pad(), empty(), tune()] },
    ],
    orders: [0, 1, 2, 3, 1, 2],
    restart: 1,
  });
}
