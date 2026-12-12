// "Night Drive" — progressive trance on the Ottomila synth, 128 BPM,
// A minor (Am G F Em). A rolling sixteenth bass, a delayed pluck that
// opens its filter over the song, a pad and a bell motif.

import { makeSong, preset, hits, line, notes, repeat } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, PAD = 3, PLUCK = 4, BELL = 5, OPEN = 6;

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => repeat(R, ['', '', 'A-4 01 28', '']);
const shaker = () => repeat(R, ['F#4 01 0A', 'F#4 01 06', '', 'F#4 01 0E']);
const roots = ['A-1', 'G-1', 'F-1', 'E-1'];

// Sixteenths that leave the kick alone, with an octave on the last step.
function bass() {
  const list = [];
  roots.forEach((root, bar) => {
    const up = root.slice(0, 2) + (Number(root[2]) + 1);
    for (let beat = 0; beat < 4; beat++) {
      const at = bar * 16 + beat * 4;
      list.push([at + 1, root, '30'], [at + 2, root], [at + 3, beat === 3 ? up : root, '34']);
    }
  });
  return notes(R, list, BASS);
}

function pad() {
  return notes(R, [[0, 'A-3', '..', 'H37'], [16, 'G-3', '..', 'H47'], [32, 'F-3', '..', 'H47'], [48, 'E-3', '..', 'H37']], PAD);
}

// A three-note figure against the four of the bar: it comes round every
// three steps and lets the delay fill the rest.
function pluck(inst) {
  const shapes = [['A-4', 'E-5', 'C-5'], ['G-4', 'D-5', 'B-4'], ['F-4', 'C-5', 'A-4'], ['E-4', 'B-4', 'G-4']];
  const list = [];
  shapes.forEach((shape, bar) => {
    for (let s = 0; s < 16; s += 2) list.push([bar * 16 + s, shape[(s / 2) % 3], s % 4 ? '28' : '..']);
  });
  return notes(R, list, inst);
}

function bell() {
  return line(R, [
    'E-6 - - - - - C-6 - - - - - B-5 - - -',
    'D-6 - - - - - B-5 - - - - - G-5 - - -',
    'C-6 - - - - - A-5 - - - - - G-5 - - -',
    'B-5 - - - - - G-5 - - - E-5 - - - = -',
  ].join(' '), BELL, 1);
}

export function progressive() {
  const pluckPatch = { ctrl1: 0.4, delayTime: 351, delayFeedback: 0.5, delayLevel: 0.4, ampD: 300 };
  return makeSong({
    title: 'Night Drive',
    bpm: 128,
    tracks: [
      { name: 'Kick', volume: 1 },
      { name: 'Clap', volume: 0.8, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.75, pan: 0.2 },
      { name: 'Shaker', volume: 0.6, pan: -0.3 },
      { name: 'Bass', volume: 0.8 },
      { name: 'Pad', volume: 0.45, sends: [0.4, 0] },
      { name: 'Pluck', volume: 0.6, pan: -0.15, sends: [0.25, 0] },
      { name: 'Bell', volume: 0.5, pan: 0.25, sends: [0.5, 0] },
    ],
    instruments: [
      preset('drums', 'Kit electro tight'),
      preset('ottomila', 'Square bass', { name: 'Rolling bass', cutoff: 320, filterD: 140, ampS: 0.5, portamento: 0, legato: false }),
      preset('ottomila', 'Warm pad', { name: 'Night pad', cutoff: 700, lfo1Filter: 0.7 }),
      preset('ottomila', 'Trance pluck', { name: 'Closed pluck', ...pluckPatch, cutoff: 380, filterEnvDepth: 3 }),
      preset('ottomila', 'Ring bell', { name: 'Far bell', delayTime: 468, delayLevel: 0.35 }),
      preset('ottomila', 'Trance pluck', { name: 'Open pluck', ...pluckPatch, cutoff: 900, filterEnvDepth: 5, resonance: 0.35 }),
    ],
    sends: [{ params: { decay: 4, size: 1.4 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), empty(), shaker(), bass(), empty(), pluck(PLUCK), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), shaker(), bass(), pad(), pluck(PLUCK), empty()] },
      { rows: R, tracks: [kick(), clap(), hats(), shaker(), bass(), pad(), pluck(OPEN), bell()] },
      { rows: R, tracks: [empty(), empty(), empty(), shaker(), empty(), pad(), pluck(PLUCK), bell()] },
    ],
    orders: [0, 1, 2, 3, 2, 2],
    restart: 1,
  });
}
