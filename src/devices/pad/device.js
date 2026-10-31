// Pad synth, stereo: each note is a stack of detuned saw/square voices
// spread across the field, a sine sub and some air, through a resonant
// low-pass per side with its own envelope and a slow LFO, then an optional
// formant filter for choir sounds. Notes ring out over each other (a small
// voice pool), so a pad keeps breathing between rows. Hxy plays a chord:
// the note plus x and y semitones, on the same row as the note.

import { TWO_PI, mtof, saw, square, Svf, Adsr, Noise, chordIntervals } from '../dsp.js';

const POOL = 12;
const MAX_UNISON = 9;

// Formant centre frequencies (Hz) and gains for the vowels.
const VOWELS = {
  a: [[800, 1], [1150, 0.5], [2900, 0.25]],
  e: [[400, 1], [1600, 0.4], [2700, 0.25]],
  i: [[300, 1], [2300, 0.3], [3000, 0.2]],
  o: [[450, 1], [800, 0.6], [2830, 0.15]],
  u: [[325, 1], [700, 0.4], [2530, 0.1]],
};

class Voice {
  constructor(sr) {
    this.sr = sr;
    this.env = new Adsr(sr);
    this.fl = new Svf();
    this.fr = new Svf();
    this.phase = new Float64Array(MAX_UNISON);
    this.subPhase = 0;
    this.pitch = 60;
    this.interval = 0;
    this.age = 0;
    this.group = 0;
  }

  start(ins, pitch, interval, group, seed) {
    this.ins = ins;
    this.pitch = pitch;
    this.interval = interval;
    this.group = group;
    this.age = 0;
    for (let k = 0; k < MAX_UNISON; k++) this.phase[k] = ((seed * (k + 1) * 0.618) % 1 + 1) % 1;
    this.env.set(ins.attack, ins.decay, ins.sustain, ins.release);
    this.env.gate(true);
  }
}

class PadDevice {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.voices = Array.from({ length: POOL }, () => new Voice(sampleRate));
    this.group = 0;
    this.inst = null;
    this.justStarted = false;
    this.pitch = 60;
    this.noise = new Noise(4242);
    this.lfoPhase = 0;
    this.formant = [0, 1, 2].map(() => [new Svf(), new Svf()]);
    this.vowelKey = '';
    this.seed = 0.37;
  }

  configure() {}

  voiceFor() {
    // A free voice, else the oldest released one, else the oldest.
    let best = null;
    for (const v of this.voices) if (!v.env.active) return v;
    for (const v of this.voices) if (v.env.stage === 3 && (!best || v.age > best.age)) best = v;
    if (best) return best;
    for (const v of this.voices) if (!best || v.age > best.age) best = v;
    return best;
  }

  startNote(interval) {
    this.seed = (this.seed + 0.2137) % 1;
    this.voiceFor().start(this.inst, this.pitch, interval, this.group, this.seed);
  }

  noteOn(inst, pitch) {
    for (const v of this.voices) if (v.group === this.group && v.env.stage !== 0) v.env.gate(false);
    this.group++;
    this.inst = inst;
    this.pitch = pitch;
    this.justStarted = true;
    this.startNote(0);
  }

  noteOff() {
    for (const v of this.voices) if (v.group === this.group) v.env.gate(false);
  }

  command(letter, param) {
    if (letter === 'H' && this.justStarted && this.inst) {
      for (const interval of chordIntervals(param).slice(1)) this.startNote(interval);
    }
  }

  tick(pitch) {
    this.justStarted = false;
    this.pitch = pitch;
    for (const v of this.voices) if (v.group === this.group) v.pitch = pitch;
  }

  updateFormants(ins) {
    const key = `${ins.vowelType}`;
    if (key === this.vowelKey) return;
    this.vowelKey = key;
    const f = VOWELS[ins.vowelType] || VOWELS.a;
    this.formant.forEach((pair, k) => {
      for (const svf of pair) svf.set(f[k][0], 0.85, this.sr);
    });
  }

  render(left, right, n) {
    left.fill(0, 0, n);
    right.fill(0, 0, n);
    const sr = this.sr;
    let any = false;
    for (const v of this.voices) {
      if (!v.env.active) continue;
      any = true;
      const ins = v.ins;
      const unison = Math.max(1, Math.min(MAX_UNISON, ins.voices | 0));
      const base = mtof(v.pitch + v.interval);
      const steps = [];
      const pans = [];
      for (let k = 0; k < unison; k++) {
        // Spread the detune evenly from -detune to +detune cents.
        const pos = unison === 1 ? 0 : k / (unison - 1) * 2 - 1;
        steps.push((base * Math.pow(2, (pos * ins.detune) / 1200)) / sr);
        pans.push(0.5 + 0.5 * pos * ins.spread * (k % 2 ? -1 : 1));
      }
      const subStep = base / 2 / sr;
      const norm = 1 / Math.sqrt(unison);
      for (let i = 0; i < n; i++) {
        let l = 0;
        let r = 0;
        for (let k = 0; k < unison; k++) {
          let t = v.phase[k] + steps[k];
          if (t >= 1) t -= 1;
          v.phase[k] = t;
          const s = saw(t, steps[k]) * ins.saw + square(t, steps[k]) * ins.square;
          l += s * (1 - pans[k]);
          r += s * pans[k];
        }
        v.subPhase += subStep;
        if (v.subPhase >= 1) v.subPhase -= 1;
        const sub = Math.sin(v.subPhase * TWO_PI) * ins.sub;
        const air = this.noise.next() * ins.air * 0.3;
        const e = v.env.next();
        // Filter: cutoff follows the envelope and the LFO, set every 32 samples.
        if ((i & 31) === 0) {
          const lfo = Math.sin(this.lfoPhase + (i / sr) * TWO_PI * ins.lfoRate);
          const cutoff = ins.cutoff * Math.pow(2, ins.envAmount * e + ins.lfoDepth * lfo);
          v.fl.set(cutoff, ins.resonance, sr);
          v.fr.set(cutoff * 1.01, ins.resonance, sr);
        }
        l = v.fl.process(l * norm + sub + air);
        r = v.fr.process(r * norm + sub + air);
        left[i] += l * e;
        right[i] += r * e;
      }
      v.age += n;
    }
    if (!this.inst) return;
    const ins = this.inst;
    this.lfoPhase = (this.lfoPhase + (n / sr) * TWO_PI * ins.lfoRate) % TWO_PI;
    if (!any) return;
    if (ins.vowel > 0) {
      this.updateFormants(ins);
      const f = VOWELS[ins.vowelType] || VOWELS.a;
      for (let i = 0; i < n; i++) {
        let fl = 0;
        let fr = 0;
        for (let k = 0; k < 3; k++) {
          const [a, b] = this.formant[k];
          a.process(left[i]);
          b.process(right[i]);
          fl += a.bp * f[k][1];
          fr += b.bp * f[k][1];
        }
        left[i] += (fl * 2.5 - left[i]) * ins.vowel;
        right[i] += (fr * 2.5 - right[i]) * ins.vowel;
      }
    }
    const g = ins.volume * 0.35;
    for (let i = 0; i < n; i++) {
      left[i] = Math.tanh(left[i] * g);
      right[i] = Math.tanh(right[i] * g);
    }
  }
}

function instrument(fields = {}) {
  return {
    saw: 1, square: 0, sub: 0.3, air: 0.05,
    voices: 7, detune: 18, spread: 0.8,
    cutoff: 1400, resonance: 0.2, envAmount: 0.8, lfoRate: 0.15, lfoDepth: 0.4,
    attack: 900, decay: 1500, sustain: 0.8, release: 2200,
    vowel: 0, vowelType: 'a',
    volume: 1,
    ...fields,
  };
}

export default {
  api: 1,
  id: 'pad',
  name: 'Pad',
  tag: 'PAD',
  channels: 2,
  createInstrument() { return instrument(); },
  presets() {
    return [
      { name: 'Warm strings', ...instrument() },
      { name: 'Glass', ...instrument({ saw: 0.3, square: 0.7, sub: 0, air: 0.15, voices: 5, detune: 9, cutoff: 3200, resonance: 0.45, envAmount: 0.5, lfoRate: 0.3, attack: 400, release: 2800 }) },
      { name: 'Choir', ...instrument({ saw: 1, sub: 0.15, air: 0.2, voices: 9, detune: 22, cutoff: 2600, envAmount: 0.3, vowel: 0.75, vowelType: 'a', attack: 1200, release: 2500 }) },
      { name: 'Analog sweep', ...instrument({ saw: 0.7, square: 0.4, voices: 5, detune: 12, cutoff: 300, resonance: 0.6, envAmount: 3, lfoRate: 0.08, lfoDepth: 1.2, attack: 2500, decay: 4000, sustain: 0.6 }) },
      { name: 'Dark drone', ...instrument({ saw: 0.6, square: 0.6, sub: 0.6, air: 0.1, voices: 9, detune: 30, cutoff: 500, resonance: 0.3, envAmount: 0.4, lfoRate: 0.05, lfoDepth: 0.8, attack: 3000, release: 5000 }) },
    ];
  },
  commands: {
    H: { name: 'chord', describe: (p) => `chord: note +${p >> 4} +${p & 15} semitones` },
  },
  create(sampleRate) { return new PadDevice(sampleRate); },
};
