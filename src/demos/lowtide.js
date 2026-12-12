// "Low Tide" — ambient on the Ottomila synth, 60 BPM, D major (Dmaj7
// Gmaj7 Bm7 Aadd9, eight seconds each). No drums: a cross-modulated drone
// on D, a slow pad, wind, bells that drop chord notes at uneven moments and
// a far voice that crosses once.

import { makeSong, preset, line, notes, pitch, chordTones } from './compose.js';

const R = 128;
const DRONE = 1, PAD = 2, WIND = 3, BELL = 4, VOICE = 5;
const CHORDS = [[50, 'H7B'], [55, 'H4B'], [47, 'H3A'], [45, 'H7E']];

const empty = () => new Array(R).fill('');
const drone = () => notes(R, [[0, 'D-2'], [64, 'D-2', '30']], DRONE);
const pad = () => notes(R, CHORDS.map(([root, h], k) => [k * 32, pitch(root), '..', h]), PAD);
const wind = () => notes(R, [[0, 'C-5'], [56, '==='], [64, 'G-5', '30'], [120, '===']], WIND);

function bells() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 24);
    list.push([k * 32 + 4, pitch(c)], [k * 32 + 13, pitch(a + 12), '28'], [k * 32 + 19, pitch(b), '30'], [k * 32 + 27, pitch(c), '20']);
  });
  return notes(R, list, BELL);
}

const voice = () => line(R, [
  'F#5 - - - E-5 - D-5 -',
  'B-4 - - - D-5 - - -',
  'F#5 - - - A-5 - - -',
  'E-5 - - - - - = -',
].join(' '), VOICE, 4);

export function lowtide() {
  return makeSong({
    title: 'Low Tide',
    bpm: 60,
    tracks: [
      { name: 'Drone', volume: 0.6, sends: [0.4, 0] },
      { name: 'Pad', volume: 0.7, sends: [0.6, 0] },
      { name: 'Wind', volume: 0.45, pan: -0.3, sends: [0.5, 0] },
      { name: 'Bells', volume: 0.55, pan: 0.25, sends: [0.7, 0.4] },
      { name: 'Voice', volume: 0.45, pan: -0.1, sends: [0.7, 0.35] },
    ],
    instruments: [
      preset('ottomila', 'Cross-mod drone', { name: 'Tide drone' }),
      preset('ottomila', 'Warm pad', { name: 'Slow pad', ctrl1: 0.4, cutoff: 850, ampA: 2500, ampR: 4500, filterA: 3000, filterR: 4000, lfo1Rate: 0.1, lfo1Filter: 0.7, fxLevel: 0.8 }),
      preset('ottomila', 'Wind', { name: 'Shore wind', ampA: 3000, ampR: 4000 }),
      preset('ottomila', 'Ring bell', { name: 'Drop bell', cutoff: 4000, ampD: 3000, ampR: 2800, delayTime: 750, delayFeedback: 0.6, delayLevel: 0.5 }),
      preset('ottomila', 'Feedback lead', { name: 'Far voice', ctrl2: 0.6, cutoff: 1600, portamento: 400, lfo1Fade: 800, ampA: 400, ampR: 2500, fx: 'chorus', fxLevel: 0.5, delayTime: 750, delayFeedback: 0.5, delayLevel: 0.4 }),
    ],
    sends: [{ params: { decay: 7, size: 1.8, predelay: 40 } }, { params: { sync: 1, rows: 6, feedback: 0.5, tone: 0.35 } }],
    patterns: [
      { rows: R, tracks: [drone(), pad(), wind(), empty(), empty()] },
      { rows: R, tracks: [drone(), pad(), wind(), bells(), empty()] },
      { rows: R, tracks: [drone(), pad(), empty(), bells(), voice()] },
    ],
    orders: [0, 1, 2, 1],
    restart: 1,
  });
}
