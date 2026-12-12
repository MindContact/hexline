// "Paper Lanterns" — uplifting trance on the Ottomila synth, 136 BPM,
// C sharp minor (C#m A E B). Gated super saw chords, a bass that jumps the
// octave, bells that fall in dotted eighths, a feedback lead that sings the
// tune in the breakdown over a rising wind, and the super saw that answers.

import { makeSong, preset, hits, line, notes, repeat, pitch, chordTones, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, GATE = 4, LEAD = 5, SING = 6, BELL = 7, WIND = 8;
const CHORDS = [[49, 'H37'], [45, 'H47'], [52, 'H47'], [47, 'H47']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', 'F#4 01 0A', 'A-4 01 24', 'F#4 01 10']);

function bass() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = bassNote(chord);
    for (let beat = 0; beat < 4; beat++) {
      const at = bar * 16 + beat * 4;
      list.push([at + 1, pitch(root), '28'], [at + 2, pitch(root)], [at + 3, pitch(root + 12), '2C']);
    }
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function gate() {
  const rhythm = 'x.xx.xx.x.xx.xx.';
  const list = [];
  CHORDS.forEach(([root, h], bar) => {
    for (let s = 0; s < 16; s++) if (rhythm[s] === 'x') list.push([bar * 16 + s, pitch(root + 12), s % 4 ? '2A' : '..', h]);
  });
  return notes(R, list, GATE);
}

// Chord notes falling from the top, one every three rows.
function bells() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 24);
    const shape = [a + 12, c, b, a, c - 12, b];
    for (let k = 0; k * 3 < 16; k++) list.push([bar * 16 + k * 3, pitch(shape[k]), k ? '28' : '34']);
  });
  return notes(R, list, BELL);
}

const tune = (inst, octave) => line(R, [
  'G#5 - - - E-5 - - - G#5 - - F#5 - - E-5 -',
  'E-5 - - - C#5 - - - E-5 - - F#5 - - G#5 -',
  'B-5 - - - G#5 - - - B-5 - - A-5 - - G#5 -',
  'F#5 - - - D#5 - - - F#5 - - - B-4 - = -',
].join(' ').replace(/\d/g, (d) => String(Number(d) + octave)), inst, 1);

const wind = () => notes(R, [[0, 'C-5'], [62, '===']], WIND);

export function paperlanterns() {
  return makeSong({
    title: 'Paper Lanterns',
    bpm: 136,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.35, 0] },
      { name: 'Hats', volume: 0.7, pan: 0.2 },
      { name: 'Bass', volume: 0.7 },
      { name: 'Pad', volume: 0.5, sends: [0.5, 0] },
      { name: 'Gate', volume: 0.4, pan: -0.2, sends: [0.3, 0] },
      { name: 'Lead', volume: 0.5, pan: 0.1, sends: [0.45, 0] },
      { name: 'Bells', volume: 0.45, pan: 0.3, sends: [0.5, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Octave bass', cutoff: 300, filterEnvDepth: 3, portamento: 0, legato: false, ampR: 60 }),
      preset('ottomila', 'Warm pad', { name: 'Wide pad', ctrl1: 0.42, cutoff: 1000 }),
      preset('ottomila', 'Super saw lead', { name: 'Gated saws', ctrl1: 0.5, cutoff: 1400, filterEnvDepth: 2.2, filterD: 120, filterS: 0, ampD: 140, ampS: 0, ampR: 90, delayTime: 331, delayLevel: 0.2 }),
      preset('ottomila', 'Super saw lead', { name: 'Anthem lead', ctrl1: 0.6, ctrl2: 0.85, cutoff: 3000, ampA: 8, ampR: 320, delayTime: 331, delayLevel: 0.3, fxLevel: 0.5 }),
      preset('ottomila', 'Feedback lead', { name: 'Singing lead', portamento: 110, lfo1Fade: 300, delayTime: 441, delayLevel: 0.35, fxLevel: 0.1 }),
      preset('ottomila', 'Ring bell', { name: 'Falling bells', ampD: 1200, ampR: 1100, delayTime: 331, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Wind', { name: 'Rising wind', ampA: 6000, cutoff: 500, filterEnvDepth: 3, filterA: 6500, filterS: 1, lfo1Filter: 0.5 }),
    ],
    sends: [{ params: { decay: 5.5, size: 1.6 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), bass(), empty(), empty(), empty(), bells()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), gate(), empty(), bells()] },
      { rows: R, tracks: [empty(), empty(), empty(), empty(), pad(), wind(), tune(SING, -1), bells()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(), pad(), gate(), tune(LEAD, 0), bells()] },
    ],
    orders: [0, 1, 2, 3, 3, 1],
    restart: 1,
  });
}
