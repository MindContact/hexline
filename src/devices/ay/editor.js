// AY/YM instrument editor: chip clock, per-tick table, envelope ("buzzer").

const CLOCK_OPTIONS = [['zx', 'ZX Spectrum 1.77 MHz'], ['msx', 'MSX 1.79 MHz'], ['cpc', 'Amstrad CPC 1 MHz'], ['st', 'Atari ST YM 2 MHz']];
const SHAPES = [[8, '8 ╲╲╲ saw down'], [12, 'C ╱╱╱ saw up'], [10, 'A ╲╱╲ triangle'], [14, 'E ╱╲╱ triangle'],
  [0, '0 ╲__ decay'], [4, '4 ╱__ attack'], [11, 'B ╲▔▔ decay, hold high'], [13, 'D ╱▔▔ attack, hold']];

function build(kit, ins) {
  return [
    kit.section('Chip',
      kit.select('Clock', CLOCK_OPTIONS, (i) => i.clock, (i, v) => { i.clock = v; }),
      kit.range('Release', 0, 15, 1, (i) => i.releaseRate, (i, v) => { i.releaseRate = v; }, (v) => `${v}/tick`)),
    tableSection(kit, ins),
    kit.section('Envelope (buzzer)',
      kit.check('Enabled', (i) => i.env, (i, v) => { i.env = v; }),
      kit.select('Shape', SHAPES, (i) => i.envShape, (i, v) => { i.envShape = v; }),
      kit.range('Ratio', 1, 64, 1, (i) => i.envRatio, (i, v) => { i.envRatio = v; }, (v) => `${v}/16`)),
  ];
}

// One line per tick: T(one), N(oise), volume, note offset, abs, noise period.
function tableSection(kit, ins) {
  const num = (k, field, min, max, title, width = '3.4em') => {
    const input = kit.el('input', { type: 'number', min, max, value: ins.table[k][field], title });
    input.style.width = width;
    input.addEventListener('input', () => kit.edit(input, (i) => {
      const v = parseInt(input.value, 10);
      i.table[k][field] = Number.isNaN(v) ? 0 : Math.max(min, Math.min(max, v));
    }));
    return input;
  };
  const toggle = (k, field, label) => {
    const b = kit.el('button', { type: 'button', textContent: label, className: ins.table[k][field] ? 'on' : '' });
    b.addEventListener('click', () => {
      kit.edit(b, (i) => { i.table[k][field] = i.table[k][field] ? 0 : 1; });
      b.classList.toggle('on', !!ins.table[k][field]);
    });
    return b;
  };
  const rows = ins.table.map((line, k) => {
    const abs = kit.el('input', { type: 'checkbox', checked: !!line[4], title: 'Absolute note' });
    abs.addEventListener('change', () => kit.edit(abs, (i) => { i.table[k][4] = abs.checked; }));
    const del = kit.el('button', { type: 'button', textContent: '×', title: 'Remove line', disabled: ins.table.length < 2 });
    del.addEventListener('click', () => {
      kit.edit(del, (i) => { i.table.splice(k, 1); if (i.loop >= i.table.length) i.loop = -1; });
      kit.rebuild();
    });
    return kit.el('div', { className: 'wave-row' },
      kit.el('span', { className: 'idx', textContent: k.toString(16).toUpperCase().padStart(2, '0') }),
      toggle(k, 0, 'T'), toggle(k, 1, 'N'),
      num(k, 2, 0, 15, 'Volume 0-15', '3em'),
      num(k, 3, -96, 127, 'Semitones, or MIDI note if absolute'),
      kit.el('label', { className: 'abs' }, abs, 'abs'),
      num(k, 5, 0, 31, 'Noise period 0-31', '3em'),
      del);
  });
  const add = kit.el('button', { type: 'button', textContent: '+ line' });
  add.addEventListener('click', () => {
    kit.edit(add, (i) => { i.table.push([...i.table[i.table.length - 1]]); });
    kit.rebuild();
  });
  const loop = kit.el('input', { type: 'number', min: -1, max: 255, value: ins.loop, title: '-1 holds the last line' });
  loop.addEventListener('input', () => kit.edit(loop, (i) => {
    const v = parseInt(loop.value, 10);
    i.loop = Number.isNaN(v) || v >= i.table.length ? -1 : v;
  }));
  return kit.section('Table (one line per tick: tone, noise, vol, note, abs, noise period)',
    ...rows, kit.el('div', { className: 'wave-tools' }, add, kit.row('Loop to', loop)));
}

export default { id: 'ay', build };
