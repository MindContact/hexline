// "Slow Orbit" — space ambient on the Ottomila synth, 72 BPM, A minor
// (Am7 Fmaj7 Cmaj7 Em7). A sub under a pad, a short arpeggio at the start
// of each chord that the delay carries on, glass notes high up on a cycle
// of five rows, and a voice that glides between long notes.

import { makeSong, preset, line, notes, pitch, chordTones, bassNote } from './compose.js';

const R = 128;
const SUB = 1, PAD = 2, CASCADE = 3, VOICE = 4, GLASS = 5, WIND = 6;
const CHORDS = [[57, 'H3A'], [53, 'H4B'], [48, 'H4B'], [52, 'H3A']];

const empty = () => new Array(R).fill('');
const sub = () => notes(R, CHORDS.map((chord, k) => [k * 32, pitch(bassNote(chord))]), SUB);
const pad = () => notes(R, CHORDS.map(([root, h], k) => [k * 32, pitch(root), '..', h]), PAD);
const wind = () => notes(R, [[0, 'E-5'], [58, '==='], [64, 'A-4', '30'], [122, '===']], WIND);

function cascade() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    [a, b, c, a + 12, b + 12, c + 12].forEach((n, i) => list.push([k * 32 + i * 3, pitch(n), i % 2 ? '26' : '30']));
  });
  return notes(R, list, CASCADE);
}

// A minor pentatonic, two octaves up; the order never lines up with the bar.
function glass() {
  const scale = [93, 96, 98, 100, 103];
  const list = [];
  for (let n = 0; n * 5 + 2 < R; n++) list.push([n * 5 + 2, pitch(scale[(n * 3) % 5]), n % 3 ? '18' : '26']);
  return notes(R, list, GLASS);
}

const voice = () => line(R, [
  'E-5 - - - C-5 - - -',
  'A-4 - - - C-5 - E-5 -',
  'G-5 - - - E-5 - - -',
  'D-5 - - - B-4 - = -',
].join(' '), VOICE, 4);

export function sloworbit() {
  return makeSong({
    title: 'Slow Orbit',
    bpm: 72,
    tracks: [
      { name: 'Sub', volume: 0.7 },
      { name: 'Pad', volume: 0.7, sends: [0.6, 0] },
      { name: 'Cascade', volume: 0.5, pan: 0.25, sends: [0.6, 0.35] },
      { name: 'Voice', volume: 0.45, pan: -0.1, sends: [0.7, 0.35] },
      { name: 'Glass', volume: 0.4, pan: -0.35, sends: [0.7, 0.4] },
      { name: 'Wind', volume: 0.4, pan: 0.3, sends: [0.5, 0] },
    ],
    instruments: [
      preset('ottomila', 'Square bass', { name: 'Deep sub', osc1: 'triangle', osc2: 'saw', osc2Range: 0, balance: -0.8, cutoff: 300, resonance: 0.1, filterEnvDepth: 0.5, ampA: 600, ampS: 0.9, ampR: 2500, portamento: 300, bass: 3 }),
      preset('ottomila', 'Warm pad', { name: 'Orbit pad', ctrl1: 0.42, cutoff: 900, ampA: 2200, ampR: 4200, filterA: 2800, filterR: 4000, lfo1Rate: 0.12, lfo1Filter: 0.7, fxLevel: 0.8 }),
      preset('ottomila', 'Trance pluck', { name: 'Cascade', ctrl1: 0.3, ctrl2: 0.6, cutoff: 750, resonance: 0.2, filterEnvDepth: 3, filterD: 500, ampD: 900, ampR: 900, delayTime: 625, delayFeedback: 0.65, delayLevel: 0.55, fxLevel: 0.5 }),
      preset('ottomila', 'Feedback lead', { name: 'Far voice', ctrl2: 0.6, cutoff: 1700, portamento: 350, lfo1Fade: 700, ampA: 300, ampR: 2200, fx: 'chorus', fxLevel: 0.5, delayTime: 625, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Ring bell', { name: 'Glass', cutoff: 3500, ampD: 1800, ampR: 1800, delayTime: 417, delayFeedback: 0.55, delayLevel: 0.45 }),
      preset('ottomila', 'Wind', { name: 'Solar wind', ampA: 3000, ampR: 4000, fxLevel: 0.7 }),
    ],
    sends: [{ params: { decay: 7, size: 1.8, predelay: 40 } }, { params: { sync: 1, rows: 6, feedback: 0.5, tone: 0.35 } }],
    patterns: [
      { rows: R, tracks: [empty(), pad(), empty(), empty(), glass(), wind()] },
      { rows: R, tracks: [sub(), pad(), cascade(), empty(), empty(), empty()] },
      { rows: R, tracks: [sub(), pad(), cascade(), voice(), glass(), empty()] },
      { rows: R, tracks: [empty(), pad(), empty(), voice(), empty(), wind()] },
    ],
    orders: [0, 1, 2, 3, 2],
    restart: 1,
  });
}
