// "First Snow" — ambient on the Ottomila synth, 80 BPM, E major pentatonic.
// Three loops of notes with lengths that share no factor (every 7, 11 and
// 17 rows) drift against each other over a pad, so the same bar never
// comes back; the patterns continue the loops where the last one stopped.

import { makeSong, preset, notes, pitch } from './compose.js';

const R = 128;
const PAD = 1, HIGH = 2, MID = 3, LOW = 4, WIND = 5;

const empty = () => new Array(R).fill('');
const pad = (chords) => notes(R, chords.map(([root, h], k) => [k * 64, pitch(root), '..', h]), PAD);
const wind = () => notes(R, [[0, 'B-4'], [112, '===']], WIND);

// A loop of notes, one every `every` rows of the whole song, seen through
// the pattern that starts at row `start`.
function loop(start, every, offset, scale, inst, vol) {
  const list = [];
  for (let row = 0; row < R; row++) {
    const at = start + row - offset;
    if (at < 0 || at % every) continue;
    const n = at / every;
    list.push([row, pitch(scale[n % scale.length]), n % 2 ? vol : '..']);
  }
  return notes(R, list, inst);
}

const high = (start) => loop(start, 7, 0, [76, 83, 80, 85, 78], HIGH, '28');
const mid = (start) => loop(start, 11, 3, [71, 76, 78], MID, '2C');
const low = (start) => loop(start, 17, 8, [52, 59, 61, 56], LOW, '30');

const HOME = [[52, 'H7E'], [49, 'H3A']];
const AWAY = [[57, 'H7E'], [49, 'H3A']];

export function firstsnow() {
  return makeSong({
    title: 'First Snow',
    bpm: 80,
    tracks: [
      { name: 'Pad', volume: 0.7, sends: [0.6, 0] },
      { name: 'High', volume: 0.5, pan: 0.35, sends: [0.7, 0.4] },
      { name: 'Mid', volume: 0.5, pan: -0.3, sends: [0.7, 0.35] },
      { name: 'Low', volume: 0.6, pan: 0.05, sends: [0.6, 0.3] },
      { name: 'Wind', volume: 0.35, pan: -0.2, sends: [0.5, 0] },
    ],
    instruments: [
      preset('ottomila', 'Warm pad', { name: 'Snow pad', ctrl1: 0.4, cutoff: 900, ampA: 2500, ampR: 4500, filterA: 3000, filterR: 4000, lfo1Rate: 0.1, lfo1Filter: 0.6, fxLevel: 0.8 }),
      preset('ottomila', 'Ring bell', { name: 'High bell', cutoff: 3800, ampD: 2200, ampR: 2200, delayTime: 563, delayFeedback: 0.55, delayLevel: 0.45 }),
      preset('ottomila', 'Ring bell', { name: 'Glass keys', ring: false, osc2Range: 12, osc2Fine: 6, balance: -0.4, cutoff: 2400, filterEnvDepth: 1.2, filterD: 1200, ampD: 2600, ampS: 0, ampR: 2400, fx: 'chorus', fxLevel: 0.7, delayTime: 563, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Ring bell', { name: 'Low keys', ring: false, osc2Range: 12, osc2Fine: 4, balance: -0.6, cutoff: 1200, filterEnvDepth: 1.5, filterD: 1500, ampA: 20, ampD: 3500, ampS: 0, ampR: 3000, fx: 'chorus', fxLevel: 0.6, delayLevel: 0 }),
      preset('ottomila', 'Wind', { name: 'Snow wind', ampA: 4000, ampR: 4500 }),
    ],
    sends: [{ params: { decay: 7, size: 1.8, predelay: 40 } }, { params: { sync: 1, rows: 6, feedback: 0.5, tone: 0.35 } }],
    patterns: [
      { rows: R, tracks: [pad(HOME), high(0), empty(), empty(), wind()] },
      { rows: R, tracks: [pad(HOME), high(128), mid(128), low(128), empty()] },
      { rows: R, tracks: [pad(AWAY), high(256), mid(256), low(256), wind()] },
      { rows: R, tracks: [pad(HOME), high(384), mid(384), low(384), empty()] },
    ],
    orders: [0, 1, 2, 3],
    restart: 1,
  });
}
