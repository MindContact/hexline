// Small DSP pieces shared by the built-in devices. Pure computation.

export const TWO_PI = Math.PI * 2;

export function mtof(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

// PolyBLEP correction for a discontinuity at phase 0 (t in [0, 1), dt =
// phase step): removes most of the aliasing of naive saw and square waves.
export function polyBlep(t, dt) {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

export function saw(t, dt) {
  return 2 * t - 1 - polyBlep(t, dt);
}

export function square(t, dt) {
  let v = t < 0.5 ? 1 : -1;
  v += polyBlep(t, dt);
  let t2 = t + 0.5;
  if (t2 >= 1) t2 -= 1;
  v -= polyBlep(t2, dt);
  return v;
}

// Zero-delay-feedback state-variable filter (Simper's form).
export class Svf {
  constructor() {
    this.ic1 = 0;
    this.ic2 = 0;
    this.set(1000, 0.5, 48000);
  }

  // cutoff Hz, resonance 0..1 (self-oscillation near 1).
  set(cutoff, resonance, sampleRate) {
    const fc = Math.max(20, Math.min(cutoff, sampleRate * 0.45));
    const g = Math.tan((Math.PI * fc) / sampleRate);
    const k = 2 - 2 * Math.min(0.98, resonance);
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
    this.k = k;
  }

  // Returns the low-pass output; band-pass in this.bp after the call.
  process(x) {
    const v3 = x - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.bp = v1;
    return v2;
  }

  reset() {
    this.ic1 = 0;
    this.ic2 = 0;
  }
}

// ADSR with exponential segments; times in ms, sustain 0..1.
export class Adsr {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.level = 0;
    this.stage = 0; // 0 idle, 1 attack, 2 decay/sustain, 3 release
  }

  coef(ms) {
    return 1 - Math.exp(-1 / Math.max(1, (ms / 1000) * this.sr));
  }

  set(a, d, s, r) {
    this.ca = this.coef(a / 3);
    this.cd = this.coef(d / 3);
    this.cr = this.coef(r / 3);
    this.s = s;
  }

  gate(on) {
    this.stage = on ? 1 : this.stage === 0 ? 0 : 3;
  }

  next() {
    switch (this.stage) {
      case 1:
        // Aim past 1 so the attack ends in finite time.
        this.level += (1.3 - this.level) * this.ca;
        if (this.level >= 1) {
          this.level = 1;
          this.stage = 2;
        }
        break;
      case 2:
        this.level += (this.s - this.level) * this.cd;
        break;
      case 3:
        this.level -= this.level * this.cr;
        if (this.level < 1e-4) {
          this.level = 0;
          this.stage = 0;
        }
        break;
      default: break;
    }
    return this.level;
  }

  get active() {
    return this.stage !== 0;
  }
}

// Deterministic white noise in [-1, 1).
export class Noise {
  constructor(seed = 22222) {
    this.s = seed >>> 0 || 1;
  }

  next() {
    this.s ^= this.s << 13;
    this.s ^= this.s >>> 17;
    this.s ^= this.s << 5;
    this.s >>>= 0;
    return this.s / 2147483648 - 1;
  }
}

// Hxy chord intervals from a command parameter: [0, x, y] without zeros
// repeated.
export function chordIntervals(param) {
  const out = [0];
  if (param >> 4) out.push(param >> 4);
  if (param & 15) out.push(param & 15);
  return out;
}
