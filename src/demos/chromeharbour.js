// "Chrome Harbour" — dark synthwave on the Ottomila synth, 100 BPM,
// E minor (Em C Am B). A distorted sixteenth bass that leaves the kick
// alone, a hoover that swells under the chords, stabs on the offbeats and
// a sync lead; the breakdown keeps only the bass, half as busy.

import { makeSong, preset, hits, line, notes, pitch, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, STAB = 4, LEAD = 5, HOOVER = 6;
const CHORDS = [[52, 'H37'], [48, 'H47'], [57, 'H37'], [59, 'H47']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...x...x...x...', 'C-4', KIT);
const snare = () => hits(R, '....x.......x...', 'D-4', KIT);
const clap = () => hits(R, '....x.......x..o', 'D#4', KIT);
const hats = () => hits(R, '..x...x...x...xo', 'A-4', KIT, { soft: 0x18 });
const toms = () => notes(R, [[52, 'G-4'], [54, 'G-4', '30'], [56, 'F-4'], [58, 'F-4', '30'], [60, 'E-4'], [61, 'E-4', '28'], [62, 'E-4'], [63, 'E-4']], KIT);

function bass(busy) {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = bassNote(chord);
    for (let beat = 0; beat < 4; beat++) {
      const at = bar * 16 + beat * 4;
      if (busy) list.push([at + 1, pitch(root), '2C'], [at + 2, pitch(root)], [at + 3, pitch(beat === 3 ? root + 12 : root), '30']);
      else list.push([at + 2, pitch(root)]);
    }
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function stabs() {
  const list = [];
  CHORDS.forEach(([root, h], bar) => {
    for (const s of [3, 6, 11, 14]) list.push([bar * 16 + s, pitch(root + 12), s % 2 ? '..' : '30', h], [bar * 16 + s + 1, '===']);
  });
  return notes(R, list, STAB);
}

const hoover = () => line(R, 'E-3 - - - - - - - C-3 - - - - - - - A-2 - - - - - - - B-2 - - - D#3 - - =', HOOVER, 2);

const tune = () => line(R, [
  'B-4 - - - E-5 - - G-5 - - F#5 - E-5 - - -',
  'E-5 - - - G-5 - - C-6 - - B-5 - G-5 - - -',
  'A-5 - - - - - G-5 - E-5 - - - C-5 - E-5 -',
  'F#5 - - - - - D#5 - F#5 - - - B-5 - = -',
].join(' '), LEAD, 1);

export function chromeharbour() {
  return makeSong({
    title: 'Chrome Harbour',
    bpm: 100,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Snare', volume: 0.9, sends: [0.55, 0] },
      { name: 'Hats', volume: 0.5, pan: 0.2 },
      { name: 'Bass', volume: 0.7 },
      { name: 'Pad', volume: 0.45, sends: [0.4, 0] },
      { name: 'Stabs', volume: 0.4, pan: -0.25, sends: [0.4, 0] },
      { name: 'Lead', volume: 0.45, pan: 0.1, sends: [0.4, 0] },
      { name: 'Hoover', volume: 0.4, sends: [0.4, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Grit bass', osc1: 'saw', balance: -0.4, cutoff: 350, resonance: 0.35, filterEnvDepth: 3, filterD: 150, ampD: 200, ampS: 0.4, ampR: 60, portamento: 0, legato: false, fx: 'distortion', fxLevel: 0.3 }),
      preset('ottomila', 'Warm pad', { name: 'Cold pad', cutoff: 800, resonance: 0.2 }),
      preset('ottomila', 'Super saw lead', { name: 'Stabs', ctrl1: 0.45, cutoff: 1200, filterEnvDepth: 2.8, filterD: 200, filterS: 0.1, ampR: 180, delayTime: 450, delayLevel: 0.25 }),
      preset('ottomila', 'Sync lead', { name: 'Sync lead', osc2Range: 12, portamento: 80, fxLevel: 0.3, delayTime: 450, delayFeedback: 0.45, delayLevel: 0.3 }),
      preset('ottomila', 'Hoover', { name: 'Swell', cutoff: 1400, filterEnvDepth: 1.5, filterA: 900, ampA: 500, ampR: 800, portamento: 200 }),
    ],
    sends: [{ params: { decay: 3.5, size: 1.4 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), bass(false), pad(), empty(), empty(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(true), pad(), stabs(), empty(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), bass(true), pad(), stabs(), tune(), empty()] },
      { rows: R, tracks: [empty(), toms(), empty(), bass(false), pad(), empty(), empty(), hoover()] },
      { rows: R, tracks: [kick(), clap(), hats(), bass(true), pad(), stabs(), tune(), hoover()] },
    ],
    orders: [0, 1, 2, 3, 4, 4],
    restart: 1,
  });
}
