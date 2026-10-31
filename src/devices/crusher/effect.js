// Bitcrusher: fewer bits and a lower sample rate (sample and hold).

export default {
  api: 1,
  kind: 'effect',
  id: 'crusher',
  name: 'Crusher',
  params: [
    { id: 'bits', name: 'Bits', min: 1, max: 16, step: 0.1, default: 8 },
    { id: 'rate', name: 'Rate Hz', min: 500, max: 48000, step: 10, default: 11025 },
    { id: 'drive', name: 'Drive', min: 1, max: 8, step: 0.1, default: 1 },
    { id: 'mix', name: 'Mix', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  presets() {
    return [
      { name: '8-bit', bits: 8, rate: 16000, drive: 1, mix: 1 },
      { name: 'Lo-fi', bits: 11, rate: 22050, drive: 1.5, mix: 0.5 },
      { name: 'Radio', bits: 6, rate: 8000, drive: 2.5, mix: 0.8 },
      { name: 'Destroy', bits: 3, rate: 3000, drive: 5, mix: 1 },
    ];
  },
  create(sampleRate) { return new Crusher(sampleRate); },
};

class Crusher {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.acc = 1;
    this.holdL = 0;
    this.holdR = 0;
  }

  set(p) {
    this.levels = Math.pow(2, p.bits - 1);
    this.step = Math.min(1, p.rate / this.sr);
    this.drive = p.drive;
    this.mix = p.mix;
  }

  reset() {}

  process(left, right, n) {
    const q = this.levels;
    for (let i = 0; i < n; i++) {
      this.acc += this.step;
      if (this.acc >= 1) {
        this.acc -= 1;
        this.holdL = Math.round(Math.tanh(left[i] * this.drive) * q) / q;
        this.holdR = Math.round(Math.tanh(right[i] * this.drive) * q) / q;
      }
      left[i] = left[i] * (1 - this.mix) + this.holdL * this.mix;
      right[i] = right[i] * (1 - this.mix) + this.holdR * this.mix;
    }
  }
}
