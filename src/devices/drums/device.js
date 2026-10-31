// Synthesized drum kit. The note picks the piece (C kick, C# rim, D snare,
// D# clap, E low tom, F mid tom, F# closed hat, G high tom, G# cowbell,
// A open hat, A# crash, B ride); octaves away from 4 retune the tuned pieces
// by an octave each. Every piece rings on its own, so a hat does not cut
// the kick on the same track; the two hats choke each other.
//
// The instrument is a kit: global character (drive, tone, grit, kick sweep
// and click, snare snap) and per piece tune, decay and level.

import { TWO_PI, Svf, Noise } from '../dsp.js';

export const PIECES = ['Kick', 'Rim', 'Snare', 'Clap', 'Low tom', 'Mid tom', 'Closed hat', 'High tom', 'Cowbell', 'Open hat', 'Crash', 'Ride'];
const HAT_CLOSED = 6;
const HAT_OPEN = 9;
// Square-wave partials for the metal pieces (Hz), inharmonic on purpose.
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const RIDE_METAL = [312.5, 441.2, 587.3, 707.1, 851.9, 1033];

class Hit {
  constructor(sr, piece) {
    this.sr = sr;
    this.piece = piece;
    this.active = false;
    this.t = 0;
    this.phase = 0;
    this.phase2 = 0;
    this.metal = new Float64Array(6);
    this.f1 = new Svf();
    this.f2 = new Svf();
    this.noise = new Noise(1000 + piece * 7919);
  }
}

class DrumDevice {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.hits = PIECES.map((_, k) => new Hit(sampleRate, k));
    this.kit = null;
    this.out = new Svf();
    this.hold = 0;
    this.holdCount = 0;
  }

  configure() {}

  noteOn(kit, pitch) {
    this.kit = kit;
    const note = Math.round(pitch);
    const piece = ((note % 12) + 12) % 12;
    const octave = Math.floor(note / 12) - 5;
    const p = kit.pieces[piece];
    const h = this.hits[piece];
    if (piece === HAT_CLOSED) this.hits[HAT_OPEN].active = false;
    if (piece === HAT_OPEN) this.hits[HAT_CLOSED].active = false;
    h.active = true;
    h.t = 0;
    h.phase = 0;
    h.phase2 = 0;
    h.metal.fill(0);
    h.f1.reset();
    h.f2.reset();
    h.ratio = Math.pow(2, (p.tune + octave * 12) / 12);
    h.decay = p.decay;
    h.level = p.level;
    this.setupFilters(h, kit);
  }

  setupFilters(h, kit) {
    const sr = this.sr;
    switch (h.piece) {
      case 2: h.f1.set(3500 * h.ratio, 0.3, sr); break;           // snare noise
      case 3: h.f1.set(1200 * h.ratio, 0.55, sr); break;          // clap
      case 1: h.f1.set(1700 * h.ratio, 0.7, sr); break;           // rim
      case 6: case 9: h.f1.set(7500, 0.2, sr); h.f2.set(10000, 0.1, sr); break;
      case 8: h.f1.set(2600 * h.ratio, 0.6, sr); break;           // cowbell
      case 10: h.f1.set(6000, 0.15, sr); break;                   // crash
      case 11: h.f1.set(5000, 0.3, sr); break;                    // ride
      default: break;
    }
    this.out.set(1500 + kit.tone * 16000, 0.1, sr);
  }

  // Drums ring out; only the hats listen to note off (choke by hand).
  noteOff() {}

  command() {}

  tick() {}

  sample(h, kit) {
    const sr = this.sr;
    const t = h.t;
    const d = h.decay;
    const env = (seconds) => Math.exp(-t / (seconds * d));
    const sine = (hz) => {
      h.phase += (TWO_PI * hz) / sr;
      return Math.sin(h.phase);
    };
    const hp = (svf, x) => {
      const lp = svf.process(x);
      return x - svf.k * svf.bp - lp;
    };
    const metal = (freqs) => {
      let s = 0;
      for (let k = 0; k < 6; k++) {
        h.metal[k] += (freqs[k] * h.ratio) / sr;
        if (h.metal[k] >= 1) h.metal[k] -= 1;
        s += h.metal[k] < 0.5 ? 1 : -1;
      }
      return s / 6;
    };
    switch (h.piece) {
      case 0: { // kick: sine with a falling pitch, plus a click
        const base = 48 * h.ratio;
        const hz = base * (1 + kit.kickSweep * Math.exp(-t / 0.035));
        const body = sine(hz) * env(0.45);
        const click = t < 0.004 ? h.noise.next() * kit.kickClick * (1 - t / 0.004) : 0;
        return { v: body + click, done: t > 3 * 0.45 * d + 0.01 };
      }
      case 1: { // rim: short ping and a tick of noise
        const v = (sine(1650 * h.ratio) * env(0.012) * 0.6 + h.noise.next() * env(0.003) * 0.4) * 1.4;
        return { v, done: t > 0.15 * d };
      }
      case 2: { // snare: two drum-head tones and filtered noise
        h.phase2 += (TWO_PI * 330 * h.ratio) / sr;
        const tone = (sine(185 * h.ratio) + Math.sin(h.phase2) * 0.6) * env(0.09) * (1 - kit.snap * 0.5);
        const n = hp(h.f1, h.noise.next()) * env(0.16) * (0.6 + kit.snap);
        return { v: tone * 0.8 + n, done: t > 1.2 * d };
      }
      case 3: { // clap: three quick bursts and a tail
        let e = 0;
        for (const start of [0, 0.011, 0.023]) if (t >= start) e += Math.exp(-(t - start) / 0.0045);
        e = e * 0.6 + (t > 0.023 ? Math.exp(-(t - 0.023) / (0.12 * d)) : 0);
        h.f1.process(h.noise.next());
        return { v: h.f1.bp * e * 2.2, done: t > 1.2 * d };
      }
      case 4: case 5: case 7: { // toms
        const base = { 4: 85, 5: 120, 7: 170 }[h.piece] * h.ratio;
        const hz = base * (1 + 0.6 * Math.exp(-t / 0.03));
        return { v: sine(hz) * env(0.3) + h.noise.next() * env(0.006) * 0.2, done: t > 1.5 * d };
      }
      case 6: case 9: { // hats
        const x = hp(h.f1, metal(METAL) + h.noise.next() * 0.3);
        const len = h.piece === 6 ? 0.045 : 0.38;
        return { v: hp(h.f2, x) * env(len) * 5.6, done: t > len * 6 * d };
      }
      case 8: { // cowbell
        h.phase2 += 800 * h.ratio / sr;
        h.phase += 540 * h.ratio / sr;
        const sq = ((h.phase % 1) < 0.5 ? 1 : -1) + ((h.phase2 % 1) < 0.5 ? 0.7 : -0.7);
        h.f1.process(sq);
        const e = Math.exp(-t / 0.012) * 0.5 + env(0.22) * 0.5;
        return { v: h.f1.bp * e * 1.6, done: t > 1.2 * d };
      }
      case 10: { // crash
        const x = hp(h.f1, metal(METAL) * 0.6 + h.noise.next() * 0.7);
        return { v: x * env(1.1) * 1.5, done: t > 6 * d };
      }
      case 11: { // ride: bell partials, little noise
        const x = hp(h.f1, metal(RIDE_METAL) * 0.9 + h.noise.next() * 0.15);
        return { v: x * (env(1.6) * 0.8 + Math.exp(-t / 0.02) * 0.4) * 2, done: t > 8 * d };
      }
      default: return { v: 0, done: true };
    }
  }

  render(buffer, n) {
    const kit = this.kit;
    if (!kit) {
      buffer.fill(0, 0, n);
      return;
    }
    const dt = 1 / this.sr;
    const drive = kit.drive;
    // Grit holds each sample for up to 8 samples (sample-rate reduction).
    const holdFor = 1 + Math.floor(kit.grit * 7);
    for (let i = 0; i < n; i++) {
      let mix = 0;
      for (const h of this.hits) {
        if (!h.active) continue;
        const { v, done } = this.sample(h, kit);
        mix += v * h.level;
        h.t += dt;
        if (done) h.active = false;
      }
      let y = Math.tanh(mix * drive) / Math.tanh(drive);
      y = this.out.process(y);
      // Grit: sample-rate reduction, held between steps.
      if (holdFor > 1) {
        if (++this.holdCount >= holdFor) {
          this.holdCount = 0;
          this.hold = Math.round(y * 64) / 64;
        }
        y = this.hold;
      }
      buffer[i] = y * kit.volume;
    }
  }
}

function pieces(overrides = {}) {
  return PIECES.map((_, k) => ({ tune: 0, decay: 1, level: k === 0 ? 1 : 0.7, ...(overrides[k] || {}) }));
}

function kit(fields = {}, pieceOverrides = {}) {
  return {
    drive: 1.3, tone: 0.8, grit: 0, kickSweep: 3, kickClick: 0.4, snap: 0.5, volume: 0.9,
    pieces: pieces(pieceOverrides),
    ...fields,
  };
}

export default {
  api: 1,
  id: 'drums',
  name: 'Drums',
  tag: 'DRM',
  createInstrument() { return kit(); },
  presets() {
    return [
      { name: 'Kit analog boom', ...kit({ kickSweep: 2.2, kickClick: 0.15, snap: 0.3, tone: 0.6 }, { 0: { decay: 1.8, level: 1 }, 2: { tune: -2 } }) },
      { name: 'Kit punch', ...kit({ kickSweep: 4, kickClick: 0.7, snap: 0.9, drive: 2, tone: 0.9 }, { 0: { decay: 0.7 }, 2: { level: 0.85 } }) },
      { name: 'Kit electro tight', ...kit({ kickSweep: 5, kickClick: 0.5, snap: 0.6, drive: 1.6 }, { 0: { decay: 0.5 }, 2: { decay: 0.6 }, 6: { decay: 0.6 }, 9: { decay: 0.6 } }) },
      { name: 'Kit lo-fi dusty', ...kit({ grit: 0.6, tone: 0.35, drive: 2.5, kickClick: 0.2 }, { 2: { tune: -3, decay: 1.3 } }) },
      { name: 'Kit jungle', ...kit({ kickSweep: 3, kickClick: 0.5, snap: 1, tone: 0.85 }, { 0: { decay: 0.6 }, 2: { tune: 5, decay: 0.7, level: 0.9 }, 1: { tune: 3 } }) },
    ];
  },
  commands: {},
  create(sampleRate) { return new DrumDevice(sampleRate); },
};
