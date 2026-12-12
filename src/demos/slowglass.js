// "Slow Glass" — dreamy liquid drum 'n bass on the Ottomila synth, 170 BPM,
// E minor (Cmaj7 Dadd9 Em7 Bm7, two bars each). It starts in half time
// under broken glass chords, doubles up when the sub arrives, and a soft
// super saw carries the tune an octave above the pad.

import { makeSong, preset, hits, line, notes, pitch, chordTones, bassNote } from './compose.js';

const R = 128;
const KIT = 1, SUB = 2, PAD = 3, GLASS = 4, LEAD = 5;
const CHORDS = [[48, 'H4B'], [50, 'H7E'], [52, 'H3A'], [47, 'H3A']];

const empty = () => new Array(R).fill('');
const two = (a, b) => (a + b).repeat(3) + a;
const kick = () => hits(R, two('x.........x.....', 'x.....x...x.....') + 'x.........x.x...', 'C-4', KIT);
const snare = () => hits(R, two('....x....g..x...', '....x..g....x..g') + '....x..g.g..xgxx', 'D-4', KIT, { ghost: 0x0c });
const halfKick = () => hits(R, 'x.............x.x...............', 'C-4', KIT);
const halfSnare = () => hits(R, '........x.......', 'D-4', KIT);
const hats = () => hits(R, 'xgogxgogxgogxgox', 'F#4', KIT, { soft: 0x14, ghost: 0x0a });
const slowHats = () => hits(R, 'o...g...', 'F#4', KIT, { soft: 0x14, ghost: 0x0a });
const ride = () => hits(R, '..o...o...o...o.', 'B-4', KIT, { soft: 0x12 });

const pad = () => notes(R, CHORDS.map(([root, h], k) => [k * 32, pitch(root), '..', h]), PAD);

function sub() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const root = bassNote(chord);
    const at = k * 32;
    list.push([at, pitch(root)], [at + 10, pitch(root)], [at + 14, '==='], [at + 16, pitch(root)], [at + 24, pitch(root + 12), '2C'], [at + 26, pitch(root + 7), '30'], [at + 28, pitch(root)]);
  });
  list.push([R - 1, '===']);
  return notes(R, list, SUB);
}

// Each chord broken downwards twice, the second time softer.
function glass() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    const shape = [a + 12, c, b, a, c - 12, a];
    shape.forEach((n, i) => list.push([k * 32 + i * 2, pitch(n)], [k * 32 + 16 + i * 2, pitch(n + (i % 2 ? 12 : 0)), '22']));
  });
  return notes(R, list, GLASS);
}

const tune = () => line(R, [
  'G-5 - - - E-5 - - - G-5 - B-5 - - - - -',
  'A-5 - - - F#5 - - - A-5 - D-6 - - - - -',
  'B-5 - - - G-5 - - - E-5 - G-5 - B-5 - - -',
  'A-5 - - - F#5 - - - D-5 - - - F#5 - = -',
].join(' '), LEAD, 2);

export function slowglass() {
  return makeSong({
    title: 'Slow Glass',
    bpm: 170,
    tracks: [
      { name: 'Kick', volume: 0.85 },
      { name: 'Snare', volume: 0.85, sends: [0.35, 0] },
      { name: 'Hats', volume: 0.6, pan: 0.25 },
      { name: 'Ride', volume: 0.5, pan: -0.3, sends: [0.3, 0] },
      { name: 'Sub', volume: 0.8 },
      { name: 'Pad', volume: 0.55, sends: [0.6, 0] },
      { name: 'Glass', volume: 0.5, pan: -0.2, sends: [0.55, 0.35] },
      { name: 'Lead', volume: 0.4, pan: 0.15, sends: [0.6, 0.3] },
    ],
    instruments: [
      preset('drums', 'Kit jungle'),
      preset('ottomila', 'Square bass', { name: 'Glide sub', osc1: 'triangle', osc2: 'saw', osc2Range: 0, balance: -0.7, cutoff: 380, resonance: 0.1, filterEnvDepth: 1, ampS: 0.9, ampR: 180, portamento: 60, bass: 3 }),
      preset('ottomila', 'Warm pad', { name: 'Slow pad', ctrl1: 0.4, cutoff: 900, ampA: 1500, ampR: 3400, filterR: 3200, lfo1Rate: 0.15, lfo1Filter: 0.7, fxLevel: 0.8 }),
      preset('ottomila', 'Ring bell', { name: 'Glass', ring: false, osc2Range: 12, osc2Fine: 7, balance: -0.4, cutoff: 2600, filterEnvDepth: 1.2, filterD: 900, ampD: 1500, ampS: 0, ampR: 1300, fx: 'chorus', fxLevel: 0.7, delayTime: 265, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Super saw lead', { name: 'Soft saws', ctrl1: 0.45, ctrl2: 0.8, cutoff: 1300, resonance: 0.1, filterEnvDepth: 1, filterA: 200, ampA: 120, ampR: 1200, fxLevel: 0.7, delayTime: 529, delayFeedback: 0.45, delayLevel: 0.35 }),
    ],
    sends: [{ params: { decay: 7, size: 1.8, predelay: 30 } }, { params: { sync: 1, rows: 6, feedback: 0.45, tone: 0.4 } }],
    patterns: [
      { rows: R, tracks: [halfKick(), halfSnare(), slowHats(), empty(), empty(), pad(), glass(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), ride(), sub(), pad(), glass(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), ride(), sub(), pad(), glass(), tune()] },
      { rows: R, tracks: [empty(), empty(), slowHats(), ride(), empty(), pad(), glass(), tune()] },
    ],
    orders: [0, 1, 2, 3, 1, 2],
    restart: 0,
  });
}
