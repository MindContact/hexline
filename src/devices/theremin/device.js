// Theremin: a nearly sine oscillator whose pitch always glides (a new note
// slides from the last one, the volume does not restart while the hand is
// in the field), with delayed vibrato and a slow, uneven drift like a real
// hand. Brightness folds in a few harmonics for the classic reedy edge.

const TWO_PI = Math.PI * 2;

class ThereminDevice {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.inst = null;
    this.phase = 0;
    this.note = 60;        // current pitch, semitones, glides to target
    this.target = 60;
    this.amp = 0;
    this.gate = false;
    this.time = 0;         // seconds since the note began, for the vibrato delay
    this.vibPhase = 0;
    this.drift = 0;
    this.driftTarget = 0;
    this.driftCount = 0;
    this.lp = 0;
    this.seed = 1;
  }

  configure() {}

  noteOn(inst, pitch) {
    const wasSounding = this.gate || this.amp > 0.01;
    this.inst = inst;
    this.target = pitch;
    if (!wasSounding) {
      this.note = pitch;
      this.time = 0;
    }
    this.gate = true;
  }

  noteOff() {
    this.gate = false;
  }

  command() {}

  tick(pitch) {
    this.target = pitch;
  }

  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296 - 0.5;
  }

  render(buffer, n) {
    const ins = this.inst;
    if (!ins || (!this.gate && this.amp < 1e-5)) {
      buffer.fill(0, 0, n);
      this.amp = 0;
      return;
    }
    const sr = this.sr;
    const glide = 1 - Math.exp(-1 / Math.max(1, (ins.glide / 1000) * sr));
    const att = 1 - Math.exp(-1 / Math.max(1, (ins.attack / 1000) * sr));
    const rel = 1 - Math.exp(-1 / Math.max(1, (ins.release / 1000) * sr));
    const vibStep = (TWO_PI * ins.vibRate) / sr;
    const bright = ins.bright;
    const toneCoef = 1 - Math.exp((-TWO_PI * (800 + bright * 7000)) / sr);
    for (let i = 0; i < n; i++) {
      this.note += (this.target - this.note) * glide;
      this.time += 1 / sr;
      // Vibrato fades in after the delay, over half a second.
      const vibAmount = Math.max(0, Math.min(1, (this.time - ins.vibDelay / 1000) * 2));
      this.vibPhase += vibStep;
      if (this.vibPhase > TWO_PI) this.vibPhase -= TWO_PI;
      // Drift: a new random target every ~0.3 s, approached smoothly.
      if (--this.driftCount <= 0) {
        this.driftCount = (0.2 + Math.abs(this.random())) * sr * 0.3;
        this.driftTarget = this.random() * ins.drift * 0.5;
      }
      this.drift += (this.driftTarget - this.drift) * 0.0004;
      const pitch = this.note + Math.sin(this.vibPhase) * ins.vibDepth * vibAmount + this.drift;
      const hz = 440 * Math.pow(2, (pitch - 69) / 12);
      this.phase += (TWO_PI * hz) / sr;
      if (this.phase > TWO_PI) this.phase -= TWO_PI;
      const s = Math.sin(this.phase);
      // Asymmetric soft clip adds even and odd harmonics with brightness.
      const shaped = Math.tanh(s * (1 + bright * 3) + bright * 0.3) - Math.tanh(bright * 0.3);
      const x = s * (1 - bright) + shaped * bright;
      this.lp += (x - this.lp) * toneCoef;
      this.amp += ((this.gate ? 1 : 0) - this.amp) * (this.gate ? att : rel);
      buffer[i] = this.lp * this.amp * ins.volume;
    }
  }
}

function instrument(fields = {}) {
  return {
    glide: 90, attack: 60, release: 250,
    vibRate: 5.5, vibDepth: 0.25, vibDelay: 250, drift: 0.12,
    bright: 0.25, volume: 0.8,
    ...fields,
  };
}

export default {
  api: 1,
  id: 'theremin',
  name: 'Theremin',
  tag: 'THR',
  createInstrument() { return instrument(); },
  presets() {
    return [
      { name: 'Theremin classic', ...instrument() },
      { name: 'Theremin eerie', ...instrument({ glide: 260, vibRate: 4.2, vibDepth: 0.45, vibDelay: 400, drift: 0.25, bright: 0.15, attack: 200, release: 600 }) },
      { name: 'Theremin reedy', ...instrument({ glide: 60, bright: 0.65, vibDepth: 0.2 }) },
      { name: 'Theremin whistle', ...instrument({ glide: 40, bright: 0, vibRate: 6.5, vibDepth: 0.12, vibDelay: 100, drift: 0.05 }) },
    ];
  },
  commands: {},
  create(sampleRate) { return new ThereminDevice(sampleRate); },
};
