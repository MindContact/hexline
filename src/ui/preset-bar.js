// The preset bar of an instrument or an effect slot: pick a factory or user
// preset, save the current sound as a preset, delete a user preset, export
// it to a .hxp file or import one (see presets.js).
//
// opts: { device, name: current name, data: () => preset data,
//         apply: (preset) => void, status: (text) => void }

import { el } from './controls.js';
import * as presets from '../presets.js';

export function presetBar(opts) {
  const select = el('select', { title: 'Presets' });
  const save = el('button', { type: 'button', textContent: 'Save', title: 'Save as a preset in this browser' });
  const del = el('button', { type: 'button', textContent: 'Del', title: 'Delete the selected user preset', disabled: true });
  const exp = el('button', { type: 'button', textContent: 'Export', title: 'Save the current sound to a .hxp file' });
  const imp = el('button', { type: 'button', textContent: 'Import', title: 'Load a .hxp preset file' });
  const nameInput = el('input', { type: 'text', placeholder: 'Preset name', value: opts.name || '' });
  const ok = el('button', { type: 'button', textContent: 'OK' });
  const naming = el('div', { className: 'preset-name', hidden: true }, nameInput, ok);
  let list = [];

  const fill = async () => {
    const factory = presets.factoryPresets(opts.device);
    let user = [];
    try { user = await presets.userPresets(opts.device); } catch { /* no IndexedDB */ }
    list = [...factory, ...user];
    const group = (label, items) => el('optgroup', { label }, ...items.map((p) => el('option', { value: p.id, textContent: p.name })));
    select.replaceChildren(
      el('option', { value: '', textContent: '— preset —' }),
      ...(factory.length ? [group('Factory', factory)] : []),
      ...(user.length ? [group('Mine', user)] : []),
    );
    del.disabled = true;
  };

  select.addEventListener('change', () => {
    const p = list.find((x) => x.id === select.value);
    del.disabled = !p || p.factory;
    del.textContent = 'Del';
    delete del.dataset.armed;
    if (p) opts.apply(p);
    select.blur();
  });

  save.addEventListener('click', () => {
    naming.hidden = !naming.hidden;
    if (!naming.hidden) nameInput.focus();
  });
  const doSave = async () => {
    const name = nameInput.value.trim();
    if (!name) return;
    await presets.saveUserPreset(opts.device, name, opts.data());
    naming.hidden = true;
    opts.status(`preset "${name}" saved`);
    await fill();
  };
  ok.addEventListener('click', doSave);
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSave(); });

  // Two clicks to delete: the first arms the button.
  del.addEventListener('click', async () => {
    const p = list.find((x) => x.id === select.value);
    if (!p || p.factory) return;
    if (!del.dataset.armed) {
      del.dataset.armed = '1';
      del.textContent = 'Sure?';
      return;
    }
    await presets.deleteUserPreset(p.id);
    opts.status(`preset "${p.name}" deleted`);
    await fill();
  });

  exp.addEventListener('click', async () => {
    exp.blur();
    try {
      await presets.exportPreset(opts.device, opts.name || 'preset', opts.data());
    } catch (e) {
      opts.status(`export failed: ${e.message}`);
    }
  });

  imp.addEventListener('click', async () => {
    imp.blur();
    const file = await presets.pickPresetFile();
    if (!file) return;
    try {
      const p = await presets.readPresetFile(file);
      // Imported presets are kept with the user's own.
      await presets.saveUserPreset(p.device, p.name, p.data);
      opts.apply(p);
      opts.status(`imported "${p.name}"`);
    } catch (e) {
      opts.status(`import failed: ${e.message}`);
    }
  });

  fill();
  return el('div', { className: 'preset-bar' }, el('div', { className: 'preset-row' }, select, save, del, exp, imp), naming);
}
