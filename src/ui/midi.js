// Web MIDI: notes from a keyboard (played, or written in edit mode with the
// velocity in the volume column) and controller mapping in the Renoise way:
// turn on Map, click any control with a dashed outline, move a knob or press
// a key/pad on the controller. Mappings are global (this browser), not part
// of the song.
//
// A mapping is { src: { type: 'cc' | 'note', ch, num }, target } where the
// target comes from the control's data-map (see ui/controls.js):
//   { kind: 'value', path, min, max, step }   a song value
//   { kind: 'value', path, options }          a choice among values
//   { kind: 'master' }                        the master volume slider
//   { kind: 'action', name }                  play, playPattern, stop, panic, edit, follow

const STORE_KEY = 'hexline.midi';
const DEFAULTS = { enabled: false, input: 'all', channel: 0, velocity: true, mappings: [] };

export class Midi {
  constructor(app) {
    this.app = app;
    this.access = null;
    this.learning = false;
    this.pending = null;
    this.lastValue = new Map();
    this.onChange = null;
    try {
      this.settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
    } catch {
      this.settings = { ...DEFAULTS };
    }
    document.addEventListener('mousedown', (e) => this.pickTarget(e), true);
    if (this.settings.enabled) this.enable();
  }

  get supported() {
    return typeof navigator.requestMIDIAccess === 'function';
  }

  save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.settings));
    if (this.onChange) this.onChange();
  }

  async enable() {
    if (!this.supported) throw new Error('this browser has no Web MIDI');
    this.access = await navigator.requestMIDIAccess({ sysex: false });
    this.access.onstatechange = () => { this.listen(); if (this.onChange) this.onChange(); };
    this.settings.enabled = true;
    this.listen();
    this.save();
  }

  disable() {
    this.settings.enabled = false;
    if (this.access) for (const input of this.access.inputs.values()) input.onmidimessage = null;
    this.save();
  }

  inputs() {
    return this.access ? [...this.access.inputs.values()] : [];
  }

  listen() {
    for (const input of this.inputs()) {
      const wanted = this.settings.enabled && (this.settings.input === 'all' || this.settings.input === input.id);
      input.onmidimessage = wanted ? (e) => this.handle(e.data) : null;
    }
  }

  // --- learn ---

  setLearning(on) {
    this.learning = on;
    this.setPending(null);
    document.body.classList.toggle('midi-learn', on);
    if (this.onChange) this.onChange();
  }

  setPending(element) {
    if (this.pending) this.pending.classList.remove('midi-pending');
    this.pending = element;
    if (element) element.classList.add('midi-pending');
  }

  // In learn mode a click on a mappable control picks it instead of using it.
  pickTarget(e) {
    if (!this.learning) return;
    const element = e.target.closest('[data-map]');
    if (!element) return;
    e.preventDefault();
    e.stopPropagation();
    this.setPending(element);
    this.app.setStatus(`MIDI map: move a controller for "${describeTarget(JSON.parse(element.dataset.map))}"`);
  }

  learn(src) {
    const target = JSON.parse(this.pending.dataset.map);
    const same = (m) => m.src.type === src.type && m.src.ch === src.ch && m.src.num === src.num;
    this.settings.mappings = this.settings.mappings.filter((m) => !same(m));
    this.settings.mappings.push({ src, target });
    this.save();
    this.app.setStatus(`mapped ${describeSource(src)} → ${describeTarget(target)}`);
    this.setPending(null);
  }

  removeMapping(index) {
    this.settings.mappings.splice(index, 1);
    this.save();
  }

  // --- messages ---

  // data: Uint8Array of one MIDI message. Public so it can be fed by hand.
  handle(data) {
    const status = data[0] & 0xf0;
    const ch = (data[0] & 0x0f) + 1;
    if (this.settings.channel && ch !== this.settings.channel) return;
    const num = data[1];
    const value = data[2];
    if (status === 0xb0) {
      // All Sound Off / All Notes Off from the controller: panic.
      if (num === 120 || num === 123) {
        this.app.panic();
        return;
      }
      this.source({ type: 'cc', ch, num }, value, false);
    } else if (status === 0x90 && value > 0) {
      if (this.source({ type: 'note', ch, num }, value, true)) return;
      this.noteOn(num, value);
    } else if (status === 0x80 || (status === 0x90 && value === 0)) {
      if (this.mappingFor({ type: 'note', ch, num })) return;
      this.noteOff(num);
    }
  }

  mappingFor(src) {
    return this.settings.mappings.find((m) => m.src.type === src.type && m.src.ch === src.ch && m.src.num === src.num);
  }

  // A controller or a mapped note. Returns true when it was used.
  source(src, value, isNote) {
    if (this.learning && this.pending) {
      this.learn(src);
      return true;
    }
    const mapping = this.mappingFor(src);
    if (!mapping) return false;
    this.apply(mapping.target, value, isNote, describeSource(src));
    return true;
  }

  apply(target, value, isNote, key) {
    const app = this.app;
    const t = value / 127;
    switch (target.kind) {
      case 'value': {
        let v;
        if (target.options) v = target.options[Math.round(t * (target.options.length - 1))];
        else {
          v = target.min + t * (target.max - target.min);
          if (target.step) v = Math.round(v / target.step) * target.step;
          v = Math.max(target.min, Math.min(target.max, +v.toFixed(6)));
        }
        if (isPathValid(app.song, target.path)) app.setValue(target.path, v, `midi:${key}`);
        break;
      }
      case 'master':
        app.setMaster(t);
        break;
      case 'action': {
        // Buttons fire on a note, or on a controller crossing the middle.
        const last = this.lastValue.get(key) || 0;
        this.lastValue.set(key, value);
        if (isNote || (value >= 64 && last < 64)) app.action(target.name);
        break;
      }
      default: break;
    }
  }

  // Every key has its own voice (polyphonic jam, see Engine.preview).
  noteOn(midi, velocity) {
    const volume = this.settings.velocity ? Math.round((velocity / 127) * 0x40) : undefined;
    this.app.midiNote(midi, volume);
  }

  noteOff(midi) {
    this.app.midiNoteOff(midi);
  }
}

function isPathValid(song, path) {
  let obj = song;
  for (let i = 0; i < path.length - 1; i++) {
    obj = obj && obj[path[i]];
  }
  return obj !== undefined && obj !== null && path[path.length - 1] in obj;
}

export function describeSource(src) {
  return src.type === 'cc' ? `CC${src.num} ch${src.ch}` : `note ${src.num} ch${src.ch}`;
}

export function describeTarget(target) {
  if (target.kind === 'master') return 'master volume';
  if (target.kind === 'action') return target.name;
  return target.path.map((p) => (typeof p === 'number' ? p + 1 : p)).join(' › ');
}
