// Pattern editor keys, FastTracker 2 style. Notes use physical key
// positions (event.code), so the two piano rows sit in the same place on any
// layout; hex digits use the character typed (event.key).

import { NOTE_OFF } from '../engine/song.js';

// Semitone offset from the current octave's C.
const PIANO = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7,
  KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12, KeyL: 13, Period: 14,
  Semicolon: 15, Slash: 16,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18,
  KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24, Digit9: 25,
  KeyO: 26, Digit0: 27, KeyP: 28,
};

const NOTE_OFF_KEYS = new Set(['Digit1', 'IntlBackslash']);

// Text fields keep their keys. Sliders, checkboxes and buttons do not: after
// a click on one, the note keys still play.
function isTyping(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') return true;
  return target.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes(target.type);
}

export function installKeyboard(app) {
  // Key code -> track it previewed on, so key up releases that note.
  const held = new Map();

  window.addEventListener('keydown', (e) => {
    // Enter or Esc in a text field hands the keys back to the pattern.
    if (isTyping(e.target) && (e.key === 'Enter' || e.key === 'Escape') && e.target.tagName === 'INPUT') {
      e.target.blur();
      return;
    }
    if (isTyping(e.target) || !app.song) return;
    // A focused control would act on the key as well (a slider moves, a
    // button clicks again on Space): drop the focus, the editor has it.
    if (e.target instanceof HTMLElement && e.target !== document.body) e.target.blur();
    if (handle(app, e, held)) e.preventDefault();
  });

  window.addEventListener('keyup', (e) => {
    const track = held.get(e.code);
    if (track === undefined) return;
    held.delete(e.code);
    app.noteKeyUp(track, e.code);
  });
}

// Returns true when the key was ours.
function handle(app, e, held) {
  const ctrl = e.ctrlKey || e.metaKey;
  const shift = e.shiftKey;

  if (ctrl && shift) {
    // Transpose the block (or the cell): up/down a semitone, right/left an octave.
    const by = { ArrowUp: 1, ArrowDown: -1, ArrowRight: 12, ArrowLeft: -12 }[e.code];
    if (by === undefined) return e.code === 'KeyZ' ? (app.redo(), true) : false;
    app.transpose(by);
    return true;
  }
  if (ctrl) {
    switch (e.code) {
      case 'KeyZ': app.undo(); return true;
      case 'KeyY': app.redo(); return true;
      case 'KeyC': app.copy(); return true;
      case 'KeyX': app.cut(); return true;
      case 'KeyV': app.paste(); return true;
      case 'KeyA':
        app.selection = { t0: app.track, t1: app.track, r0: 0, r1: app.pattern.rows - 1 };
        app.draw();
        return true;
      case 'ArrowUp': app.octave = Math.min(7, app.octave + 1); app.render(); return true;
      case 'ArrowDown': app.octave = Math.max(0, app.octave - 1); app.render(); return true;
      case 'ArrowLeft': app.selectInstrument(app.inst - 1); return true;
      case 'ArrowRight': app.selectInstrument(app.inst + 1); return true;
      case 'Enter': app.playPattern(); return true;
      case 'KeyI': app.interpolate(); return true;
      default: return false;
    }
  }
  if (e.altKey) return false;

  switch (e.code) {
    case 'ArrowUp': return nav(app, shift, () => app.moveRow(-1));
    case 'ArrowDown': return nav(app, shift, () => app.moveRow(1));
    case 'PageUp': return nav(app, shift, () => app.moveRow(-16, false));
    case 'PageDown': return nav(app, shift, () => app.moveRow(16, false));
    case 'Home': return nav(app, shift, () => app.moveRow(-app.row, false));
    case 'End': return nav(app, shift, () => app.moveRow(app.pattern.rows, false));
    case 'ArrowLeft': return nav(app, shift, () => (shift ? app.moveTrack(-1) : app.moveCol(-1)));
    case 'ArrowRight': return nav(app, shift, () => (shift ? app.moveTrack(1) : app.moveCol(1)));
    case 'Tab': app.clearSelection(); app.moveTrack(shift ? -1 : 1); return true;
    case 'Escape':
      if (shift) app.panic();
      else app.clearSelection();
      return true;
    case 'Space':
      if (app.playing) app.stop();
      else { app.editMode = !app.editMode; app.render(); }
      return true;
    case 'Enter':
      if (shift) app.playPattern(); else app.playSong();
      return true;
    case 'Delete': app.clear(shift); return true;
    case 'Insert': app.insertRow(); return true;
    case 'Backspace': app.deleteRow(); return true;
    case 'BracketLeft': app.setOrderPos(app.orderPos - 1); return true;
    case 'BracketRight': app.setOrderPos(app.orderPos + 1); return true;
    case 'Minus': app.step = Math.max(0, app.step - 1); app.render(); return true;
    case 'Equal': app.step = Math.min(16, app.step + 1); app.render(); return true;
    default: break;
  }

  if (app.col === 0) {
    if (e.repeat) return PIANO[e.code] !== undefined || NOTE_OFF_KEYS.has(e.code);
    if (NOTE_OFF_KEYS.has(e.code)) {
      app.noteKey(NOTE_OFF);
      return true;
    }
    const offset = PIANO[e.code];
    if (offset === undefined) return false;
    held.set(e.code, app.track);
    app.noteKey(app.octave * 12 + offset, undefined, e.code);
    return true;
  }

  if (e.key.length === 1 && /[0-9a-z]/i.test(e.key)) {
    app.digitKey(parseInt(e.key, 36));
    return true;
  }
  return false;
}

// Arrow-style movement: plain moves clear the block, shifted ones grow it.
function nav(app, shift, move) {
  if (shift) app.extendSelection(move);
  else {
    app.clearSelection();
    move();
  }
  return true;
}
