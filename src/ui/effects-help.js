// One-line description of a cell's effect, shown under the cursor so the
// effect table does not have to be learnt by heart (see docs/design.md).
// Device commands are described by the device of the cell's instrument, or
// of the current instrument when the cell names none.

import { FX, PARAM, EMPTY, fxChar, hex } from '../engine/song.js';
import { getDevice, HOST_COMMANDS } from '../devices/index.js';

const EXTENDED = {
  0x1: (x) => `fine slide up ${x}/16 semitone`,
  0x2: (x) => `fine slide down ${x}/16 semitone`,
  0x9: (x) => `re-strike every ${x} ticks`,
  0xa: (x) => `fine volume up ${x}`,
  0xb: (x) => `fine volume down ${x}`,
  0xc: (x) => `note off at tick ${x}`,
  0xd: (x) => `delay note ${x} ticks`,
};

const EFFECTS = {
  0x0: (p) => `arpeggio +${p >> 4} +${p & 15} semitones`,
  0x1: (p) => (p ? `slide up ${p}/16 semitone per tick` : 'slide up, last speed'),
  0x2: (p) => (p ? `slide down ${p}/16 semitone per tick` : 'slide down, last speed'),
  0x3: (p) => (p ? `glide to note, ${p}/16 semitone per tick` : 'glide to note, last speed'),
  0x4: (p) => `vibrato speed ${p >> 4}, depth ${p & 15}/8 semitone`,
  0x8: (p) => `pan ${p < 0x80 ? 'left' : p > 0x80 ? 'right' : 'centre'} (${hex(p, 2)})`,
  0xa: (p) => (p >> 4 ? `volume up ${p >> 4} per tick` : `volume down ${p & 15} per tick`),
  0xb: (p) => `jump to order ${hex(p, 2)}`,
  0xc: (p) => `volume ${hex(Math.min(p, 0x40), 2)}`,
  0xd: (p) => `next pattern, from row ${hex(p, 2)}`,
  0xe: (p) => (EXTENDED[p >> 4] || (() => 'unknown E command'))(p & 15),
  0xf: (p) => (p < 0x20 ? `speed ${p || 1} ticks per row` : `${p} BPM`),
  20: (p) => `note off at tick ${p}`,
};

const COLUMN_HINTS = [
  'note: Z–M / Q–P piano keys, 1 = note off',
  'instrument 01–FF',
  'instrument 01–FF',
  'volume 00–40',
  'volume 00–40',
  null,
  'effect parameter',
  'effect parameter',
];

// instrument: the cell's instrument, or the current one (may be undefined).
export function describeCell(cell, col, instrument) {
  const device = getDevice(instrument && instrument.device);
  const fx = cell[FX];
  if (fx === EMPTY) {
    if (COLUMN_HINTS[col]) return COLUMN_HINTS[col];
    const own = Object.keys(device.commands || {}).sort().join(' ');
    return `effect: 0–F, K as FT2${own ? ` · ${device.name}: ${own}` : ''}`;
  }
  const letter = fxChar(fx);
  const param = cell[PARAM] === EMPTY ? 0 : cell[PARAM];
  let text;
  if (HOST_COMMANDS.includes(letter)) {
    text = EFFECTS[fx] ? EFFECTS[fx](param) : 'not used';
  } else {
    const cmd = device.commands && device.commands[letter];
    text = cmd ? `${device.name} ${cmd.describe(param)}` : `not a ${device.name} command`;
  }
  return `${letter}${hex(param, 2)}: ${text}`;
}
