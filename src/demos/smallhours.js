// "Small Hours" — uplifting trance on the Ottomila synth, 134 BPM, B minor
// (G D A Bm). A plucked arpeggio with delay, a bell that plays the tune
// alone in the breakdown, a snare roll, then the super saw takes the tune
// over chords in a 3+3+2 rhythm.

import { makeSong, preset, hits, line, notes, repeat, pitch, chordTones, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, PLUCK = 4, LEAD = 5, BELL = 6, CHORD = 7;
const CHORDS = [[55, 'H47'], [50, 'H47'], [57, 'H47'], [59, 'H37']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 0C', 'A-4 01 26', 'F#4 01 12']);

// Sixteenth snares that swell over the last bar of the breakdown.
function roll() {
  const list = [];
  for (let s = 0; s < 16; s++) list.push([48 + s, 'D-4', (8 + s * 3).toString(16).toUpperCase().padStart(2, '0')]);
  return notes(R, list, KIT);
}

// Two offbeat sixteenths a beat, the second softer.
function bass() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = pitch(bassNote(chord));
    for (let beat = 0; beat < 4; beat++) list.push([bar * 16 + beat * 4 + 2, root], [bar * 16 + beat * 4 + 3, root, '2A']);
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function pluck() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    const shape = [a, b, c, a + 12, c, b, c, a + 12];
    for (let s = 0; s < 16; s++) list.push([bar * 16 + s, pitch(shape[s % 8]), s % 4 ? '26' : '..']);
  });
  return notes(R, list, PLUCK);
}

const tune = (inst) => line(R, [
  'B-5 - - - - - A-5 - G-5 - - - D-5 - - -',
  'F#5 - - - - - E-5 - D-5 - - - A-4 - - -',
  'E-5 - - - - - C#5 - E-5 - - - A-5 - - -',
  'F#5 - - - - - D-5 - F#5 - - - B-5 - = -',
].join(' '), inst, 1);

function chords(vol) {
  const list = [];
  CHORDS.forEach(([root, h], bar) => {
    for (const s of [0, 6, 12]) list.push([bar * 16 + s, pitch(root + 12), s ? vol : '..', h]);
    list.push([bar * 16 + 15, '===']);
  });
  return notes(R, list, CHORD);
}

export function smallhours() {
  return makeSong({
    title: 'Small Hours',
    bpm: 134,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.35, 0] },
      { name: 'Hats', volume: 0.7, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.5, sends: [0.5, 0] },
      { name: 'Pluck', volume: 0.5, pan: -0.25, sends: [0.35, 0] },
      { name: 'Lead', volume: 0.5, pan: 0.1, sends: [0.45, 0] },
      { name: 'Chords', volume: 0.4, pan: 0.2, sends: [0.35, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Offbeat bass', cutoff: 320, filterEnvDepth: 2.8, portamento: 0, legato: false }),
      preset('ottomila', 'Warm pad', { name: 'Wide pad', ctrl1: 0.45, cutoff: 1000 }),
      preset('ottomila', 'Trance pluck', { name: 'Delay pluck', cutoff: 700, filterEnvDepth: 3.8, ampD: 260, delayTime: 336, delayFeedback: 0.45, delayLevel: 0.4 }),
      preset('ottomila', 'Super saw lead', { name: 'Anthem lead', ctrl1: 0.6, ctrl2: 0.85, cutoff: 3000, ampA: 8, ampR: 320, delayTime: 336, delayLevel: 0.3, fxLevel: 0.5 }),
      preset('ottomila', 'Ring bell', { name: 'Glass bell', ampD: 1800, ampR: 1600, delayTime: 336, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Super saw lead', { name: 'Saw chords', ctrl1: 0.5, cutoff: 1500, filterEnvDepth: 2.5, filterD: 320, filterS: 0.25, ampR: 220 }),
    ],
    sends: [{ params: { decay: 5.5, size: 1.6 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), empty(), pad(), pluck(), empty(), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), empty(), empty()] },
      { rows: R, tracks: [empty(), empty(), empty(), empty(), pad(), empty(), tune(BELL), empty()] },
      { rows: R, tracks: [empty(), roll(), empty(), empty(), pad(), pluck(), tune(BELL), chords('24')] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), pluck(), tune(LEAD), chords('30')] },
    ],
    orders: [0, 1, 2, 3, 4, 4, 1],
    restart: 1,
  });
}
