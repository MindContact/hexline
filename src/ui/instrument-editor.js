// The instrument panel: name, then the editor of the instrument's device
// (src/devices/<id>/editor.js), built with the kit described in
// docs/devices.md. Edits change the instrument in place; the first change
// to each control records an undo step.

import { hex } from '../engine/song.js';
import { getDevice } from '../devices/index.js';
import { EDITORS } from '../devices/editors.js';
import { markMappable } from './controls.js';
import { presetBar } from './preset-bar.js';
import { instrumentFromPreset, presetData } from '../presets.js';

// The path a kit setter writes, found by running it on a recording proxy:
// set(i, v) doing i.filter.cutoff = v gives ['filter', 'cutoff']. Lets MIDI
// learn bind any device editor's control without the device declaring it.
// Returns null when the setter does not write exactly one place.
function recordPath(set) {
  const paths = [];
  const make = (path) => new Proxy({}, {
    get: (_, key) => (typeof key === 'symbol' ? () => 0 : make([...path, /^\d+$/.test(key) ? Number(key) : key])),
    set: (_, key, value) => { paths.push([...path, /^\d+$/.test(key) ? Number(key) : key]); return true; },
  });
  try {
    set(make([]), 0);
  } catch {
    return null;
  }
  return paths.length === 1 ? paths[0] : null;
}

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

export class InstrumentEditor {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.ins = null;
    this.lastTarget = null;
    this.refreshers = [];
    this.kit = this.makeKit();
    root.addEventListener('focusout', () => { this.lastTarget = null; });
  }

  update() {
    const ins = this.app.song && this.app.song.instruments[this.app.inst - 1];
    if (ins !== this.ins) this.build(ins);
    else for (const fn of this.refreshers) fn();
  }

  // Wraps an edit: one undo step per control, then the usual change pass.
  edit(target, fn) {
    if (target !== this.lastTarget) {
      this.app.record('song');
      this.lastTarget = target;
    }
    fn(this.ins);
    this.app.changed();
  }

  rebuild() {
    this.build(this.ins);
  }

  build(ins) {
    this.ins = ins;
    this.refreshers = [];
    if (!ins) {
      this.root.replaceChildren(el('p', { className: 'hint', textContent: 'No instrument. Add one above.' }));
      return;
    }
    const device = getDevice(ins.device);
    const editor = EDITORS[device.id];
    const title = el('h3', { textContent: `Instrument ${hex(this.app.inst, 2)} · ${device.name}` });
    const name = this.kit.text('Name', (i) => i.name, (i, v) => { i.name = v; });
    const index = this.app.inst - 1;
    const bar = presetBar({
      device: device.id,
      name: ins.name,
      data: () => presetData(device.id, this.ins),
      // A preset may come from another device (import): the instrument
      // becomes that device's.
      apply: (preset) => this.app.editSong((song) => { song.instruments[index] = instrumentFromPreset(preset); }),
      status: (text) => this.app.setStatus(text),
    });
    let body;
    try {
      body = editor ? editor.build(this.kit, ins) : [el('p', { className: 'hint', textContent: `No editor for "${device.id}".` })];
    } catch (e) {
      // A broken device editor must not take the rest of the page down.
      console.error(e);
      body = [el('p', { className: 'hint', textContent: `Editor error: ${e.message}` })];
    }
    this.root.replaceChildren(title, bar, name, ...body);
  }

  mappable(input, set, range) {
    const path = recordPath(set);
    if (path) markMappable(input, { kind: 'value', path: ['instruments', this.app.inst - 1, ...path], ...range });
  }

  // The controls a device editor builds with (docs/devices.md).
  makeKit() {
    const kit = {
      el,
      instrument: () => this.ins,
      edit: (target, fn) => this.edit(target, fn),
      rebuild: () => this.rebuild(),
      onRefresh: (fn) => this.refreshers.push(fn),
      status: (text) => this.app.setStatus(text),

      section: (title, ...children) => el('fieldset', {}, el('legend', { textContent: title }), ...children),

      row: (label, ...controls) => el('label', { className: 'row' }, el('span', { textContent: label }), ...controls),

      text: (label, get, set) => {
        const input = el('input', { type: 'text', value: get(this.ins) });
        input.addEventListener('input', () => this.edit(input, (i) => set(i, input.value)));
        kit.onRefresh(() => { if (document.activeElement !== input) input.value = get(this.ins); });
        return kit.row(label, input);
      },

      range: (label, min, max, step, get, set, show = (v) => String(v)) => {
        const input = el('input', { type: 'range', min, max, step, value: get(this.ins) });
        this.mappable(input, set, { min, max, step });
        const out = el('output', { textContent: show(get(this.ins)) });
        input.addEventListener('input', () => {
          this.edit(input, (i) => set(i, parseFloat(input.value)));
          out.textContent = show(get(this.ins));
        });
        kit.onRefresh(() => {
          input.value = get(this.ins);
          out.textContent = show(get(this.ins));
        });
        return kit.row(label, input, out);
      },

      check: (label, get, set) => {
        const input = el('input', { type: 'checkbox', checked: get(this.ins) });
        input.addEventListener('change', () => this.edit(input, (i) => set(i, input.checked)));
        this.mappable(input, set, { options: [false, true] });
        kit.onRefresh(() => { input.checked = get(this.ins); });
        return kit.row(label, input);
      },

      // options: [[value, text], ...]; numbers stay numbers.
      select: (label, options, get, set) => {
        const input = el('select', {}, ...options.map(([v, text]) => el('option', { value: v, textContent: text })));
        input.value = get(this.ins);
        this.mappable(input, set, { options: options.map(([v]) => v) });
        input.addEventListener('change', () => this.edit(input, (i) => {
          const match = options.find(([v]) => String(v) === input.value);
          set(i, match ? match[0] : input.value);
        }));
        kit.onRefresh(() => { input.value = get(this.ins); });
        return kit.row(label, input);
      },
    };
    return kit;
  }
}
