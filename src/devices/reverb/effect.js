// Algorithmic reverb: input diffusion through allpasses, then an
// eight-line feedback delay network with a Householder matrix, damping in
// every line and slowly modulated lengths so tails do not ring metallic.

const LINES = [1153, 1327, 1559, 1801, 2063, 2297, 2539, 2803];
const DIFFUSERS = [142, 107, 379, 277];

export default {
  api: 1,
  kind: 'effect',
  id: 'reverb',
  name: 'Reverb',
  params: [
    { id: 'size', name: 'Size', min: 0.3, max: 2, step: 0.01, default: 1 },
    { id: 'decay', name: 'Decay s', min: 0.2, max: 20, step: 0.1, default: 3, unit: 's' },
    { id: 'damping', name: 'Damping', min: 0, max: 1, step: 0.01, default: 0.45 },
    { id: 'predelay', name: 'Pre-delay', min: 0, max: 200, step: 1, default: 20, unit: 'ms' },
    { id: 'width', name: 'Width', min: 0, max: 1, step: 0.01, default: 1 },
    { id: 'mix', name: 'Mix', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  presets() {
    return [
      { name: 'Room', size: 0.5, decay: 0.8, damping: 0.55, predelay: 5, width: 0.8, mix: 1 },
      { name: 'Hall', size: 1.3, decay: 3.5, damping: 0.45, predelay: 25, width: 1, mix: 1 },
      { name: 'Plate', size: 0.8, decay: 2.2, damping: 0.2, predelay: 0, width: 1, mix: 1 },
      { name: 'Huge', size: 2, decay: 12, damping: 0.5, predelay: 60, width: 1, mix: 1 },
      { name: 'Spring-ish', size: 0.4, decay: 2.5, damping: 0.1, predelay: 15, width: 0.6, mix: 1 },
    ];
  },
  create(sampleRate) { return new Reverb(sampleRate); },
};

class Line {
  constructor(size) {
    this.buf = new Float32Array(size);
    this.pos = 0;
  }

  read(d) {
    let x = this.pos - d;
    const size = this.buf.length;
    while (x < 0) x += size;
    const i = x | 0;
    const f = x - i;
    const a = this.buf[i];
    const b = this.buf[i + 1 === size ? 0 : i + 1];
    return a + (b - a) * f;
  }

  write(v) {
    this.buf[this.pos] = v;
    if (++this.pos === this.buf.length) this.pos = 0;
  }
}

class Reverb {
  constructor(sampleRate) {
    this.sr = sampleRate;
    const scale = sampleRate / 44100;
    this.base = LINES.map((l) => l * scale);
    this.lines = this.base.map((l) => new Line(Math.ceil(l * 2.2) + 64));
    this.lp = new Float32Array(LINES.length);
    this.diff = DIFFUSERS.map((l) => new Line(Math.ceil(l * scale) + 2));
    this.diffLen = DIFFUSERS.map((l) => l * scale);
    this.pre = new Line(Math.ceil(0.21 * sampleRate));
    this.phase = 0;
    this.out = new Float32Array(LINES.length);
  }

  set(p) {
    this.lens = this.base.map((l) => l * p.size);
    const meanSeconds = this.lens.reduce((a, b) => a + b, 0) / this.lens.length / this.sr;
    // Gain per pass so the tail falls 60 dB in `decay` seconds.
    this.gains = this.lens.map((l) => Math.pow(10, (-3 * l) / this.sr / p.decay));
    this.meanSeconds = meanSeconds;
    this.damp = p.damping * 0.7;
    this.preDelay = Math.max(1, (p.predelay / 1000) * this.sr);
    this.width = p.width;
    this.mix = p.mix;
  }

  reset() {
    for (const l of [...this.lines, ...this.diff, this.pre]) l.buf.fill(0);
    this.lp.fill(0);
  }

  process(left, right, n) {
    const { lines, lp, out, gains, lens, damp } = this;
    const N = lines.length;
    const modStep = (2 * Math.PI * 0.3) / this.sr;
    for (let i = 0; i < n; i++) {
      this.pre.write((left[i] + right[i]) * 0.5);
      let x = this.pre.read(this.preDelay);
      for (let k = 0; k < this.diff.length; k++) {
        const d = this.diff[k];
        const delayed = d.read(this.diffLen[k]);
        const v = x + delayed * 0.6;
        d.write(v);
        x = delayed - v * 0.6;
      }
      this.phase += modStep;
      let sum = 0;
      for (let k = 0; k < N; k++) {
        const mod = k < 2 ? Math.sin(this.phase + k * 1.7) * 6 : 0;
        let v = lines[k].read(lens[k] + mod) * gains[k];
        lp[k] += (v - lp[k]) * (1 - damp);
        v = lp[k];
        out[k] = v;
        sum += v;
      }
      // Householder feedback: each line gets its output minus 2/N of the sum.
      const h = (2 / N) * sum;
      for (let k = 0; k < N; k++) lines[k].write(out[k] - h + x);
      const l = out[0] + out[2] + out[4] + out[6];
      const r = out[1] + out[3] + out[5] + out[7];
      const mid = (l + r) * 0.5;
      const wl = (mid + (l - mid) * this.width) * 0.35;
      const wr = (mid + (r - mid) * this.width) * 0.35;
      left[i] = left[i] * (1 - this.mix) + wl * this.mix;
      right[i] = right[i] * (1 - this.mix) + wr * this.mix;
    }
  }
}
