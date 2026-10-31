// Master limiter: input gain, a peak follower with instant attack and
// smooth release, then a soft ceiling for whatever slips through.

export default {
  api: 1,
  kind: 'effect',
  id: 'limiter',
  name: 'Limiter',
  params: [
    { id: 'gain', name: 'Gain dB', min: 0, max: 24, step: 0.1, default: 0, unit: 'dB' },
    { id: 'ceiling', name: 'Ceiling dB', min: -12, max: 0, step: 0.1, default: -0.3, unit: 'dB' },
    { id: 'release', name: 'Release ms', min: 10, max: 1000, step: 1, default: 120, unit: 'ms' },
  ],
  presets() {
    return [
      { name: 'Safety', gain: 0, ceiling: -0.3, release: 120 },
      { name: 'Loud', gain: 6, ceiling: -0.3, release: 80 },
      { name: 'Smash', gain: 14, ceiling: -0.5, release: 40 },
    ];
  },
  create(sampleRate) { return new Limiter(sampleRate); },
};

class Limiter {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.env = 0;
  }

  set(p) {
    this.gain = Math.pow(10, p.gain / 20);
    this.ceiling = Math.pow(10, p.ceiling / 20);
    this.rel = Math.exp(-1 / ((p.release / 1000) * this.sr));
  }

  reset() { this.env = 0; }

  process(left, right, n) {
    const c = this.ceiling;
    for (let i = 0; i < n; i++) {
      const l = left[i] * this.gain;
      const r = right[i] * this.gain;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      this.env = peak > this.env ? peak : this.env * this.rel + peak * (1 - this.rel);
      const g = this.env > c ? c / this.env : 1;
      left[i] = Math.tanh((l * g) / c) * c;
      right[i] = Math.tanh((r * g) / c) * c;
    }
  }
}
