// Drum kit editor: character of the kit, then tune/decay/level per piece.

import { PIECES } from '../../../lib/tamburo/src/device.js';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const two = (v) => Number(v).toFixed(2);

function build(kit) {
  return [
    kit.section('Kit',
      kit.range('Drive', 1, 6, 0.05, (i) => i.drive, (i, v) => { i.drive = v; }, two),
      kit.range('Tone', 0, 1, 0.01, (i) => i.tone, (i, v) => { i.tone = v; }, two),
      kit.range('Grit', 0, 1, 0.01, (i) => i.grit, (i, v) => { i.grit = v; }, two),
      kit.range('Kick sweep', 0, 8, 0.1, (i) => i.kickSweep, (i, v) => { i.kickSweep = v; }, two),
      kit.range('Kick click', 0, 1, 0.01, (i) => i.kickClick, (i, v) => { i.kickClick = v; }, two),
      kit.range('Snare snap', 0, 1.5, 0.01, (i) => i.snap, (i, v) => { i.snap = v; }, two),
      kit.range('Volume', 0, 1.5, 0.01, (i) => i.volume, (i, v) => { i.volume = v; }, two)),
    ...PIECES.map((name, k) => kit.section(`${NOTES[k]} · ${name}`,
      kit.range('Tune', -24, 24, 0.5, (i) => i.pieces[k].tune, (i, v) => { i.pieces[k].tune = v; }, (v) => `${v > 0 ? '+' : ''}${v} st`),
      kit.range('Decay', 0.1, 4, 0.01, (i) => i.pieces[k].decay, (i, v) => { i.pieces[k].decay = v; }, (v) => `×${two(v)}`),
      kit.range('Level', 0, 1.5, 0.01, (i) => i.pieces[k].level, (i, v) => { i.pieces[k].level = v; }, two))),
  ];
}

export default { id: 'drums', build };
