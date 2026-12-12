// "Window Seat" — dreamy liquid drum 'n bass on the Ottomila synth,
// 174 BPM, A minor (Fmaj7 G6 Am7 Em7, two bars each). An arpeggio in dotted
// eighths that the delay turns into a cascade, a feedback lead that sings
// with portamento, wind behind everything, a round sub.

import { makeSong, preset, hits, line, notes, pitch, chordTones, bassNote } from './compose.js';

const R = 128;
const KIT = 1, SUB = 2, PAD = 3, ARP = 4, LEAD = 5, WIND = 6;
const CHORDS = [[53, 'H4B'], [55, 'H79'], [57, 'H3A'], [52, 'H3A']];

const empty = () => new Array(R).fill('');
const two = (a, b) => (a + b).repeat(3) + a;
const kick = () => hits(R, two('x.........x.....', 'x.........xx....') + 'x......x..x...x.', 'C-4', KIT);
// Rim shots answer the snare instead of ghost notes.
const snare = () => hits(R, two('....x.......x...', '....x.......x...') + '....x.......x.xx', 'D-4', KIT);
const rim = () => hits(R, '.......o.o.....o.......o..o.....', 'C#4', KIT, { soft: 0x14 });
const hats = () => hits(R, 'x.ogx.ogx.ogxgog', 'F#4', KIT, { soft: 0x14, ghost: 0x0a });

const pad = () => notes(R, CHORDS.map(([root, h], k) => [k * 32, pitch(root), '..', h]), PAD);

function sub() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const root = bassNote(chord);
    const at = k * 32;
    list.push([at, pitch(root)], [at + 7, '==='], [at + 10, pitch(root)], [at + 22, pitch(root + 7), '30'], [at + 26, pitch(root)], [at + 31, '===']);
  });
  return notes(R, list, SUB);
}

// One note every three rows, up the chord and back.
function arp() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    const shape = [a, b, c, a + 12, b + 12, a + 12, c, b];
    for (let n = 0; n * 3 < 32; n++) list.push([k * 32 + n * 3, pitch(shape[n % 8]), n % 2 ? '26' : '32']);
  });
  return notes(R, list, ARP);
}

const tune = () => line(R, [
  'C-5 - - - - - A-4 - C-5 - E-5 - - - - -',
  'D-5 - - - - - B-4 - D-5 - G-5 - - - - -',
  'E-5 - - - - - C-5 - E-5 - A-5 - - - G-5 -',
  'G-5 - - - - - E-5 - D-5 - - - B-4 - = -',
].join(' '), LEAD, 2);

const wind = () => notes(R, [[0, 'C-5'], [56, '==='], [64, 'E-5'], [120, '===']], WIND);

export function windowseat() {
  return makeSong({
    title: 'Window Seat',
    bpm: 174,
    tracks: [
      { name: 'Kick', volume: 0.85 },
      { name: 'Snare', volume: 0.85, sends: [0.3, 0] },
      { name: 'Rim', volume: 0.6, pan: -0.25, sends: [0.35, 0.3] },
      { name: 'Hats', volume: 0.6, pan: 0.25 },
      { name: 'Sub', volume: 0.8 },
      { name: 'Pad', volume: 0.55, sends: [0.6, 0] },
      { name: 'Arp', volume: 0.45, pan: 0.2, sends: [0.5, 0.3] },
      { name: 'Lead', volume: 0.45, pan: -0.1, sends: [0.6, 0.3] },
    ],
    instruments: [
      preset('drums', 'Kit jungle'),
      preset('ottomila', 'Square bass', { name: 'Round sub', osc1: 'triangle', osc2: 'saw', osc2Range: 0, balance: -0.75, cutoff: 360, resonance: 0.1, filterEnvDepth: 1, ampS: 0.9, ampR: 200, portamento: 50, bass: 3 }),
      preset('ottomila', 'Warm pad', { name: 'Cloud pad', ctrl1: 0.4, cutoff: 900, ampA: 1400, ampR: 3400, filterR: 3200, lfo1Rate: 0.18, lfo1Filter: 0.6, fxLevel: 0.8 }),
      preset('ottomila', 'Trance pluck', { name: 'Cascade', ctrl1: 0.3, ctrl2: 0.6, cutoff: 800, resonance: 0.2, filterEnvDepth: 3, filterD: 400, ampD: 700, ampR: 600, delayTime: 259, delayFeedback: 0.6, delayLevel: 0.5, fxLevel: 0.5 }),
      preset('ottomila', 'Feedback lead', { name: 'Far voice', ctrl2: 0.6, cutoff: 1800, portamento: 160, lfo1Fade: 400, ampA: 60, ampR: 900, fx: 'chorus', fxLevel: 0.5, delayTime: 517, delayFeedback: 0.5, delayLevel: 0.4 }),
      preset('ottomila', 'Wind', { name: 'Wind', ampA: 2500, ampR: 3500 }),
    ],
    sends: [{ params: { decay: 7, size: 1.8, predelay: 30 } }, { params: { sync: 1, rows: 6, feedback: 0.45, tone: 0.4 } }],
    patterns: [
      { rows: R, tracks: [empty(), empty(), empty(), empty(), empty(), pad(), arp(), wind()] },
      { rows: R, tracks: [kick(), snare(), rim(), hats(), sub(), pad(), arp(), empty()] },
      { rows: R, tracks: [kick(), snare(), rim(), hats(), sub(), pad(), arp(), tune()] },
      { rows: R, tracks: [empty(), empty(), rim(), empty(), sub(), pad(), wind(), tune()] },
    ],
    orders: [0, 1, 2, 3, 2, 1],
    restart: 1,
  });
}
