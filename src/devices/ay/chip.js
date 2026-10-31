// General Instrument AY-3-8910 / Yamaha YM2149 programmable sound generator,
// written from the datasheet: three square-wave tone generators, one noise
// generator (17-bit LFSR), a mixer, 4-bit logarithmic volume per channel or
// the shared envelope generator (16 shapes; 32 steps on the YM).
//
// The generators step at clock / 8 (a square flips every `period` steps,
// so a full cycle is clock / 16 / period) and are averaged down to the output
// rate, which keeps high notes from aliasing badly. Pure computation.

export const CLOCKS = {
  zx: 1773400,     // ZX Spectrum 128
  cpc: 1000000,    // Amstrad CPC
  st: 2000000,     // Atari ST (YM2149)
  msx: 1789773,    // MSX
};

// Envelope shapes by register value 0-15: [attack, alternate, hold, continue].
function shapeBits(shape) {
  return {
    cont: (shape & 8) !== 0,
    att: (shape & 4) !== 0,
    alt: (shape & 2) !== 0,
    hold: (shape & 1) !== 0,
  };
}

// Level of each DAC step: about 3 dB per step on the AY (16 steps), 1.5 dB
// on the YM (32 steps), with step 0 silent.
function makeTable(steps, dbPerStep) {
  const t = new Float32Array(steps);
  for (let i = 1; i < steps; i++) t[i] = Math.pow(10, (-(steps - 1 - i) * dbPerStep) / 20);
  return t;
}
const AY_LEVELS = makeTable(16, 3);
const YM_LEVELS = makeTable(32, 1.5);

export class AyChip {
  constructor(sampleRate, clock = CLOCKS.zx) {
    this.sampleRate = sampleRate;
    this.ym = false;
    this.tone = [0, 1, 2].map(() => ({ period: 1, count: 0, out: 0 }));
    this.mixTone = [true, true, true];
    this.mixNoise = [false, false, false];
    this.volume = [0, 0, 0];
    this.useEnv = [false, false, false];
    this.noisePeriod = 1;
    this.noiseCount = 0;
    this.lfsr = 1;
    this.noiseOut = 0;
    this.envPeriod = 1;
    this.envCount = 0;
    this.envStep = 0;
    this.envHolding = false;
    this.setEnvShape(0);
    this.dc = 0;
    this.setClock(clock);
  }

  setClock(clock) {
    this.clock = clock;
    this.stepsPerSample = clock / 8 / this.sampleRate;
    this.carry = 0;
  }

  setModel(ym) {
    this.ym = !!ym;
  }

  setTonePeriod(ch, period) { this.tone[ch].period = Math.max(1, Math.min(4095, period | 0)); }
  setNoisePeriod(period) { this.noisePeriod = Math.max(1, Math.min(31, period | 0)); }
  setMixer(ch, tone, noise) { this.mixTone[ch] = tone; this.mixNoise[ch] = noise; }
  setVolume(ch, volume, env = false) { this.volume[ch] = volume & 15; this.useEnv[ch] = env; }
  setEnvPeriod(period) { this.envPeriod = Math.max(1, Math.min(65535, period | 0)); }

  // Writing the shape register restarts the envelope, as on the chip.
  setEnvShape(shape) {
    this.shape = shapeBits(shape & 15);
    this.envStep = 0;
    this.envCount = 0;
    this.envHolding = false;
    this.envUp = this.shape.att;
  }

  envLevel() {
    const steps = this.ym ? 32 : 16;
    const max = steps - 1;
    const v = this.envUp ? this.envStep : max - this.envStep;
    return (this.ym ? YM_LEVELS : AY_LEVELS)[Math.max(0, Math.min(max, v))];
  }

  // One envelope step.
  clockEnvelope() {
    if (this.envHolding) return;
    const steps = this.ym ? 32 : 16;
    if (++this.envStep < steps) return;
    const s = this.shape;
    if (!s.cont) {
      // Shapes 0-7: one ramp, then silent.
      this.envStep = steps - 1;
      this.envUp = false;
      this.envHolding = true;
      return;
    }
    if (s.hold) {
      this.envStep = steps - 1;
      if (s.alt) this.envUp = !this.envUp;
      // Holding keeps the last level reached: up holds at max, down at 0.
      this.envHolding = true;
      return;
    }
    this.envStep = 0;
    if (s.alt) this.envUp = !this.envUp;
  }

  stepGenerators() {
    for (const t of this.tone) {
      if (++t.count >= t.period) {
        t.count = 0;
        t.out ^= 1;
      }
    }
    if (++this.noiseCount >= this.noisePeriod * 2) {
      this.noiseCount = 0;
      const bit = (this.lfsr ^ (this.lfsr >> 3)) & 1;
      this.lfsr = (this.lfsr >> 1) | (bit << 16);
      this.noiseOut = this.lfsr & 1;
    }
    // A full ramp takes clock / 256 / period: 16 steps on the AY, 32
    // twice as fast on the YM.
    if (++this.envCount >= this.envPeriod * (this.ym ? 16 : 32)) {
      this.envCount = 0;
      this.clockEnvelope();
    }
  }

  // Mixed output of the given channels (bitmask), one sample, about 0..1
  // per channel before the DC blocker.
  render(mask = 7) {
    this.carry += this.stepsPerSample;
    let steps = 0;
    let acc = 0;
    const levels = this.ym ? YM_LEVELS : AY_LEVELS;
    while (this.carry >= 1) {
      this.carry -= 1;
      this.stepGenerators();
      const env = this.envLevel();
      for (let c = 0; c < 3; c++) {
        if (!(mask & (1 << c))) continue;
        // A disabled generator counts as always high, as on the chip.
        const on = (this.tone[c].out | !this.mixTone[c]) & (this.noiseOut | !this.mixNoise[c]);
        if (!on) continue;
        acc += this.useEnv[c] ? env : levels[this.ym ? this.volume[c] * 2 + 1 : this.volume[c]];
      }
      steps++;
    }
    const x = steps ? acc / steps : 0;
    // DC blocker: the chip only outputs positive levels.
    this.dc += (x - this.dc) * 0.0015;
    return x - this.dc;
  }
}

export function noteToPeriod(midi, clock) {
  const hz = 440 * Math.pow(2, (midi - 69) / 12);
  return Math.round(clock / (16 * hz));
}
