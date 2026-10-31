// Hexline device for the AY-3-8910 / YM2149 (chip.js): one chip per track,
// channel A sounds. The instrument is a per-tick table, like the "samples"
// of AY trackers: each line sets tone on/off, noise on/off, volume, a note
// offset (or absolute note) and the noise period, with a loop point. With
// the envelope on, the hardware envelope runs at a ratio of the note's
// frequency: the classic "buzzer" bass.
//
// Commands: Nxx noise period, Yx_ envelope shape x (restarts it),
// Zxx envelope ratio (period = tone period * xx / 16).

import { AyChip, CLOCKS, noteToPeriod } from './chip.js';

const GAIN = 0.9;

class AyDevice {
  constructor(sampleRate) {
    this.chip = new AyChip(sampleRate);
    this.inst = null;
    this.pos = 0;
    this.frame = 0;
    this.gate = false;
    this.release = 0;
    this.envRatio = 16;
    this.noise = -1;
  }

  configure() {}

  noteOn(inst) {
    this.inst = inst;
    this.pos = 0;
    this.frame = 0;
    this.gate = true;
    this.release = 1;
    this.noise = -1;
    this.chip.setClock(CLOCKS[inst.clock] || CLOCKS.zx);
    this.chip.setModel(inst.clock === 'st');
    this.envRatio = inst.envRatio;
    if (inst.env) this.chip.setEnvShape(inst.envShape);
  }

  noteOff() {
    this.gate = false;
  }

  command(letter, param) {
    switch (letter) {
      case 'N': this.noise = param & 31; break;
      case 'Y': this.chip.setEnvShape(param >> 4); break;
      case 'Z': this.envRatio = param || 16; break;
      default: break;
    }
  }

  tick(pitch) {
    const ins = this.inst;
    if (!ins) return;
    const chip = this.chip;
    const table = ins.table;
    const line = table[Math.min(this.pos, table.length - 1)];
    // line: [tone, noise, volume, note, absolute, noisePeriod]
    const note = line[4] ? line[3] : pitch + line[3];
    const period = noteToPeriod(note, chip.clock);
    chip.setTonePeriod(0, period);
    chip.setMixer(0, !!line[0], !!line[1]);
    chip.setNoisePeriod(this.noise >= 0 ? this.noise : line[5]);
    if (ins.env) chip.setEnvPeriod((period * this.envRatio) / 256);
    // After the gate drops, the volume falls by `release` steps per tick.
    if (!this.gate) this.release = Math.max(0, this.release - (ins.releaseRate || 1) / 15);
    const vol = Math.round(line[2] * this.release);
    chip.setVolume(0, vol, ins.env && vol > 0);
    if (this.pos < table.length - 1) this.pos++;
    else if (ins.loop >= 0 && ins.loop < table.length) this.pos = ins.loop;
    this.frame++;
  }

  render(buffer, n) {
    const chip = this.chip;
    for (let i = 0; i < n; i++) buffer[i] = chip.render(1) * GAIN;
  }
}

function instrument(fields = {}) {
  return {
    clock: 'zx',
    table: [[1, 0, 15, 0, false, 0], [1, 0, 14, 0, false, 0], [1, 0, 13, 0, false, 0], [1, 0, 12, 0, false, 0]],
    loop: 3,
    releaseRate: 2,
    env: false,
    envShape: 8,
    envRatio: 16,
    ...fields,
  };
}

export default {
  api: 1,
  id: 'ay',
  name: 'AY/YM',
  tag: 'AY',

  createInstrument() {
    return instrument();
  },

  presets() {
    return [
      { name: 'AY square', ...instrument() },
      { name: 'AY buzz bass', ...instrument({ env: true, envShape: 8, envRatio: 16, table: [[0, 0, 15, 0, false, 0]], loop: 0 }) },
      {
        name: 'AY snare',
        ...instrument({
          table: [[1, 1, 15, 12, false, 6], [0, 1, 13, 0, false, 8], [0, 1, 11, 0, false, 10], [0, 1, 8, 0, false, 12], [0, 1, 5, 0, false, 14], [0, 0, 0, 0, false, 0]],
          loop: -1,
        }),
      },
      {
        name: 'AY arp',
        ...instrument({ table: [[1, 0, 13, 0, false, 0], [1, 0, 13, 4, false, 0], [1, 0, 13, 7, false, 0]], loop: 0 }),
      },
    ];
  },

  commands: {
    N: { name: 'noise period', describe: (p) => `noise period ${p & 31}` },
    Y: { name: 'envelope shape', describe: (p) => `envelope shape ${p >> 4} (restart)` },
    Z: { name: 'envelope ratio', describe: (p) => `envelope at ${(p || 16)}/16 of the tone period` },
  },

  create(sampleRate) {
    return new AyDevice(sampleRate);
  },
};
