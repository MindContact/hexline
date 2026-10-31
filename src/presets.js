// Presets for every device, synth or effect: the device's factory presets
// (presets() in its descriptor), the user's own (IndexedDB store
// 'presets'), and .hxp files to exchange them:
//   { format: 'hexline-preset', version: 1, device, name, data }
// For a synth `data` is the instrument without name and device; for an
// effect it is the parameter values.

import { DEVICES, EFFECTS, createInstrument, createEffect } from './devices/index.js';
import { run, download, saveFile } from './storage.js';

const FORMAT = 'hexline-preset';
const VERSION = 1;

export function isEffect(device) {
  return !!EFFECTS[device];
}

function strip(obj) {
  const { name, device, ...data } = obj;
  return data;
}

export function factoryPresets(device) {
  const def = DEVICES[device] || EFFECTS[device];
  if (!def || !def.presets) return [];
  return def.presets().map((p) => ({ id: `factory:${device}:${p.name}`, device, name: p.name, data: strip(p), factory: true }));
}

export async function userPresets(device) {
  const all = await run('readonly', (s) => s.getAll(), 'presets');
  return all.filter((p) => p.device === device).sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveUserPreset(device, name, data) {
  const preset = { id: crypto.randomUUID(), device, name, data: structuredClone(data), modified: Date.now() };
  // Same name for the same device: replace it.
  const existing = (await userPresets(device)).find((p) => p.name === name);
  if (existing) preset.id = existing.id;
  await run('readwrite', (s) => s.put(preset), 'presets');
  return preset;
}

export async function deleteUserPreset(id) {
  await run('readwrite', (s) => s.delete(id), 'presets');
}

// What a preset becomes: a full instrument, or a full parameter set.
export function instrumentFromPreset(preset) {
  return { ...createInstrument(preset.device, preset.name), ...structuredClone(preset.data), name: preset.name, device: preset.device };
}

export function paramsFromPreset(preset) {
  return { ...createEffect(preset.device).params, ...preset.data };
}

// The preset data of an instrument or of an effect slot's params.
export function presetData(device, source) {
  return isEffect(device) ? { ...source } : strip(source);
}

export async function exportPreset(device, name, data) {
  const json = JSON.stringify({ format: FORMAT, version: VERSION, device, name, data }, null, 1);
  const blob = new Blob([json], { type: 'application/json' });
  const file = `${name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'preset'}.hxp`;
  if (window.showSaveFilePicker) await saveFile(blob, file, null, [{ description: 'Hexline preset', accept: { 'application/json': ['.hxp'] } }]);
  else download(blob, file);
}

// Reads a .hxp file; throws if it is not a preset for a known device.
export async function readPresetFile(file) {
  const p = JSON.parse(await file.text());
  if (!p || p.format !== FORMAT) throw new Error('not a Hexline preset');
  if (p.version > VERSION) throw new Error('preset from a newer Hexline');
  if (!DEVICES[p.device] && !EFFECTS[p.device]) throw new Error(`unknown device "${p.device}"`);
  return { device: p.device, name: String(p.name || 'Imported'), data: p.data || {} };
}

export function pickPresetFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.hxp,application/json';
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}
