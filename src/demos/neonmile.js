// "Neon Mile" — synthwave on the Ottomila synth, 112 BPM, A minor
// (Am F C G). An eighth-note bass, a snare with a long reverb on two and
// four, brass chords, an arpeggio, a sync lead with the tune and tom fills.

import { makeSong, preset, hits, line, notes, pitch, chordTones, bassNote } from './compose.js';

const R = 64;
const KIT = 1, BASS = 2, BRASS = 3, ARP = 4, LEAD = 5, PAD = 6;
const CHORDS = [[57, 'H37'], [53, 'H47'], [48, 'H47'], [55, 'H47']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x.......x.....x.', 'C-4', KIT);
const snare = () => hits(R, '....x.......x...', 'D-4', KIT);
const hats = () => hits(R, 'x.o.x.o.x.o.x.oo', 'F#4', KIT, { soft: 0x18 });

// High, mid and low tom down the last bar.
function toms() {
  return notes(R, [[56, 'G-4'], [57, 'G-4', '28'], [58, 'F-4'], [59, 'F-4', '28'], [60, 'E-4'], [61, 'E-4', '28'], [62, 'E-4'], [63, 'E-4', '30']], KIT);
}

function bass() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const root = bassNote(chord);
    for (let s = 0; s < 16; s += 2) list.push([bar * 16 + s, pitch(s === 14 ? root + 12 : root), s % 4 ? '30' : '..']);
  });
  return notes(R, list, BASS);
}

const pad = () => notes(R, CHORDS.map(([root, h], bar) => [bar * 16, pitch(root), '..', h]), PAD);

function brass() {
  const list = [];
  CHORDS.forEach(([root, h], bar) => {
    list.push([bar * 16, pitch(root + 12), '..', h], [bar * 16 + 6, pitch(root + 12), '30', h], [bar * 16 + 10, '===']);
  });
  return notes(R, list, BRASS);
}

function arp() {
  const list = [];
  CHORDS.forEach((chord, bar) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 12);
    const shape = [a, b, c, a + 12, c, b];
    for (let s = 0; s < 16; s++) list.push([bar * 16 + s, pitch(shape[s % 6]), s % 2 ? '22' : '2C']);
  });
  return notes(R, list, ARP);
}

const tune = () => line(R, [
  'E-5 - - - - - D-5 - C-5 - - - A-4 - C-5 -',
  'A-5 - - - - - G-5 - F-5 - - - C-5 - - -',
  'G-5 - - - - - E-5 - G-5 - - - C-6 - B-5 -',
  'B-5 - - - - - G-5 - D-5 - - - G-5 - = -',
].join(' '), LEAD, 1);

export function neonmile() {
  return makeSong({
    title: 'Neon Mile',
    bpm: 112,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Snare', volume: 0.9, sends: [0.6, 0] },
      { name: 'Hats', volume: 0.55, pan: 0.2 },
      { name: 'Toms', volume: 0.8, pan: -0.15, sends: [0.5, 0] },
      { name: 'Bass', volume: 0.75 },
      { name: 'Pad', volume: 0.45, sends: [0.4, 0] },
      { name: 'Brass', volume: 0.45, pan: -0.2, sends: [0.35, 0] },
      { name: 'Arp', volume: 0.4, pan: 0.3, sends: [0.3, 0] },
      { name: 'Lead', volume: 0.45, pan: 0.05, sends: [0.4, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Eighth bass', osc1: 'saw', balance: -0.5, cutoff: 420, resonance: 0.3, filterEnvDepth: 2.5, filterD: 220, ampD: 300, ampS: 0.5, ampR: 80, portamento: 0, legato: false, fx: 'chorus', fxLevel: 0.2 }),
      preset('ottomila', 'Super saw lead', { name: 'Brass', ctrl1: 0.3, ctrl2: 0.6, cutoff: 700, resonance: 0.1, filterEnvDepth: 2.6, filterA: 60, filterD: 500, filterS: 0.5, ampA: 20, ampR: 300, fxLevel: 0.5 }),
      preset('ottomila', 'Trance pluck', { name: 'Arp', ctrl1: 0.25, ctrl2: 0.5, cutoff: 800, filterEnvDepth: 3, ampD: 220, delayTime: 402, delayFeedback: 0.4, delayLevel: 0.3 }),
      preset('ottomila', 'Sync lead', { name: 'Sync lead', portamento: 70, fxLevel: 0.15, delayTime: 402, delayFeedback: 0.4, delayLevel: 0.3 }),
      preset('ottomila', 'Warm pad', { name: 'Pad', cutoff: 1000 }),
    ],
    sends: [{ params: { decay: 3.5, size: 1.4 } }, {}],
    patterns: [
      { rows: R, tracks: [kick(), empty(), hats(), toms(), bass(), empty(), empty(), arp(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), empty(), bass(), pad(), brass(), arp(), empty()] },
      { rows: R, tracks: [kick(), snare(), hats(), toms(), bass(), pad(), brass(), arp(), tune()] },
      { rows: R, tracks: [empty(), empty(), empty(), toms(), empty(), pad(), empty(), arp(), tune()] },
    ],
    orders: [0, 1, 2, 3, 2, 2],
    restart: 1,
  });
}
