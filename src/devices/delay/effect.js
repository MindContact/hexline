// Stereo delay with feedback, ping-pong and a darkening filter in the loop.
// Time in milliseconds, or in rows of the song when synced (follows Fxx).

const MAX_SECONDS = 2.5;

export default {
  api: 1,
  kind: 'effect',
  id: 'delay',
  name: 'Delay',
  params: [
    { id: 'sync', name: 'Sync', options: [[0, 'ms'], [1, 'rows']], default: 1 },
    { id: 'time', name: 'Time ms', min: 1, max: 2000, step: 1, default: 375, unit: 'ms' },
    { id: 'rows', name: 'Time rows', min: 1, max: 16, step: 1, default: 3 },
    { id: 'feedback', name: 'Feedback', min: 0, max: 0.95, step: 0.01, default: 0.45 },
    { id: 'pingpong', name: 'Ping-pong', options: [[0, 'off'], [1, 'on']], default: 1 },
    { id: 'tone', name: 'Tone', min: 0, max: 1, step: 0.01, default: 0.6 },
    { id: 'mix', name: 'Mix', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  presets() {
    return [
      { name: 'Dotted eighth', sync: 1, rows: 3, feedback: 0.45, pingpong: 1, tone: 0.6, mix: 1 },
      { name: 'Quarter ping-pong', sync: 1, rows: 4, feedback: 0.5, pingpong: 1, tone: 0.7, mix: 1 },
      { name: 'Slapback', sync: 0, time: 95, feedback: 0.1, pingpong: 0, tone: 0.8, mix: 1 },
      { name: 'Dub echo', sync: 1, rows: 3, feedback: 0.72, pingpong: 0, tone: 0.35, mix: 1 },
      { name: 'Long tape', sync: 0, time: 620, feedback: 0.6, pingpong: 1, tone: 0.3, mix: 1 },
    ];
  },
  create(sampleRate) { return new Delay(sampleRate); },
};

class Delay {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.size = Math.ceil(MAX_SECONDS * sampleRate);
    this.bufL = new Float32Array(this.size);
    this.bufR = new Float32Array(this.size);
    this.pos = 0;
    this.delay = -1;
    this.target = 1;
    this.lpL = 0;
    this.lpR = 0;
  }

  set(p, env) {
    const seconds = p.sync ? (p.rows * env.speed * 2.5) / env.bpm : p.time / 1000;
    this.target = Math.max(1, Math.min(this.size - 2, seconds * this.sr));
    if (this.delay < 0) this.delay = this.target;
    this.feedback = p.feedback;
    this.pingpong = !!p.pingpong;
    // One-pole low-pass in the loop: tone 1 is open, 0 dark.
    this.lpCoef = 0.08 + 0.92 * p.tone * p.tone;
    this.mix = p.mix;
  }

  reset() {
    this.bufL.fill(0);
    this.bufR.fill(0);
  }

  read(buf, d) {
    let x = this.pos - d;
    if (x < 0) x += this.size;
    const i = x | 0;
    const f = x - i;
    const j = i + 1 === this.size ? 0 : i + 1;
    return buf[i] + (buf[j] - buf[i]) * f;
  }

  process(left, right, n) {
    const { bufL, bufR, feedback, lpCoef, mix } = this;
    for (let i = 0; i < n; i++) {
      // Glide towards a new time instead of jumping (no clicks on tempo changes).
      this.delay += (this.target - this.delay) * 0.0005;
      const dl = this.read(bufL, this.delay);
      const dr = this.read(bufR, this.delay);
      this.lpL += (dl - this.lpL) * lpCoef;
      this.lpR += (dr - this.lpR) * lpCoef;
      const inL = left[i];
      const inR = right[i];
      if (this.pingpong) {
        bufL[this.pos] = (inL + inR) * 0.5 + this.lpR * feedback;
        bufR[this.pos] = this.lpL * feedback;
      } else {
        bufL[this.pos] = inL + this.lpL * feedback;
        bufR[this.pos] = inR + this.lpR * feedback;
      }
      if (++this.pos === this.size) this.pos = 0;
      left[i] = inL * (1 - mix) + dl * mix;
      right[i] = inR * (1 - mix) + dr * mix;
    }
  }
}
