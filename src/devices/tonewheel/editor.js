// Tonewheel editor: drawbars, percussion, click, scanner, drive, rotary.

import { FOOTAGES } from '../../../lib/ruotafonica/src/device.js';

const two = (v) => Number(v).toFixed(2);
const SCANNER = [['off', 'Off'], ['v1', 'V1'], ['v2', 'V2'], ['v3', 'V3'], ['c1', 'C1'], ['c2', 'C2'], ['c3', 'C3']];

function build(kit) {
  return [
    kit.section('Drawbars',
      ...FOOTAGES.map((label, k) => kit.range(label, 0, 8, 1, (i) => i.drawbars[k], (i, v) => { i.drawbars[k] = v; }))),
    kit.section('Percussion',
      kit.check('On', (i) => i.perc, (i, v) => { i.perc = v; }),
      kit.select('Harmonic', [[2, 'Second'], [3, 'Third']], (i) => i.percHarmonic, (i, v) => { i.percHarmonic = v; }),
      kit.check('Fast decay', (i) => i.percFast, (i, v) => { i.percFast = v; }),
      kit.check('Soft', (i) => i.percSoft, (i, v) => { i.percSoft = v; })),
    kit.section('Tone',
      kit.range('Key click', 0, 1, 0.01, (i) => i.click, (i, v) => { i.click = v; }, two),
      kit.select('Vibrato', SCANNER, (i) => i.vibrato, (i, v) => { i.vibrato = v; }),
      kit.range('Drive', 1, 10, 0.05, (i) => i.drive, (i, v) => { i.drive = v; }, two),
      kit.range('Volume', 0, 1.5, 0.01, (i) => i.volume, (i, v) => { i.volume = v; }, two)),
    kit.section('Rotary',
      kit.check('On', (i) => i.rotary, (i, v) => { i.rotary = v; }),
      kit.select('Speed', [[0, 'Slow'], [1, 'Fast'], [2, 'Brake']], (i) => i.rotarySpeed, (i, v) => { i.rotarySpeed = v; })),
    kit.el('p', { className: 'hint', textContent: 'Pattern: Hxy chord on the note row, S00 slow / S01 fast / S02 brake. Map Speed to a MIDI pedal or button.' }),
  ];
}

export default { id: 'tonewheel', build };
