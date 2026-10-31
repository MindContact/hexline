// Tonewheel organ, stereo, in the style of the 1950s-60s electromechanical
// organs: nine drawbars of sine tonewheels, percussion on the second or
// third harmonic, key click, the scanner vibrato/chorus, overdrive and a
// rotary speaker (horn and drum spinning at their own speeds, with their
// own inertia). Hxy plays a chord on the note row; Sxx sets the rotary:
// S00 slow, S01 fast, S02 brake.

import { TWO_PI, mtof, Svf, Noise, chordIntervals } from '../dsp.js';

// Footages 16', 5 1/3', 8', 4', 2 2/3', 2', 1 3/5', 1 1/3', 1' as ratios
// of the 8' pitch.
export const FOOTAGES = ["16'", "5⅓'", "8'", "4'", "2⅔'", "2'", "1⅗'", "1⅓'", "1'"];
const RATIOS = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8];
// The top tonewheels stop around here; higher partials fold back an octave.
const TOP_WHEEL = 5900;
const POOL = 8;

// Scanner depth in ms for V1-V3; C1-C3 mix the same with the dry signal.
const SCANNER = { off: 0, v1: 0.25, v2: 0.5, v3: 0.9, c1: 0.25, c2: 0.5, c3: 0.9 };

// Rotor speeds (Hz) for slow / fast / brake, and their inertia (seconds).
const HORN = [0.8, 6.8, 0];
const DRUM = [0.65, 5.9, 0];
const HORN_INERTIA = 0.7;
const DRUM_INERTIA = 3.5;

function barGain(v) {
  return v <= 0 ? 0 : Math.pow(10, (-(8 - v) * 3) / 20);
}

class Voice {
  constructor() {
    this.phase = new Float64Array(9);
    this.active = false;
    this.gate = false;
    this.amp = 0;
    this.perc = 0;
    this.click = 0;
    this.pitch = 60;
    this.interval = 0;
    this.group = 0;
    this.age = 0;
  }
}

class Line {
  constructor(size) {
    this.buf = new Float32Array(size);
    this.pos = 0;
  }

  write(x) {
    this.buf[this.pos] = x;
    if (++this.pos === this.buf.length) this.pos = 0;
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
}

class TonewheelDevice {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.voices = Array.from({ length: POOL }, () => new Voice());
    this.group = 0;
    this.inst = null;
    this.pitch = 60;
    this.justStarted = false;
    this.noise = new Noise(777);
    this.clickFilter = new Svf();
    this.clickFilter.set(2500, 0.4, sampleRate);
    this.scanLine = new Line(Math.ceil(0.005 * sampleRate));
    this.scanPhase = 0;
    this.split = 0;
    this.hornL = new Line(Math.ceil(0.004 * sampleRate));
    this.hornR = new Line(Math.ceil(0.004 * sampleRate));
    this.hornAngle = 0;
    this.drumAngle = 0;
    this.hornSpeed = HORN[0];
    this.drumSpeed = DRUM[0];
    this.override = -1;
    this.lastSetting = -1;
    this.percArmed = true;
  }

  configure() {}

  start(interval) {
    let v = this.voices.find((x) => !x.active);
    if (!v) v = this.voices.reduce((a, b) => (b.age > a.age ? b : a));
    v.active = true;
    v.gate = true;
    v.amp = v.amp || 0;
    v.pitch = this.pitch;
    v.interval = interval;
    v.group = this.group;
    v.age = 0;
    v.click = 1;
    v.perc = this.percArmed ? 1 : 0;
  }

  noteOn(inst, pitch) {
    for (const v of this.voices) if (v.group === this.group) v.gate = false;
    // A track plays one note per row, so every new note is a fresh attack;
    // the extra notes of a chord (H) do not strike the percussion again.
    this.percArmed = true;
    this.group++;
    this.inst = inst;
    this.pitch = pitch;
    this.justStarted = true;
    this.start(0);
  }

  noteOff() {
    for (const v of this.voices) if (v.group === this.group) v.gate = false;
  }

  command(letter, param) {
    if (letter === 'H' && this.justStarted && this.inst) {
      this.percArmed = false;
      for (const interval of chordIntervals(param).slice(1)) this.start(interval);
    } else if (letter === 'S') {
      this.override = Math.min(2, param);
    }
  }

  tick(pitch) {
    this.justStarted = false;
    this.pitch = pitch;
    for (const v of this.voices) if (v.group === this.group) v.pitch = pitch;
  }

  render(left, right, n) {
    const ins = this.inst;
    left.fill(0, 0, n);
    right.fill(0, 0, n);
    if (!ins) return;
    const sr = this.sr;
    const gains = ins.drawbars.map(barGain);
    // With percussion on, the 1' bar drops out, as on the original.
    if (ins.perc) gains[8] = 0;
    const percRatio = ins.percHarmonic === 3 ? 3 : 2;
    const percDecay = Math.exp(-1 / ((ins.percFast ? 0.2 : 1) * sr));
    const percLevel = (ins.percSoft ? 0.5 : 1) * (ins.perc ? 1 : 0);
    const attack = 1 - Math.exp(-1 / (0.003 * sr));
    const release = 1 - Math.exp(-1 / (0.012 * sr));
    const clickDecay = Math.exp(-1 / (0.004 * sr));
    const mono = left;

    for (const v of this.voices) {
      if (!v.active) continue;
      const base = mtof(v.pitch + v.interval);
      const steps = RATIOS.map((r) => {
        let f = base * r;
        while (f > TOP_WHEEL) f /= 2;
        return (TWO_PI * f) / sr;
      });
      const percStep = (TWO_PI * Math.min(base * percRatio, TOP_WHEEL * 1.5)) / sr;
      for (let i = 0; i < n; i++) {
        v.amp += ((v.gate ? 1 : 0) - v.amp) * (v.gate ? attack : release);
        let s = 0;
        for (let k = 0; k < 9; k++) {
          v.phase[k] += steps[k];
          if (v.phase[k] > TWO_PI) v.phase[k] -= TWO_PI;
          if (gains[k]) s += Math.sin(v.phase[k]) * gains[k];
        }
        if (v.perc > 1e-4 && percLevel) {
          // The percussion rides the matching tonewheel's phase.
          s += Math.sin(v.phase[percRatio === 2 ? 3 : 4]) * v.perc * percLevel * 1.4;
          v.perc *= percDecay;
        }
        if (v.click > 1e-3) {
          s += this.clickFilter.process(this.noise.next()) * v.click * ins.click * 1.5;
          v.click *= clickDecay;
        }
        mono[i] += s * v.amp * 0.18;
      }
      v.age += n;
      if (!v.gate && v.amp < 1e-4) {
        v.active = false;
        v.amp = 0;
      }
    }

    // Scanner vibrato / chorus.
    const depth = (SCANNER[ins.vibrato] || 0) * sr / 1000;
    const chorus = ins.vibrato && ins.vibrato[0] === 'c';
    const scanStep = (TWO_PI * 6.9) / sr;
    // Rotary speed: an instrument change wins over an earlier S command.
    if (ins.rotarySpeed !== this.lastSetting) {
      this.lastSetting = ins.rotarySpeed;
      this.override = -1;
    }
    const speed = this.override >= 0 ? this.override : ins.rotarySpeed;
    const hornTarget = HORN[speed];
    const drumTarget = DRUM[speed];
    const hornK = 1 - Math.exp(-1 / (HORN_INERTIA * sr));
    const drumK = 1 - Math.exp(-1 / (DRUM_INERTIA * sr));
    const splitK = 1 - Math.exp((-TWO_PI * 800) / sr);
    const drive = ins.drive;
    const norm = Math.tanh(drive * 0.5) || 1;
    for (let i = 0; i < n; i++) {
      let x = mono[i];
      if (depth > 0) {
        this.scanLine.write(x);
        this.scanPhase += scanStep;
        if (this.scanPhase > TWO_PI) this.scanPhase -= TWO_PI;
        const wet = this.scanLine.read(1 + depth * (1 + Math.sin(this.scanPhase)));
        x = chorus ? (x + wet) * 0.6 : wet;
      }
      x = Math.tanh(x * drive * 0.5) / norm;
      if (!ins.rotary) {
        left[i] = x * ins.volume;
        right[i] = x * ins.volume;
        continue;
      }
      this.hornSpeed += (hornTarget - this.hornSpeed) * hornK;
      this.drumSpeed += (drumTarget - this.drumSpeed) * drumK;
      this.hornAngle = (this.hornAngle + (TWO_PI * this.hornSpeed) / sr) % TWO_PI;
      this.drumAngle = (this.drumAngle + (TWO_PI * this.drumSpeed) / sr) % TWO_PI;
      this.split += (x - this.split) * splitK;
      const low = this.split;
      const high = x - low;
      // Horn: Doppler from a moving delay and loudness from facing the mic;
      // the two mics sit on opposite sides.
      this.hornL.write(high);
      this.hornR.write(high);
      const hs = Math.sin(this.hornAngle);
      const hc = Math.cos(this.hornAngle);
      const hd = 0.0012 * sr;
      const hl = this.hornL.read(1 + hd * (1 + hs)) * (1 + 0.45 * hc);
      const hr = this.hornR.read(1 + hd * (1 - hs)) * (1 - 0.45 * hc);
      const dc = Math.cos(this.drumAngle);
      const dl = low * (1 + 0.25 * dc);
      const dr = low * (1 - 0.25 * dc);
      left[i] = (hl * 0.8 + dl) * ins.volume;
      right[i] = (hr * 0.8 + dr) * ins.volume;
    }
  }
}

function organ(drawbars, fields = {}) {
  return {
    drawbars: drawbars.split('').map(Number),
    perc: false, percHarmonic: 3, percFast: true, percSoft: false,
    click: 0.4, vibrato: 'c3', drive: 1.5, rotary: true, rotarySpeed: 0, volume: 0.9,
    ...fields,
  };
}

export default {
  api: 1,
  id: 'tonewheel',
  name: 'Tonewheel',
  tag: 'TW',
  channels: 2,
  createInstrument() { return organ('888000000'); },
  presets() {
    return [
      { name: 'Organ jazz', ...organ('888000000', { perc: true, percHarmonic: 3, percFast: true, vibrato: 'c3', drive: 1.2 }) },
      { name: 'Organ gospel', ...organ('888800000', { click: 0.6, rotarySpeed: 1, drive: 2.2 }) },
      { name: 'Organ rock', ...organ('888888888', { drive: 5, click: 0.5, rotarySpeed: 1, vibrato: 'off' }) },
      { name: 'Organ soft', ...organ('008800000', { click: 0.15, vibrato: 'v2', drive: 1 }) },
      { name: 'Organ skank', ...organ('838000000', { perc: true, percHarmonic: 2, click: 0.7, vibrato: 'off', rotary: false, drive: 2 }) },
    ];
  },
  commands: {
    H: { name: 'chord', describe: (p) => `chord: note +${p >> 4} +${p & 15} semitones` },
    S: { name: 'rotary speed', describe: (p) => `rotary ${['slow', 'fast', 'brake'][Math.min(2, p)]}` },
  },
  create(sampleRate) { return new TonewheelDevice(sampleRate); },
};
