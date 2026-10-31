// SID instrument editor: envelope, wave table, pulse and filter sweeps,
// ring/sync modulator, vibrato. See docs/devices.md for the kit.

import { TRI, SAW, PULSE, NOISE } from './device.js';

const WAVES = [[TRI, 'T'], [SAW, 'S'], [PULSE, 'P'], [NOISE, 'N']];
const FILTER_MODES = [[1, 'Low-pass'], [2, 'Band-pass'], [4, 'High-pass'], [5, 'Notch (LP+HP)'], [3, 'LP+BP']];
const DEFAULT_FILTER = { cutoff: 600, resonance: 8, mode: 1, speed: 0, min: 100, max: 1800 };

function hex(value, digits) {
  return value.toString(16).toUpperCase().padStart(digits, '0');
}

function build(kit, ins) {
  return [
    kit.section('Envelope',
      ...['Attack', 'Decay', 'Sustain', 'Release'].map((label, k) =>
        kit.range(label, 0, 15, 1, (i) => i.adsr[k], (i, v) => { i.adsr[k] = v; }))),
    waveSection(kit, ins),
    kit.section('Pulse',
      kit.range('Width', 0, 4095, 1, (i) => i.pw, (i, v) => { i.pw = v; }, (v) => hex(v, 3)),
      kit.range('Sweep', 0, 128, 1, (i) => i.pwSpeed, (i, v) => { i.pwSpeed = v; }),
      kit.range('Min', 0, 4095, 1, (i) => i.pwMin, (i, v) => { i.pwMin = v; }, (v) => hex(v, 3)),
      kit.range('Max', 0, 4095, 1, (i) => i.pwMax, (i, v) => { i.pwMax = v; }, (v) => hex(v, 3))),
    filterSection(kit, ins),
    kit.section('Modulator (voice 3)',
      kit.check('Ring mod', (i) => !!i.ring, (i, v) => { i.ring = v; }),
      kit.check('Hard sync', (i) => !!i.sync, (i, v) => { i.sync = v; }),
      kit.range('Pitch', -24, 24, 0.05, (i) => i.modPitch || 0, (i, v) => { i.modPitch = v; }, (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}`)),
    kit.section('Vibrato',
      kit.range('Delay', 0, 100, 1, (i) => i.vib[0], (i, v) => { i.vib[0] = v; }),
      kit.range('Depth', 0, 2, 0.05, (i) => i.vib[1], (i, v) => { i.vib[1] = v; }, (v) => v.toFixed(2)),
      kit.range('Speed', 0, 1.5, 0.05, (i) => i.vib[2], (i, v) => { i.vib[2] = v; }, (v) => v.toFixed(2))),
  ];
}

// One line per tick: waveform bits, note offset (or absolute MIDI note).
function waveSection(kit, ins) {
  const rows = ins.wave.map((entry, k) => {
    const line = kit.el('div', { className: 'wave-row' }, kit.el('span', { className: 'idx', textContent: hex(k, 2) }));
    for (const [bit, name] of WAVES) {
      const b = kit.el('button', { type: 'button', textContent: name, className: entry[0] & bit ? 'on' : '' });
      b.addEventListener('click', () => {
        kit.edit(b, (i) => { i.wave[k][0] ^= bit; });
        b.classList.toggle('on', (ins.wave[k][0] & bit) !== 0);
      });
      line.append(b);
    }
    const note = kit.el('input', { type: 'number', value: entry[1], min: -96, max: 127, title: 'Semitones, or MIDI note if absolute' });
    note.addEventListener('input', () => kit.edit(note, (i) => { i.wave[k][1] = parseInt(note.value, 10) || 0; }));
    const abs = kit.el('input', { type: 'checkbox', checked: !!entry[2], title: 'Absolute note' });
    abs.addEventListener('change', () => kit.edit(abs, (i) => { i.wave[k][2] = abs.checked; }));
    const del = kit.el('button', { type: 'button', textContent: '×', title: 'Remove step' });
    del.disabled = ins.wave.length < 2;
    del.addEventListener('click', () => {
      kit.edit(del, (i) => { i.wave.splice(k, 1); if (i.waveLoop >= i.wave.length) i.waveLoop = -1; });
      kit.rebuild();
    });
    line.append(note, kit.el('label', { className: 'abs' }, abs, 'abs'), del);
    return line;
  });
  const add = kit.el('button', { type: 'button', textContent: '+ step' });
  add.addEventListener('click', () => {
    kit.edit(add, (i) => { i.wave.push([...i.wave[i.wave.length - 1]]); });
    kit.rebuild();
  });
  const loop = kit.el('input', { type: 'number', min: -1, max: 255, value: ins.waveLoop, title: '-1 holds the last step' });
  loop.addEventListener('input', () => kit.edit(loop, (i) => {
    const v = parseInt(loop.value, 10);
    i.waveLoop = Number.isNaN(v) || v >= i.wave.length ? -1 : v;
  }));
  return kit.section('Wave table (one step per tick)', ...rows, kit.el('div', { className: 'wave-tools' }, add, kit.row('Loop to', loop)));
}

function filterSection(kit, ins) {
  const on = kit.el('input', { type: 'checkbox', checked: !!ins.filter });
  on.addEventListener('change', () => {
    kit.edit(on, (i) => { i.filter = on.checked ? { ...DEFAULT_FILTER } : null; });
    kit.rebuild();
  });
  const rows = [kit.row('Enabled', on)];
  if (ins.filter) {
    const mode = kit.el('select', {}, ...FILTER_MODES.map(([v, name]) => kit.el('option', { value: v, textContent: name })));
    mode.value = ins.filter.mode;
    mode.addEventListener('change', () => kit.edit(mode, (i) => { i.filter.mode = parseInt(mode.value, 10); }));
    const f = (i) => i.filter || DEFAULT_FILTER;
    rows.push(
      kit.row('Mode', mode),
      kit.range('Cutoff', 0, 2047, 1, (i) => f(i).cutoff, (i, v) => { i.filter.cutoff = v; }),
      kit.range('Resonance', 0, 15, 1, (i) => f(i).resonance, (i, v) => { i.filter.resonance = v; }),
      kit.range('Sweep', 0, 64, 1, (i) => f(i).speed, (i, v) => { i.filter.speed = v; }),
      kit.range('Min', 0, 2047, 1, (i) => f(i).min, (i, v) => { i.filter.min = v; }),
      kit.range('Max', 0, 2047, 1, (i) => f(i).max, (i, v) => { i.filter.max = v; }),
    );
  }
  return kit.section('Filter', ...rows);
}

export default { id: 'sid', build };
