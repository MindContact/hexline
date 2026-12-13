// "Tape Sunset" — slow, dreamy synthwave on the Ottomila synth, 86 BPM,
// F major (Fmaj7 Am7 Dm7 Bbmaj7). A round bass in eighths, detuned keys
// that wobble like worn tape, a pad, and a soft lead with portamento.

import { makeSong, preset, hits, line, notes, pitch, chordTones, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, KEYS = 4, LEAD = 5, BELL = 6;
const CHORDS = [[53, 'H4B'], [57, 'H3A'], [50, 'H3A'], [46, 'H4B']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x.........x.....', 'C-4', KIT);
const snare = () => hits(R, '....x.......x...', 'D-4', KIT);
const hats = () => hits(R, 'o.g.o.g.o.g.o.gg', 'F#4', KIT, { soft: 0x16, ghost: 0x0a });
const toms = () => notes(R, [[58, 'G-4', '30'], [60, 'F-4', '30'], [62, 'E-4']], KIT);

function bass() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = bassNote(chord);
    const at = bar * 16;
    list.push([at, pitch(root)], [at + 4, pitch(root), '30'], [at + 6, pitch(root), '28'], [at + 8, pitch(root)], [at + 12, pitch(root + 7), '30'], [at + 14, pitch(root + 12), '2C']);
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function keys() {
  const list = [];
  CHORDS.forEach(([root, h], bar) => {
    list.push([bar * 16 + 2, pitch(root + 12), '..', h], [bar * 16 + 7, pitch(root + 12), '28', h], [bar * 16 + 10, pitch(root + 12), '30', h]);
  });
  return notes(R, list, KEYS);
}

function bells() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 24);
    list.push([bar * 16 + 4, pitch(c)], [bar * 16 + 8, pitch(b), '28'], [bar * 16 + 12, pitch(a + 12), '24']);
  });
  return notes(R, list, BELL);
}

const tune = () => line(R, [
  'A-4 - - - C-5 - - - E-5 - - - D-5 - C-5 -',
  'C-5 - - - - - - - E-5 - - - G-5 - - -',
  'F-5 - - - - - E-5 - D-5 - - - A-4 - - -',
  'D-5 - - - - - C-5 - A-4 - - - - - = -',
].join(' '), LEAD, 1);

export function tapesunset() {
  return makeSong({
    title: 'Tape Sunset',
    bpm: 86,
    tracks: [
      { name: 'Kick', volume: 0.9 },
      { name: 'Snare', volume: 0.85, sends: [0.65, 0] },
      { name: 'Hats', volume: 0.5, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.5, sends: [0.5, 0] },
      { name: 'Keys', volume: 0.5, pan: -0.2, sends: [0.45, 0] },
      { name: 'Lead', volume: 0.45, pan: 0.1, sends: [0.5, 0] },
      { name: 'Bells', volume: 0.4, pan: 0.3, sends: [0.6, 0] },
    ],
    instruments: [
      preset('drums', 'Kit analog boom'),
      preset('ottomila', 'Square bass', { name: 'Round bass', osc1: 'triangle', osc2: 'saw', osc2Range: 0, balance: -0.5, cutoff: 380, resonance: 0.2, filterEnvDepth: 1.8, filterD: 300, ampD: 500, ampS: 0.6, ampR: 150, portamento: 0, legato: false }),
      preset('ottomila', 'Warm pad', { name: 'Dusk pad', cutoff: 900, ampR: 2600 }),
      // LFO 2 bends every note together, slowly: the wobble of worn tape.
      preset('ottomila', 'Ring bell', { name: 'Tape keys', ring: false, osc2Range: 12, osc2Fine: 8, balance: -0.5, cutoff: 1600, filterEnvDepth: 1.5, filterD: 700, ampD: 1800, ampS: 0.2, ampR: 900, lfo2Rate: 0.7, lfo2Pitch: 0.12, fx: 'chorus', fxLevel: 0.7, delayTime: 523, delayFeedback: 0.4, delayLevel: 0.25 }),
      preset('ottomila', 'Super saw lead', { name: 'Soft lead', ctrl1: 0.3, ctrl2: 0.5, cutoff: 1300, filterEnvDepth: 1.2, filterA: 80, ampA: 40, ampR: 600, mono: true, legato: true, portamento: 90, lfo1Rate: 5, lfo1Fade: 500, lfo1Pitch: 0.12, lfo2Rate: 0.7, lfo2Pitch: 0.08, fxLevel: 0.6, delayTime: 523, delayFeedback: 0.45, delayLevel: 0.35 }),
      preset('ottomila', 'Ring bell', { name: 'Bell', ampD: 1600, ampR: 1500, delayTime: 523, delayFeedback: 0.5, delayLevel: 0.4 }),
    ],
    sends: [{ params: { decay: 4.5, size: 1.6 } }, {}],
    patterns: [
      { rows: R, tracks: [empty(), empty(), hats(), empty(), pad(), keys(), empty(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(), pad(), keys(), empty(), bells()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(), pad(), keys(), tune(), empty()] },
      { rows: R, tracks: [empty(), toms(), empty(), bass(), pad(), empty(), tune(), bells()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(), pad(), keys(), tune(), bells()] },
    ],
    orders: [0, 1, 2, 3, 4, 1],
    restart: 1,
  });
}
