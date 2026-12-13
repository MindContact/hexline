// Instrument editors by device id (page side; see docs/devices.md).
// Every device in index.js should have one here. A synth that is a library
// of its own brings its editor with it (lib/<name>/src/editor.js).

import sid from './sid/editor.js';
import sampler from '../../lib/campione/src/editor.js';
import ay from '../../lib/ayemme/src/editor.js';
import theremin from '../../lib/eterofono/src/editor.js';
import pad from '../../lib/tappeto/src/editor.js';
import drums from '../../lib/tamburo/src/editor.js';
import tonewheel from '../../lib/ruotafonica/src/editor.js';
import ottomila from '../../lib/ottomila/src/editor.js';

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
