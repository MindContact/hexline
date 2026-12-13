// "Acid Rain" — acid on the Ottomila synth, 128 BPM, A minor. One bass
// pattern of sixteen steps, with slides, repeats for the whole song; what
// changes is the filter: cutoff and resonance are envelopes, different in
// every pattern, as a hand on the two knobs would be. The hats move from
// side to side in steps.

import { makeSong, preset, hits, roll, envelope, trackTarget, ottomilaTarget } from './compose.js';

// Speed 3: a row is a thirty-second, a step of the line two rows, so a
// note can stop short of the next one or run into it.
const R = 128;
const STEP = 2;
const KIT = 1, ACID = 2, STAB = 3;
const T = { kick: 0, clap: 1, hats: 2, acid: 3, stabs: 4 };

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x.......', 'C-4', KIT);
const clap = () => hits(R, '........x...............x.......', 'D#4', KIT);
const hats = () => hits(R, '....x...', 'A-4', KIT);
const ticks = () => hits(R, 'g.o.g.o.', 'F#4', KIT, { soft: 0x16, ghost: 0x0a });

// A mono legato patch: a note that touches the next one slides into it
// without striking again; the others stop a row early and the next strikes.
// [step, note, steps, accent, slide]
const LINE = [
  [0, 'A-1', 1, 1, 0], [1, 'A-1', 1, 0, 0], [2, 'A-2', 2, 1, 1], [4, 'A-1', 1, 0, 0], [5, 'C-2', 2, 0, 1], [7, 'A-1', 1, 1, 0],
  [8, 'E-2', 1, 0, 0], [9, 'A-1', 1, 0, 0], [10, 'G-2', 3, 1, 1], [13, 'A-2', 1, 0, 1], [14, 'D-2', 1, 1, 0], [15, 'E-2', 1, 0, 0],
];
function acid() {
  const list = [];
  for (let bar = 0; bar < R / (16 * STEP); bar++) {
    for (const [s, note, steps, accent, slide] of LINE) {
      list.push([(bar * 16 + s) * STEP, note, steps * STEP - (slide ? 0 : 1), accent ? 0x40 : 0x2a]);
    }
  }
  return roll(R, list, ACID);
}

function stabs() {
  const lines = empty();
  for (let bar = 0; bar < R / (16 * STEP); bar++) {
    const root = bar % 4 === 3 ? 'G-4' : 'A-4';
    for (const s of [6, 12]) {
      lines[(bar * 16 + s) * STEP] = `${root} 03 ${s === 6 ? '..' : '28'} ${bar % 4 === 3 ? 'H47' : 'H37'}`;
      lines[(bar * 16 + s + 1) * STEP] = '===';
    }
  }
  return lines;
}

// Points are written in steps of the line, like the notes.
const steps = (points) => points.map(([s, v]) => [Math.min(R - 1, s * STEP), v]);
const cutoff = ottomilaTarget(ACID, 'Acid', 'cutoff', { min: 100, max: 3000 });
const resonance = ottomilaTarget(ACID, 'Acid', 'resonance');
const knobs = (cut, res) => [envelope(T.acid, cutoff, steps(cut)), envelope(T.acid, resonance, steps(res))];
const hatPan = () => envelope(T.hats, trackTarget.pan(T.hats), steps([[0, -0.6], [16, 0.6], [32, -0.3], [48, 0.3]]), 'step');

export function acidrain() {
  return makeSong({
    title: 'Acid Rain',
    bpm: 128,
    speed: 3,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.55 },
      { name: 'Acid', volume: 0.7, sends: [0.1, 0] },
      { name: 'Stabs', volume: 0.4, pan: 0.2, sends: [0.4, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', {
        name: 'Acid', osc1: 'saw', balance: -1, cutoff: 250, resonance: 0.6, filterSlope: 24, filterEnvDepth: 2.6,
        filterD: 140, filterS: 0, ampD: 220, ampS: 0.6, ampR: 60, keyFollow: 0.4, portamento: 55, fx: 'distortion', fxLevel: 0.2,
        delayTime: 351, delayFeedback: 0.35, delayLevel: 0.12,
      }),
      preset('ottomila', 'Super saw lead', { name: 'Stabs', ctrl1: 0.4, cutoff: 1400, filterEnvDepth: 2.4, filterD: 160, filterS: 0.1, ampR: 160, delayTime: 351, delayLevel: 0.3 }),
    ],
    sends: [{ params: { decay: 2.8, size: 1.2 } }, {}],
    patterns: [
      // Closed and dry.
      { rows: R, tracks: [kick(), empty(), ticks(), acid(), empty()], envelopes: knobs([[0, 180], [63, 320]], [[0, 0.45]]) },
      // The cutoff climbs, the resonance follows it.
      { rows: R, tracks: [kick(), clap(), hats(), acid(), empty()], envelopes: [...knobs([[0, 320], [48, 1100], [63, 700]], [[0, 0.5], [48, 0.8], [63, 0.7]]), hatPan()] },
      // Wide open, then a dive and back in the last bar.
      { rows: R, tracks: [kick(), clap(), hats(), acid(), stabs()], envelopes: [...knobs([[0, 700], [32, 2400], [48, 2400], [56, 300], [63, 1800]], [[0, 0.7], [32, 0.88], [56, 0.9], [63, 0.75]]), hatPan()] },
      // No drums: a slow wave on the cutoff, resonance at the edge.
      { rows: R, tracks: [empty(), empty(), ticks(), acid(), stabs()], envelopes: knobs([[0, 1800], [16, 400], [32, 1500], [48, 350], [63, 2600]], [[0, 0.85], [63, 0.92]]) },
    ],
    orders: [0, 1, 2, 3, 2, 1],
    restart: 1,
  });
}
