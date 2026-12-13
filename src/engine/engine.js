// The engine: replayer and mixer. Walks the order list one tick at a time,
// FastTracker 2 style (speed = ticks per row, tick rate = BPM * 2 / 5 Hz),
// applies the generic effects (pitch, volume, flow) and drives the devices.
// Device-specific commands are passed straight to the device.
//
// A track is one monophonic channel. The instrument names its device (SID,
// sampler, ...); a channel creates one device of each kind it meets and
// plays through the current instrument's, while the others ring out.
//
// Pure computation: runs in the AudioWorklet and in Node (tests, WAV export).

import { EMPTY, NOTE, INST, VOL, FX, PARAM, NOTE_OFF, MIDI_OFFSET, MAX_VOLUME, fxChar } from './song.js';
import { patternEnvelopes, envelopeValue } from './envelopes.js';
import { createDevice, getDevice, getEffect, DEFAULT_DEVICE, HOST_COMMANDS } from '../devices/index.js';

const CHUNK = 1024;
const JAM_VOICES = 16;
// Samples of each track's output kept for the oscilloscopes (power of two).
export const SCOPE_SIZE = 1024;
const EMPTY_CELL = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];

const FX_ARP = 0x0;
const FX_PORTA_UP = 0x1;
const FX_PORTA_DOWN = 0x2;
const FX_TONE_PORTA = 0x3;
const FX_VIBRATO = 0x4;
const FX_PAN = 0x8;
const FX_VOL_SLIDE = 0xa;
const FX_JUMP = 0xb;
const FX_VOLUME = 0xc;
const FX_BREAK = 0xd;
const FX_EXTENDED = 0xe;
const FX_SPEED = 0xf;
const FX_KEY_OFF = 20; // K

function clampVolume(v) {
  return v < 0 ? 0 : v > MAX_VOLUME ? MAX_VOLUME : v;
}

function createChannel() {
  return {
    devices: {},
    device: null,
    buf: new Float32Array(CHUNK),
    bufR: new Float32Array(CHUNK),
    mix: new Float32Array(CHUNK),
    mixR: new Float32Array(CHUNK),
    stereo: false,
    scope: new Float32Array(SCOPE_SIZE),
    inst: null,
    active: false,
    pitch: 60,
    target: 60,
    volume: MAX_VOLUME,
    pan: null,
    fx: EMPTY,
    param: 0,
    portaSpeed: 0,
    toneSpeed: 0,
    vibSpeed: 0,
    vibDepth: 0,
    vibPos: 0,
    volSlide: 0,
    delayed: null,
    gainL: 0,
    gainR: 0,
  };
}

export class Engine {
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
    this.song = null;
    this.channels = [];
    this.muted = [];
    this.master = 0.5;
    this.playing = false;
    this.patternMode = false;
    this.order = 0;
    this.pattern = 0;
    this.row = 0;
    this.tick = 0;
    this.speed = 6;
    this.bpm = 125;
    this.countdown = 0;
    this.jump = -1;
    this.breakRow = -1;
    this.onRow = null;
    this.scopePos = 0;
    this.sendFx = [];
    this.masterFx = [];
    this.jam = [];
    this.jamClock = 0;
    // Values moved by envelopes: what the song had, to put back on stop,
    // and what was set last, not to set it again every tick.
    this.envSaved = new Map();
    this.envLast = new Map();
    this.updateTickLength();
  }

  // Effect instances for a list of song slots ({ device, params }), reusing
  // the ones whose kind did not change, so a tail is not cut by an edit.
  syncEffects(current, slots) {
    const env = { bpm: this.bpm, speed: this.speed, sampleRate: this.sampleRate };
    return slots.map((slot, i) => {
      const def = getEffect(slot.device);
      if (!def) return null;
      let fx = current[i];
      if (!fx || fx.kind !== slot.device) {
        fx = { kind: slot.device, instance: def.create(this.sampleRate), l: new Float32Array(CHUNK), r: new Float32Array(CHUNK) };
      }
      fx.slot = slot;
      fx.instance.set(slot.params, env);
      return fx;
    });
  }

  updateTickLength() {
    this.tickSamples = (this.sampleRate * 5) / (this.bpm * 2);
    const env = { bpm: this.bpm, speed: this.speed, sampleRate: this.sampleRate };
    for (const fx of [...(this.sendFx || []), ...(this.masterFx || [])]) {
      if (fx) fx.instance.set(fx.slot.params, env);
    }
  }

  // Sets one value inside the song by path (['sends', 0, 'params', 'time'])
  // without sending the whole song: MIDI controllers and sliders.
  setValue(path, value) {
    if (!this.song) return;
    let obj = this.song;
    for (let i = 0; i < path.length - 1; i++) {
      obj = obj[path[i]];
      if (obj === undefined || obj === null) return;
    }
    obj[path[path.length - 1]] = value;
    if (path[0] === 'sends' || path[0] === 'master') {
      this.sendFx = this.syncEffects(this.sendFx, this.song.sends || []);
      this.masterFx = this.syncEffects(this.masterFx, this.song.master || []);
    } else if (path[0] === 'tracks') {
      const ch = this.channels[path[1]];
      if (ch) for (const d of Object.values(ch.devices)) d.configure(this.song.tracks[path[1]]);
    }
  }

  // Takes a new version of the song (after an edit) without stopping.
  setSong(song) {
    this.song = song;
    // A fresh song carries its own values: nothing to put back.
    this.envSaved.clear();
    this.envLast.clear();
    const tracks = song.tracks;
    for (let i = 0; i < tracks.length; i++) {
      if (!this.channels[i]) this.channels[i] = createChannel();
      for (const device of Object.values(this.channels[i].devices)) device.configure(tracks[i]);
    }
    this.channels.length = tracks.length;
    this.sendFx = this.syncEffects(this.sendFx, song.sends || []);
    this.masterFx = this.syncEffects(this.masterFx, song.master || []);
    // Patterns or orders may have been deleted under the play position.
    if (this.order >= song.orders.length) this.order = 0;
    if (!song.patterns[this.pattern]) {
      this.pattern = this.patternMode ? 0 : song.orders[this.order];
      this.row = 0;
    }
    if (this.row >= song.patterns[this.pattern].rows) this.row = 0;
    if (!this.playing) {
      this.speed = song.speed;
      this.bpm = song.bpm;
      this.updateTickLength();
    }
  }

  // Song mode starts at an order position; pattern mode loops one pattern.
  play({ order = 0, row = 0, pattern = -1 } = {}) {
    const song = this.song;
    if (!song) return;
    this.patternMode = pattern >= 0;
    this.order = Math.min(order, song.orders.length - 1);
    this.pattern = this.patternMode ? pattern : song.orders[this.order];
    this.row = row;
    this.tick = 0;
    this.speed = song.speed;
    this.bpm = song.bpm;
    this.updateTickLength();
    this.countdown = 0;
    for (const ch of this.channels) {
      ch.volume = MAX_VOLUME;
      ch.pan = null;
      ch.fx = EMPTY;
      ch.delayed = null;
    }
    this.playing = true;
  }

  stop() {
    this.playing = false;
    this.restoreEnvelopes();
    for (const ch of this.channels) {
      for (const device of Object.values(ch.devices)) device.noteOff();
      ch.fx = EMPTY;
      ch.delayed = null;
    }
  }

  // The pattern's envelopes at this tick: each sets its value in the song,
  // as a slider would.
  applyEnvelopes() {
    const list = patternEnvelopes(this.currentPattern());
    if (!list.length) return;
    const pos = this.row + this.tick / this.speed;
    for (const env of list) {
      const value = envelopeValue(env, pos);
      if (value === null) continue;
      const key = env.path.join('/');
      if (this.envLast.get(key) === value) continue;
      if (!this.envSaved.has(key)) {
        let obj = this.song;
        for (const k of env.path) obj = obj === undefined || obj === null ? undefined : obj[k];
        if (typeof obj !== 'number') continue;
        this.envSaved.set(key, { path: env.path, value: obj });
      }
      this.envLast.set(key, value);
      this.setValue(env.path, value);
    }
  }

  // Playback over: the values the envelopes moved go back to the song's.
  restoreEnvelopes() {
    for (const { path, value } of this.envSaved.values()) this.setValue(path, value);
    this.envSaved.clear();
    this.envLast.clear();
  }

  // Silence now, whatever the devices do: stop, then throw away every synth
  // and effect instance (tails, delay lines, stuck notes) and start clean.
  panic() {
    this.playing = false;
    this.channels = this.channels.map(() => createChannel());
    this.jam = [];
    this.sendFx = [];
    this.masterFx = [];
    if (this.song) this.setSong(this.song);
  }

  setMuted(muted) {
    this.muted = muted.slice();
  }

  // Jam: notes played live, outside the pattern. Each held key gets its own
  // channel from a pool, so playing is polyphonic even though a track plays
  // one note at a time; the channel sounds with the track's volume, pan and
  // sends. `key` names the key or MIDI note, so its release finds it.
  preview(track, note, instIndex, key = 'default') {
    const ins = this.song && this.song.instruments[instIndex - 1];
    if (!ins || !this.song.tracks[track]) return;
    if (note === NOTE_OFF) {
      for (const j of this.jam) if (j.track === track) this.release(j.ch);
      return;
    }
    let j = this.jam.find((x) => x.key === key);
    if (!j) {
      if (this.jam.length < JAM_VOICES) {
        j = { ch: createChannel(), key, track, held: false, age: 0 };
        this.jam.push(j);
      } else {
        // Steal the oldest released voice, else the oldest.
        const released = this.jam.filter((x) => !x.held);
        j = (released.length ? released : this.jam).reduce((a, b) => (b.age < a.age ? b : a));
      }
    }
    if (j.track !== track) {
      this.release(j.ch);
      j.ch = createChannel();
    }
    j.key = key;
    j.track = track;
    j.held = true;
    j.age = ++this.jamClock;
    j.ch.inst = ins;
    j.ch.volume = MAX_VOLUME;
    this.strike(j.ch, note + MIDI_OFFSET, track);
  }

  previewOff(track, key = 'default') {
    const j = this.jam.find((x) => x.key === key);
    if (!j) return;
    j.held = false;
    this.release(j.ch);
  }

  // The channel's device for an instrument, created the first time.
  // `track` is the index of the track whose settings it takes.
  deviceFor(ch, ins, track = this.channels.indexOf(ch)) {
    const kind = ins.device || DEFAULT_DEVICE;
    let device = ch.devices[kind];
    if (!device) {
      device = createDevice(kind, this.sampleRate);
      // Stereo devices (channels: 2) render left and right.
      device.stereo = getDevice(kind).channels === 2;
      if (device.stereo) ch.stereo = true;
      device.configure(this.song.tracks[track] || this.song.tracks[0]);
      ch.devices[kind] = device;
    }
    return device;
  }

  release(ch) {
    if (ch.device) ch.device.noteOff();
  }

  strike(ch, pitch, track) {
    ch.pitch = pitch;
    ch.target = pitch;
    ch.active = true;
    ch.vibPos = 0;
    const device = this.deviceFor(ch, ch.inst, track);
    // Switching instrument kind: the old device lets its note go.
    if (ch.device && ch.device !== device) this.release(ch);
    ch.device = device;
    device.noteOn(ch.inst, pitch);
  }

  currentPattern() {
    return this.song.patterns[this.pattern];
  }

  triggerCell(ch, cell) {
    const ii = cell[INST];
    if (ii !== EMPTY) {
      const ins = this.song.instruments[ii - 1];
      if (ins) {
        ch.inst = ins;
        ch.volume = MAX_VOLUME;
      }
    }
    const note = cell[NOTE];
    if (note === NOTE_OFF) {
      this.release(ch);
    } else if (note !== EMPTY && ch.inst) {
      const pitch = note + MIDI_OFFSET;
      if (cell[FX] === FX_TONE_PORTA && ch.active) ch.target = pitch;
      else this.strike(ch, pitch);
    }
    if (cell[VOL] !== EMPTY) ch.volume = clampVolume(cell[VOL]);
  }

  readRow() {
    const pat = this.currentPattern();
    this.jump = -1;
    this.breakRow = -1;
    for (let t = 0; t < this.channels.length; t++) {
      const ch = this.channels[t];
      const cell = (pat && pat.tracks[t] && pat.tracks[t][this.row]) || EMPTY_CELL;
      const fx = cell[FX];
      const param = cell[PARAM] === EMPTY ? 0 : cell[PARAM];
      ch.fx = fx;
      ch.param = param;
      ch.delayed = null;
      if (fx === FX_EXTENDED && param >> 4 === 0xd && (param & 15) > 0) ch.delayed = cell;
      else this.triggerCell(ch, cell);
      this.rowEffect(ch, fx, param);
    }
    if (this.onRow) this.onRow(this.order, this.pattern, this.row);
  }

  rowEffect(ch, fx, param) {
    const hi = param >> 4;
    const lo = param & 15;
    switch (fx) {
      case EMPTY: case FX_ARP: break;
      case FX_PORTA_UP: case FX_PORTA_DOWN:
        if (param) ch.portaSpeed = param;
        break;
      case FX_TONE_PORTA:
        if (param) ch.toneSpeed = param;
        break;
      case FX_VIBRATO:
        if (hi) ch.vibSpeed = hi;
        if (lo) ch.vibDepth = lo;
        break;
      case FX_PAN: ch.pan = (param / 255) * 2 - 1; break;
      case FX_VOL_SLIDE:
        if (param) ch.volSlide = param;
        break;
      case FX_JUMP: this.jump = param; break;
      case FX_VOLUME: ch.volume = clampVolume(param); break;
      case FX_BREAK: this.breakRow = param; break;
      case FX_EXTENDED:
        switch (hi) {
          case 0x1: ch.pitch += lo / 16; break;
          case 0x2: ch.pitch -= lo / 16; break;
          case 0xa: ch.volume = clampVolume(ch.volume + lo); break;
          case 0xb: ch.volume = clampVolume(ch.volume - lo); break;
          case 0xc: if (lo === 0) this.release(ch); break;
          default: break;
        }
        break;
      case FX_SPEED:
        if (param < 0x20) this.speed = param || 1;
        else this.bpm = param;
        this.updateTickLength();
        break;
      case FX_KEY_OFF:
        if (param === 0) this.release(ch);
        break;
      default:
        // Every other letter belongs to the device (docs/devices.md).
        if (ch.device) {
          const letter = fxChar(fx);
          if (!HOST_COMMANDS.includes(letter)) ch.device.command(letter, param);
        }
        break;
    }
  }

  // Effects that run on ticks after the first of a row.
  tickEffect(ch) {
    const tick = this.tick;
    const param = ch.param;
    const hi = param >> 4;
    const lo = param & 15;
    switch (ch.fx) {
      case FX_PORTA_UP: ch.pitch += ch.portaSpeed / 16; break;
      case FX_PORTA_DOWN: ch.pitch -= ch.portaSpeed / 16; break;
      case FX_TONE_PORTA: {
        const step = ch.toneSpeed / 16;
        if (ch.pitch < ch.target) ch.pitch = Math.min(ch.target, ch.pitch + step);
        else if (ch.pitch > ch.target) ch.pitch = Math.max(ch.target, ch.pitch - step);
        break;
      }
      case FX_VIBRATO: ch.vibPos += ch.vibSpeed; break;
      case FX_VOL_SLIDE: {
        const s = ch.volSlide;
        ch.volume = clampVolume(ch.volume + ((s >> 4) ? (s >> 4) : -(s & 15)));
        break;
      }
      case FX_EXTENDED:
        if (hi === 0x9 && lo && tick % lo === 0 && ch.device) ch.device.noteOn(ch.inst, ch.pitch);
        else if (hi === 0xc && tick === lo) this.release(ch);
        else if (hi === 0xd && tick === lo && ch.delayed) {
          this.triggerCell(ch, ch.delayed);
          ch.delayed = null;
        }
        break;
      case FX_KEY_OFF:
        if (tick === param) this.release(ch);
        break;
      default: break;
    }
    if (ch.pitch < 0) ch.pitch = 0;
    else if (ch.pitch > 127) ch.pitch = 127;
  }

  // Pitch the device hears this tick: the channel pitch plus arpeggio and
  // vibrato, which do not move the channel pitch itself.
  outputPitch(ch) {
    let pitch = ch.pitch;
    if (ch.fx === FX_ARP && ch.param) {
      const step = this.tick % 3;
      pitch += step === 1 ? ch.param >> 4 : step === 2 ? ch.param & 15 : 0;
    } else if (ch.fx === FX_VIBRATO) {
      pitch += (Math.sin((ch.vibPos * 2 * Math.PI) / 64) * ch.vibDepth) / 8;
    }
    return pitch;
  }

  advanceRow() {
    const song = this.song;
    if (this.patternMode) {
      this.row = this.breakRow >= 0 ? this.breakRow : this.row + 1;
    } else if (this.jump >= 0) {
      this.order = this.jump;
      this.row = this.breakRow >= 0 ? this.breakRow : 0;
    } else if (this.breakRow >= 0) {
      this.order++;
      this.row = this.breakRow;
    } else {
      this.row++;
    }
    if (!this.patternMode) {
      if (this.row >= this.currentPattern().rows) {
        this.order++;
        this.row = 0;
      }
      if (this.order >= song.orders.length) {
        this.order = song.restart < song.orders.length ? song.restart : 0;
      }
      this.pattern = song.orders[this.order];
    }
    const rows = this.currentPattern().rows;
    if (this.row >= rows) this.row = this.patternMode ? 0 : rows - 1;
  }

  clockTick() {
    if (this.playing && this.song) {
      this.applyEnvelopes();
      if (this.tick === 0) this.readRow();
      for (const ch of this.channels) {
        if (this.tick > 0) this.tickEffect(ch);
        if (ch.device) ch.device.tick(this.outputPitch(ch));
      }
      if (++this.tick >= this.speed) {
        this.tick = 0;
        this.advanceRow();
      }
    } else {
      for (const ch of this.channels) if (ch.device) ch.device.tick(ch.pitch);
    }
    for (const j of this.jam) if (j.ch.device) j.ch.device.tick(j.ch.pitch);
  }

  // Copies the latest SCOPE_SIZE samples of every track, oldest first, one
  // track after another, into `out` (length tracks * SCOPE_SIZE).
  readScopes(out) {
    const p = this.scopePos;
    this.channels.forEach((ch, t) => {
      const base = t * SCOPE_SIZE;
      out.set(ch.scope.subarray(p), base);
      out.set(ch.scope.subarray(0, p), base + SCOPE_SIZE - p);
    });
  }

  // Renders one channel's devices and adds them, with the track's volume,
  // pan and sends, into the mix. `addScope`: add to the track's scope
  // instead of writing it (jam voices on top of the track).
  mixChannel(ch, t, left, right, off, len, addScope) {
    const track = this.song.tracks[t];
    const sends = this.sendFx;
    const buf = ch.buf;
    const bufR = ch.bufR;
    buf.fill(0, 0, len);
    if (ch.stereo) bufR.fill(0, 0, len);
    for (const device of Object.values(ch.devices)) {
      if (device.stereo) {
        device.render(ch.mix, ch.mixR, len);
        for (let i = 0; i < len; i++) { buf[i] += ch.mix[i]; bufR[i] += ch.mixR[i]; }
      } else {
        device.render(ch.mix, len);
        for (let i = 0; i < len; i++) buf[i] += ch.mix[i];
        if (ch.stereo) for (let i = 0; i < len; i++) bufR[i] += ch.mix[i];
      }
    }
    const vol = this.muted[t] ? 0 : (ch.volume / MAX_VOLUME) * track.volume * this.master;
    const pan = ch.pan === null ? track.pan : ch.pan;
    const angle = ((pan + 1) * Math.PI) / 4;
    // Mono sources pan with equal power; stereo ones balance, at unity
    // in the centre.
    const k = ch.stereo ? Math.SQRT2 : 1;
    const toL = vol * Math.cos(angle) * k;
    const toR = vol * Math.sin(angle) * k;
    // Ramp the gains across the chunk so volume changes do not click.
    const dL = (toL - ch.gainL) / len;
    const dR = (toR - ch.gainR) / len;
    let gL = ch.gainL;
    let gR = ch.gainR;
    const scope = this.channels[t].scope;
    const src = ch.stereo ? bufR : buf;
    let pos = this.scopePos;
    for (let i = 0; i < len; i++) {
      gL += dL;
      gR += dR;
      const l = buf[i] * gL;
      const r = src[i] * gR;
      buf[i] = l;
      bufR[i] = r;
      left[off + i] += l;
      right[off + i] += r;
      if (addScope) scope[pos] += l + r;
      else scope[pos] = l + r;
      pos = (pos + 1) & (SCOPE_SIZE - 1);
    }
    ch.gainL = toL;
    ch.gainR = toR;
    // Post-fader sends.
    const amounts = track.sends;
    if (amounts) {
      for (let b = 0; b < sends.length; b++) {
        const a = amounts[b];
        const fx = sends[b];
        if (!a || !fx) continue;
        for (let i = 0; i < len; i++) { fx.l[i] += buf[i] * a; fx.r[i] += bufR[i] * a; }
      }
    }
  }

  // Adds n stereo samples into left/right (which the caller clears).
  render(left, right, n) {
    const tracks = this.song ? this.song.tracks : [];
    let off = 0;
    while (off < n) {
      if (this.countdown <= 0) {
        this.clockTick();
        this.countdown += this.tickSamples;
      }
      const len = Math.min(n - off, Math.ceil(this.countdown), CHUNK);
      const sends = this.sendFx;
      for (const fx of sends) if (fx) { fx.l.fill(0, 0, len); fx.r.fill(0, 0, len); }
      for (let t = 0; t < this.channels.length; t++) {
        this.mixChannel(this.channels[t], t, left, right, off, len, false);
      }
      for (const j of this.jam) {
        if (j.track < tracks.length) this.mixChannel(j.ch, j.track, left, right, off, len, true);
      }
      for (const fx of sends) {
        if (!fx) continue;
        fx.instance.process(fx.l, fx.r, len);
        const ret = fx.slot.volume === undefined ? 1 : fx.slot.volume;
        for (let i = 0; i < len; i++) { left[off + i] += fx.l[i] * ret; right[off + i] += fx.r[i] * ret; }
      }
      for (const fx of this.masterFx) {
        if (fx && !fx.slot.bypass) fx.instance.process(left.subarray(off, off + len), right.subarray(off, off + len), len);
      }
      this.scopePos = (this.scopePos + len) & (SCOPE_SIZE - 1);
      this.countdown -= len;
      off += len;
    }
  }
}
