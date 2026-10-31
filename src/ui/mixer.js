// The mixer drawer: send buses (effect, return level, parameters) and the
// master chain (effects in series, add/remove/bypass). Opens with the
// Mixer button; the per-track send amounts are in the track panel.

import { EFFECTS, createEffect, getEffect } from '../devices/index.js';
import { el, pathRange, effectControls } from './controls.js';
import { presetBar } from './preset-bar.js';
import { paramsFromPreset } from '../presets.js';

export class Mixer {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    this.refreshers = [];
    this.shape = '';
  }

  toggle() {
    if (this.root.open) this.root.close();
    else {
      this.root.show();
      this.update(true);
    }
  }

  // Rebuilds when the slots change, else only refreshes the values.
  update(force) {
    if (!this.root.open || !this.app.song) return;
    const song = this.app.song;
    const shape = JSON.stringify([song.sends.map((s) => s.device), song.master.map((s) => [s.device, !!s.bypass])]);
    if (force || shape !== this.shape) this.build();
    else for (const fn of this.refreshers) fn();
    this.shape = shape;
  }

  effectSelect(value, onChange, withNone) {
    const options = Object.values(EFFECTS).map((fx) => [fx.id, fx.name]);
    if (withNone) options.unshift(['', withNone]);
    const select = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t })));
    select.value = value;
    select.addEventListener('change', () => { onChange(select.value); select.blur(); });
    return select;
  }

  // Preset bar for the effect slot at song[list][index].
  slotPresets(list, index) {
    const app = this.app;
    const slot = app.song[list][index];
    return presetBar({
      device: slot.device,
      name: getEffect(slot.device).name,
      data: () => ({ ...app.song[list][index].params }),
      apply: (preset) => app.editSong((s) => {
        s[list][index] = { ...s[list][index], device: preset.device, params: paramsFromPreset(preset) };
      }),
      status: (text) => app.setStatus(text),
    });
  }

  build() {
    const app = this.app;
    const song = app.song;
    this.refreshers = [];
    const add = (c) => { this.refreshers.push(c.refresh); return c.row; };

    const sends = song.sends.map((slot, b) => {
      const def = getEffect(slot.device);
      const type = this.effectSelect(slot.device, (id) => app.editSong((s) => { s.sends[b] = { ...createEffect(id), volume: slot.volume }; }));
      return el('fieldset', { className: 'fx-slot' },
        el('legend', { textContent: `Send ${b + 1}` }),
        el('label', { className: 'row' }, el('span', { textContent: 'Effect' }), type),
        this.slotPresets('sends', b),
        add(pathRange(app, 'Return', ['sends', b, 'volume'], { min: 0, max: 1.5, step: 0.01, show: (v) => Number(v).toFixed(2) })),
        ...effectControls(app, def, ['sends', b]).map(add));
    });

    const master = song.master.map((slot, k) => {
      const def = getEffect(slot.device);
      const bypass = el('input', { type: 'checkbox', checked: !!slot.bypass, title: 'Bypass' });
      bypass.addEventListener('change', () => app.editSong((s) => { s.master[k].bypass = bypass.checked; }));
      const remove = el('button', { type: 'button', textContent: '×', title: 'Remove' });
      remove.addEventListener('click', () => app.editSong((s) => { s.master.splice(k, 1); }));
      const up = el('button', { type: 'button', textContent: '↑', title: 'Earlier in the chain', disabled: k === 0 });
      up.addEventListener('click', () => app.editSong((s) => { s.master.splice(k - 1, 0, ...s.master.splice(k, 1)); }));
      return el('fieldset', { className: 'fx-slot' + (slot.bypass ? ' bypassed' : '') },
        el('legend', {}, `${k + 1}. ${def.name} `, el('label', {}, bypass, ' off'), up, remove),
        this.slotPresets('master', k),
        ...effectControls(app, def, ['master', k]).map(add));
    });
    const addMaster = this.effectSelect('', (id) => {
      if (id) app.editSong((s) => { s.master.push(createEffect(id)); });
    }, '+ add effect…');

    const close = el('button', { type: 'button', textContent: 'Close' });
    close.addEventListener('click', () => this.root.close());
    this.root.replaceChildren(
      el('header', {}, el('h2', { textContent: 'Mixer' }), close),
      el('div', { className: 'mixer-body' },
        el('section', {}, el('h2', { textContent: 'Send buses' }), el('p', { className: 'hint', textContent: 'Each track sets how much it sends in the Track panel.' }), ...sends),
        el('section', {}, el('h2', { textContent: 'Master chain' }), ...master, addMaster)),
    );
  }
}
