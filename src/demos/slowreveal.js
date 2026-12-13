// "Slow Reveal" — progressive house on the Ottomila synth, 124 BPM,
// C minor (Cm Ab Eb Bb). Written as a piano roll with envelopes: the
// chords open their filter over eight bars, the arpeggio pans from side to
// side, the reverb swells before the drop and the bass fades in.

import { makeSong, preset, hits, roll, envelope, trackTarget, ottomilaTarget, pitch, chordTones, bassNote } from './compose.js';

const R = 128;
const KIT = 1, BASS = 2, CHORD = 3, ARP = 4, LEAD = 5;
const T = { kick: 0, clap: 1, hats: 2, bass: 3, chords: 4, arp: 5, lead: 6 };
const CHORDS = [[48, 'H37'], [44, 'H47'], [51, 'H47'], [46, 'H47']];

const empty = () => new Array(R).fill('');
const kick = () => hits(R, 'x...', 'C-4', KIT);
const clap = () => hits(R, '....x.......x...', 'D#4', KIT);
const hats = () => hits(R, '..x...x...x...xo', 'A-4', KIT, { soft: 0x18 });

// Two bars a chord. A long note, then two short ones that push the next.
function bass() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const root = pitch(bassNote(chord));
    const at = k * 32;
    list.push([at + 2, root, 5], [at + 10, root, 2], [at + 14, root, 1, 0x30], [at + 18, root, 5], [at + 26, root, 2], [at + 29, root, 2, 0x30]);
  });
  return roll(R, list, BASS);
}

// Each chord as three notes that enter one after the other.
function chords() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord);
    const at = k * 32;
    list.push([at, pitch(a + 12), 6], [at + 6, pitch(c + 12), 6], [at + 12, pitch(b + 12), 4],
      [at + 16, pitch(a + 12), 6], [at + 22, pitch(c + 12), 4], [at + 26, pitch(b + 24), 6]);
  });
  return roll(R, list, CHORD);
}

function arp() {
  const list = [];
  CHORDS.forEach((chord, k) => {
    const [a, b, c] = chordTones(chord).map((n) => n + 24);
    const shape = [a, c, b, a + 12, c, b];
    for (let n = 0; n * 3 < 32; n++) list.push([k * 32 + n * 3, pitch(shape[n % 6]), n % 2 ? 1 : 2, n % 2 ? 0x24 : 0x34]);
  });
  return roll(R, list, ARP);
}

const tune = () => roll(R, [
  [0, 'G-5', 10], [12, 'D#5', 4], [16, 'F-5', 8], [24, 'D#5', 6],
  [32, 'C-5', 12], [44, 'D#5', 4], [48, 'G#5', 12],
  [64, 'G-5', 10], [76, 'A#5', 4], [80, 'G-5', 8], [88, 'D#5', 6],
  [96, 'F-5', 12], [108, 'D-5', 4], [112, 'A#4', 14],
], LEAD);

const cutoff = ottomilaTarget(CHORD, 'Opening chords', 'cutoff', { min: 100, max: 4500 });
const arpPan = trackTarget.pan(T.arp);
const sway = () => envelope(T.arp, arpPan, [[0, -0.7], [32, 0.7], [64, -0.7], [96, 0.7], [127, -0.7]]);

export function slowreveal() {
  return makeSong({
    title: 'Slow Reveal',
    bpm: 124,
    tracks: [
      { name: 'Kick', volume: 0.95 },
      { name: 'Clap', volume: 0.8, sends: [0.3, 0] },
      { name: 'Hats', volume: 0.5, pan: 0.2 },
      { name: 'Bass', volume: 0.75 },
      { name: 'Chords', volume: 0.45, sends: [0.35, 0] },
      { name: 'Arp', volume: 0.4, sends: [0.4, 0] },
      { name: 'Lead', volume: 0.45, pan: 0.1, sends: [0.45, 0] },
    ],
    instruments: [
      preset('drums', 'Kit punch'),
      preset('ottomila', 'Square bass', { name: 'Round bass', cutoff: 320, filterEnvDepth: 2.4, portamento: 0, legato: false }),
      preset('ottomila', 'Super saw lead', { name: 'Opening chords', ctrl1: 0.45, cutoff: 300, resonance: 0.3, filterEnvDepth: 0.6, ampR: 400, voices: 12, delayTime: 363, delayLevel: 0.2 }),
      preset('ottomila', 'Trance pluck', { name: 'Pan arp', cutoff: 900, filterEnvDepth: 3, ampD: 240, delayTime: 363, delayFeedback: 0.45, delayLevel: 0.35 }),
      preset('ottomila', 'Feedback lead', { name: 'Voice', portamento: 110, lfo1Fade: 300, delayTime: 484, delayLevel: 0.35, fxLevel: 0.1 }),
    ],
    sends: [{ params: { decay: 4.5, size: 1.5 } }, {}],
    patterns: [
      // The filter opens from 250 Hz to 2.5 kHz while the bass comes up.
      {
        rows: R,
        tracks: [kick(), empty(), hats(), bass(), chords(), empty(), empty()],
        envelopes: [
          envelope(T.chords, cutoff, [[0, 250], [96, 1200], [127, 2500]]),
          envelope(T.bass, trackTarget.volume(T.bass), [[0, 0], [48, 0.75]]),
        ],
      },
      {
        rows: R,
        tracks: [kick(), clap(), hats(), bass(), chords(), arp(), empty()],
        envelopes: [envelope(T.chords, cutoff, [[0, 2500], [64, 3200], [127, 2500]]), sway()],
      },
      // Breakdown: the chords close again, the reverb takes them over.
      {
        rows: R,
        tracks: [empty(), empty(), empty(), empty(), chords(), arp(), tune()],
        envelopes: [
          envelope(T.chords, cutoff, [[0, 2500], [64, 500], [112, 700], [127, 3000]]),
          envelope(T.chords, trackTarget.send(T.chords, 0, 'Reverb'), [[0, 0.35], [96, 0.9], [127, 0.35]]),
          sway(),
        ],
      },
      {
        rows: R,
        tracks: [kick(), clap(), hats(), bass(), chords(), arp(), tune()],
        envelopes: [envelope(T.chords, cutoff, [[0, 3000], [64, 4200], [127, 3000]]), sway()],
      },
    ],
    orders: [0, 1, 2, 3, 3],
    restart: 1,
  });
}
