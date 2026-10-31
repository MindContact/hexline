// Stereo chorus: two short delay lines swept by one LFO, 90 degrees apart.

export default {
  api: 1,
  kind: 'effect',
  id: 'chorus',
  name: 'Chorus',
  params: [
    { id: 'rate', name: 'Rate Hz', min: 0.05, max: 5, step: 0.01, default: 0.6 },
    { id: 'depth', name: 'Depth ms', min: 0, max: 10, step: 0.1, default: 3 },
    { id: 'delay', name: 'Delay ms', min: 2, max: 30, step: 0.1, default: 9 },
    { id: 'feedback', name: 'Feedback', min: 0, max: 0.8, step: 0.01, default: 0.1 },
    { id: 'mix', name: 'Mix', min: 0, max: 1, step: 0.01, default: 0.5 },
  ],
  presets() {
    return [
      { name: 'Subtle', rate: 0.4, depth: 2, delay: 8, feedback: 0, mix: 0.35 },
      { name: 'Wide', rate: 0.7, depth: 4, delay: 12, feedback: 0.15, mix: 0.6 },
      { name: 'Vibrato', rate: 5, depth: 1.5, delay: 3, feedback: 0, mix: 1 },
      { name: 'Flanger', rate: 0.2, depth: 3, delay: 2, feedback: 0.7, mix: 0.5 },
    ];
  },
  create(sampleRate) { return new Chorus(sampleRate); },
};

class Chorus {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.size = Math.ceil(0.05 * sampleRate);
    this.l = new Float32Array(this.size);
    this.r = new Float32Array(this.size);
    this.pos = 0;
    this.phase = 0;
  }

  set(p) {
    this.step = (2 * Math.PI * p.rate) / this.sr;
    this.depth = (p.depth / 1000) * this.sr;
    this.base = (p.delay / 1000) * this.sr;
    this.feedback = p.feedback;
    this.mix = p.mix;
  }

  reset() {
    this.l.fill(0);
    this.r.fill(0);
  }

  tap(buf, d) {
    let x = this.pos - d;
    if (x < 0) x += this.size;
    const i = x | 0;
    const f = x - i;
    const j = i + 1 === this.size ? 0 : i + 1;
    return buf[i] + (buf[j] - buf[i]) * f;
  }

  process(left, right, n) {
    for (let i = 0; i < n; i++) {
      this.phase += this.step;
      if (this.phase > 2 * Math.PI) this.phase -= 2 * Math.PI;
      const dl = this.base + this.depth * (0.5 + 0.5 * Math.sin(this.phase));
      const dr = this.base + this.depth * (0.5 + 0.5 * Math.cos(this.phase));
      const wl = this.tap(this.l, dl);
      const wr = this.tap(this.r, dr);
      this.l[this.pos] = left[i] + wl * this.feedback;
      this.r[this.pos] = right[i] + wr * this.feedback;
      if (++this.pos === this.size) this.pos = 0;
      left[i] = left[i] * (1 - this.mix * 0.5) + wl * this.mix;
      right[i] = right[i] * (1 - this.mix * 0.5) + wr * this.mix;
    }
  }
}
