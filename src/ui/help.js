// What Hexline can tell about itself: the keys of the grid, the effect
// commands, the text language. The Help dialog shows it all; the command
// panel (commands.js) reads the keys from here too.

import { DEVICES, HOST_COMMANDS } from '../devices/index.js';
import { KEYWORDS, REFERENCE } from '../text/reference.js';

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

export const KEYS = [
  ['Z S X D C V G B H N J M / Q 2 W 3 E R 5 T 6 Y 7 U I', 'notes, two octaves from the current one'],
  ['1', 'note off (in the note column)'],
  ['0–9 A–F', 'hex digits in the other columns; G–Z too in the effect column'],
  ['Arrows, Tab, PgUp/PgDn, Home/End', 'move'],
  ['Del / Shift+Del', 'clear the field / the cell'],
  ['Space', 'stop, or edit mode on and off'],
  ['Enter / Ctrl+Enter', 'play the song from the cursor / loop the pattern'],
  ['Ctrl+↑↓ / Ctrl+←→', 'octave / current instrument'],
  ['− = / [ ]', 'edit step / position in the order list'],
  ['Shift+arrows, Ctrl+C X V', 'select a block, copy, cut, paste'],
  ['Ctrl+Shift+↑↓ / ←→', 'transpose a semitone / an octave'],
  ['Ins / Backspace', 'insert / delete a row in the track'],
  ['Ctrl+I', 'interpolate the volume or parameter column over the block'],
  ['Ctrl+Z / Ctrl+Y', 'undo / redo'],
  ['Shift+Esc', 'panic: all sound off'],
  ['Ctrl+K', 'the command panel'],
  ['F1', 'this help'],
];

export const ROLL_KEYS = [
  ['Click', 'a new note with the current instrument; drag on to make it longer'],
  ['Drag a note / its end', 'move it in time and pitch / change its length'],
  ['Right click, Del', 'delete the note'],
  ['Wheel / Shift+wheel', 'scroll in pitch / in time'],
  ['← →', 'another track'],
  ['Lane: Note volume', 'drag over the notes to write their volume column'],
  ['Lane: an envelope', 'click adds a point, drag moves it, right click deletes it'],
];

export const TEXT_KEYS = [
  ['Ctrl+Enter', 'play the song from the pattern under the caret'],
  ['Ctrl+Shift+Enter', 'loop the pattern under the caret'],
  ['Esc', 'stop'],
  ['↑ ↓ Enter Tab', 'pick a suggestion (keywords, tracks, instruments after @)'],
];

// The commands Hexline plays itself, as in FastTracker 2.
export const EFFECTS = [
  ['0xy', 'arpeggio: the note, +x, +y semitones, a step per tick'],
  ['1xx / 2xx', 'slide up / down, xx sixteenths of a semitone per tick'],
  ['3xx', 'glide to the note of the cell'],
  ['4xy', 'vibrato, speed x, depth y eighths of a semitone'],
  ['8xx', 'pan: 00 left, 80 centre, FF right'],
  ['Axy', 'volume slide, up x or down y per tick'],
  ['Bxx', 'jump to position xx of the order list'],
  ['Cxx', 'volume of the note, 00–40'],
  ['Dxx', 'end the pattern, the next starts at row xx'],
  ['E1x / E2x', 'fine slide up / down, once'],
  ['E9x', 're-strike the note every x ticks'],
  ['EAx / EBx', 'fine volume slide up / down'],
  ['ECx / EDx', 'cut the note at tick x / delay it x ticks'],
  ['Fxx', 'below 20: speed in ticks per row; from 20: BPM'],
  ['Kxx', 'note off at tick xx'],
];

function table(rows) {
  return el('table', {}, ...rows.map(([key, text]) => el('tr', {}, el('th', { textContent: key }), el('td', { textContent: text }))));
}

export class Help {
  constructor(dialog) {
    this.dialog = dialog;
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }

  toggle() {
    if (this.dialog.open) this.dialog.close();
    else this.open();
  }

  open() {
    const close = el('button', { type: 'button', textContent: 'Close' });
    close.addEventListener('click', () => this.dialog.close());
    const devices = Object.values(DEVICES)
      .filter((d) => Object.keys(d.commands || {}).length)
      .map((d) => [d.name, Object.entries(d.commands).map(([letter, c]) => `${letter}xx ${c.name}`).join(' · ')]);
    const language = REFERENCE.flatMap((group) => group.entries.map((e) => {
      const twins = e.words.filter((w) => KEYWORDS[w].length > 1).map((w) => `${w} = ${KEYWORDS[w].slice(1).join(', ')}`).join(' · ');
      return [e.syntax, twins ? `${e.text} Also: ${twins}.` : e.text];
    }));
    this.dialog.replaceChildren(
      el('header', {}, el('h2', { textContent: 'Help' }), close),
      el('p', { className: 'hint', textContent: 'The line at the top of the window describes what is under the cursor: the column or the effect in the grid, the token in the text view.' }),
      el('h3', { textContent: 'Keys in the grid' }), table(KEYS),
      el('h3', { textContent: 'Effect column' }),
      el('p', { className: 'hint', textContent: `A command letter and two hex digits. ${HOST_COMMANDS.split('').join(' ')} are played by Hexline; the other letters belong to the device of the instrument.` }),
      table(EFFECTS),
      el('h3', { textContent: 'Commands of the devices' }), table(devices),
      el('h3', { textContent: 'Piano roll and envelopes' }),
      el('p', { className: 'hint', textContent: 'The Roll button shows one track of the pattern as notes on a keyboard grid. The lane under it holds the notes\' volume or an envelope: a slider of the track or of the current instrument drawn over the pattern, which the song follows while it plays.' }),
      table(ROLL_KEYS),
      el('h3', { textContent: 'Text view' }),
      el('p', { className: 'hint', textContent: 'The Text button shows the patterns as text, one line per track; what is typed is applied to the song as soon as it reads without errors.' }),
      table(TEXT_KEYS), table(language),
    );
    this.dialog.showModal();
  }
}
