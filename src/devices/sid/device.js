// One SID chip per track, playing one note at a time. Voice 1 sounds; voice 3
// stays silent (gate off) and only runs its oscillator, as the modulator for
// voice 1's ring modulation and hard sync (on the SID, voice 1 is modulated
// by voice 3). Voice 2 is unused.
//
// The instrument is a small per-tick program, like a C64 player routine's:
// a wave table (waveform plus note offset or absolute note), a pulse-width
// sweep, a filter sweep and a vibrato. Pattern commands P W L R U V
// override parts of it until the next note.

import { SidChip, noteToReg, TRI, SAW, PULSE, NOISE } from '../../../lib/sidicio/src/chip.js';

export { TRI, SAW, PULSE, NOISE };

const CARRIER = 0;
const MODULATOR = 2;

// One voice through sidicio's three-voice mix comes out at a third of full
// scale; bring it back up so a lone track is not quiet.
const VOICE_GAIN = 2;


class SidDevice {
  constructor(sampleRate) {
    this.chip = new SidChip(sampleRate);
    this.chip.setVolume(15);
    this.inst = null;
    this.frame = 0;
    this.tablePos = 0;
    this.pw = 0x800;
    this.pwDir = 1;
    this.cutoff = 0;
    this.cutDir = 1;
    this.adsr = [0, 0, 0, 0];
    this.overrideWave = -1;
    this.overridePw = false;
    this.filter = null;
  }

  configure(track) {
    this.chip.setModel(track.model === 8580 ? 8580 : 6581);
  }

  noteOn(inst, _pitch) {
    const chip = this.chip;
    this.inst = inst;
    this.frame = 0;
    this.tablePos = 0;
    this.pw = inst.pw;
    this.pwDir = 1;
    this.overrideWave = -1;
    this.overridePw = false;
    this.adsr = inst.adsr.slice();
    this.filter = inst.filter ? { ...inst.filter } : null;
    this.cutoff = this.filter ? this.filter.cutoff : 0;
    this.cutDir = 1;
    chip.setEnvelope(CARRIER, ...this.adsr);
    chip.setRing(CARRIER, !!inst.ring);
    chip.setSync(CARRIER, !!inst.sync);
    // Gate off then on in the same frame re-enters the attack from the
    // current level, which is how a player routine re-strikes a note.
    chip.setGate(CARRIER, false);
    chip.setGate(CARRIER, true);
    this.applyFilter();
  }

  noteOff() {
    this.chip.setGate(CARRIER, false);
  }

  command(letter, param) {
    const chip = this.chip;
    const hi = param >> 4;
    const lo = param & 15;
    switch (letter) {
      case 'P':
        this.pw = param << 4;
        this.overridePw = true;
        break;
      case 'W':
        this.overrideWave = lo;
        chip.setRing(CARRIER, (hi & 1) !== 0);
        chip.setSync(CARRIER, (hi & 2) !== 0);
        break;
      case 'L':
        if (!this.filter) this.filter = { cutoff: 0, resonance: 0, mode: 1, speed: 0, min: 0, max: 2047 };
        this.filter.speed = 0;
        this.cutoff = param << 3;
        this.applyFilter();
        break;
      case 'R':
        if (hi === 0) {
          this.filter = null;
        } else {
          if (!this.filter) this.filter = { cutoff: 1024, resonance: 0, mode: 1, speed: 0, min: 0, max: 2047 };
          this.filter.mode = hi & 7;
          this.filter.resonance = lo;
          if (!this.cutoff) this.cutoff = this.filter.cutoff;
        }
        this.applyFilter();
        break;
      case 'U':
        this.adsr[0] = hi;
        this.adsr[1] = lo;
        chip.setEnvelope(CARRIER, ...this.adsr);
        break;
      case 'V':
        this.adsr[2] = hi;
        this.adsr[3] = lo;
        chip.setEnvelope(CARRIER, ...this.adsr);
        break;
      default: break;
    }
  }

  applyFilter() {
    const f = this.filter;
    if (f) this.chip.setFilter(this.cutoff, f.resonance, f.mode, 1 << CARRIER);
    else this.chip.setFilter(1024, 0, 1, 0);
  }

  // pitch: MIDI note, fractional, after the pattern's own pitch effects.
  tick(pitch) {
    const ins = this.inst;
    if (!ins) return;
    const chip = this.chip;
    let note = pitch;
    let wave = 0;
    const table = ins.wave;
    if (table && table.length) {
      const e = table[this.tablePos];
      wave = e[0];
      note = e[2] ? e[1] : pitch + e[1];
      if (this.tablePos < table.length - 1) this.tablePos++;
      else if (ins.waveLoop >= 0 && ins.waveLoop < table.length) this.tablePos = ins.waveLoop;
    }
    if (this.overrideWave >= 0) wave = this.overrideWave;
    const vib = ins.vib;
    if (vib && vib[1] && this.frame >= vib[0]) {
      note += Math.sin((this.frame - vib[0]) * vib[2]) * vib[1];
    }
    chip.setFrequency(CARRIER, noteToReg(note));
    chip.setFrequency(MODULATOR, noteToReg(note + (ins.modPitch || 0)));
    chip.setWaveform(CARRIER, wave);

    if (ins.pwSpeed && !this.overridePw) {
      this.pw += ins.pwSpeed * this.pwDir;
      if (this.pw > ins.pwMax) { this.pw = ins.pwMax; this.pwDir = -1; }
      if (this.pw < ins.pwMin) { this.pw = ins.pwMin; this.pwDir = 1; }
    }
    chip.setPulseWidth(CARRIER, this.pw);

    const f = this.filter;
    if (f && f.speed) {
      this.cutoff += f.speed * this.cutDir;
      if (this.cutoff > f.max) { this.cutoff = f.max; this.cutDir = -1; }
      if (this.cutoff < f.min) { this.cutoff = f.min; this.cutDir = 1; }
      this.applyFilter();
    }
    this.frame++;
  }

  render(buffer, n) {
    const chip = this.chip;
    for (let i = 0; i < n; i++) buffer[i] = chip.render() * VOICE_GAIN;
  }
}

const WAVE_NAMES = [[TRI, 'tri'], [SAW, 'saw'], [PULSE, 'pulse'], [NOISE, 'noise']];
const FILTER_NAMES = ['off', 'low-pass', 'band-pass', 'LP+BP', 'high-pass', 'notch', 'BP+HP', 'all'];

function sidInstrument(fields = {}) {
  return {
    adsr: [0, 9, 8, 4],
    wave: [[PULSE, 0, false]],
    waveLoop: -1,
    pw: 0x800, pwSpeed: 0, pwMin: 0x100, pwMax: 0xf00,
    filter: null,
    ring: false, sync: false, modPitch: 0,
    vib: [0, 0, 0],
    ...fields,
  };
}

export default {
  api: 1,
  id: 'sid',
  name: 'SID',
  tag: 'SID',

  createInstrument() {
    return sidInstrument();
  },

  presets() {
    return [
      { name: 'Pulse', ...sidInstrument({ pwSpeed: 24, pwMin: 0x200, pwMax: 0xe00 }) },
      { name: 'Saw bass', ...sidInstrument({ adsr: [0, 8, 6, 2], wave: [[SAW, 0, false]] }) },
      { name: 'Tri lead', ...sidInstrument({ adsr: [1, 9, 10, 6], wave: [[TRI, 0, false]], vib: [12, 0.25, 0.5] }) },
      {
        name: 'Drum',
        ...sidInstrument({
          adsr: [0, 8, 0, 0],
          wave: [[NOISE, 88, true], [PULSE, 0, false], [PULSE, -3, false], [NOISE, 70, true]],
          pw: 0x400,
        }),
      },
    ];
  },

  commands: {
    P: { name: 'pulse width', describe: (p) => `pulse width ${(p << 4).toString(16).toUpperCase().padStart(3, '0')}` },
    W: {
      name: 'waveform',
      describe: (p) => {
        const waves = WAVE_NAMES.filter(([b]) => p & b).map(([, n]) => n).join('+') || 'silent';
        const mods = [(p >> 4) & 1 ? 'ring' : '', (p >> 4) & 2 ? 'sync' : ''].filter(Boolean).join('+');
        return `wave ${waves}${mods ? `, ${mods}` : ''}`;
      },
    },
    L: { name: 'filter cutoff', describe: (p) => `filter cutoff ${p << 3}` },
    R: { name: 'filter mode', describe: (p) => `filter ${FILTER_NAMES[(p >> 4) & 7]}, resonance ${p & 15}` },
    U: { name: 'attack/decay', describe: (p) => `attack ${p >> 4}, decay ${p & 15}` },
    V: { name: 'sustain/release', describe: (p) => `sustain ${p >> 4}, release ${p & 15}` },
  },

  create(sampleRate) {
    return new SidDevice(sampleRate);
  },
};
