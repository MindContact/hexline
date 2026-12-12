// Instrument editors by device id (page side; see docs/devices.md).
// Every device in index.js should have one here.

import sid from './sid/editor.js';
import sampler from './sampler/editor.js';
import ay from './ay/editor.js';
import theremin from './theremin/editor.js';
import pad from './pad/editor.js';
import drums from './drums/editor.js';
import tonewheel from './tonewheel/editor.js';
import ottomila from './ottomila/editor.js';

export const EDITORS = {};

export function registerEditor(editor) {
  EDITORS[editor.id] = editor;
}

registerEditor(sid);
registerEditor(sampler);
registerEditor(ay);
registerEditor(theremin);
registerEditor(pad);
registerEditor(drums);
registerEditor(tonewheel);
registerEditor(ottomila);
