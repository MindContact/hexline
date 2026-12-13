// The command panel (Ctrl+K): everything Hexline does, by name. Type a few
// letters, move with the arrows, Enter runs. The list is built when the
// panel opens, so it follows the song (its demos, its devices).

import { DEVICES } from '../devices/index.js';
import { DEMOS } from '../demos/index.js';
import { migrateSong } from '../engine/song.js';
import * as storage from '../storage.js';

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// Lower case without accents.
const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// { group, label, detail (a key or a state), keywords, run }
export function buildCommands(app) {
  const click = (id) => () => document.getElementById(id).click();
  const onOff = (v) => (v ? 'on' : 'off');
  const list = [
    ['Song', 'New song', '', 'nuova', () => app.newSong()],
    ['Song', 'Songs in this browser…', '', 'open load apri brani demo', click('btn-songs')],
    ['Song', 'Open a .hxl file…', '', 'load apri', () => app.openFromFile()],
    ['Song', 'Save to file', '', 'salva hxl', () => app.saveToFile(false)],
    ['Song', 'Save to a new file…', '', 'salva save as', () => app.saveToFile(true)],
    ['Song', 'Export WAV', '', 'render esporta audio', () => app.exportWav()],
    ['Play', 'Play song from the cursor', 'Enter', 'suona start', () => app.playSong()],
    ['Play', 'Loop the current pattern', 'Ctrl+Enter', 'suona pattern', () => app.playPattern()],
    ['Play', 'Stop', 'Space', 'ferma', () => app.stop()],
    ['Play', 'Panic: all sound off', 'Shift+Esc', 'silence silenzio', () => app.panic()],
    ['Play', 'Follow playback', onOff(app.follow), 'segui cursor', () => app.action('follow')],
    ['Edit', 'Edit mode', app.textMode || app.rollMode ? 'off outside the grid' : onOff(app.editMode), 'record scrivi', () => app.action('edit')],
    ['Edit', 'Undo', 'Ctrl+Z', 'annulla', () => app.undo()],
    ['Edit', 'Redo', 'Ctrl+Y', 'ripeti', () => app.redo()],
    ['Edit', 'Interpolate the column over the block', 'Ctrl+I', 'ramp', () => app.interpolate()],
    ['View', 'Text view: patterns as text', onOff(app.textMode), 'testo editor dsl language', () => app.textView.toggle()],
    ['View', 'Piano roll: notes, volume and envelopes', onOff(app.rollMode), 'pianoroll roll note inviluppi envelope automation automazione', () => app.rollView.toggle()],
    ['View', 'Mixer: send effects and master chain', '', 'reverb delay effects effetti', () => app.mixer.toggle()],
    ['View', 'MIDI input and mappings', '', 'keyboard controller', () => app.midiPanel.open()],
    ['View', 'MIDI map: learn a controller', onOff(app.midi.learning), 'learn', () => app.midi.setLearning(!app.midi.learning)],
    ['Pattern', 'New empty pattern at this position', '', 'nuovo', () => app.newPattern(false)],
    ['Pattern', 'Clone this pattern at this position', '', 'copia duplicate', () => app.newPattern(true)],
    ['Pattern', 'Insert a position in the order list', '', 'order ordine', () => app.insertOrder()],
    ['Pattern', 'Delete this position of the order list', '', 'order ordine', () => app.deleteOrder()],
    ['Track', 'Add a track', '', 'traccia aggiungi', () => app.addTrack()],
    ['Track', 'Remove the cursor\'s track', '', 'traccia elimina', () => app.removeTrack()],
    ...Object.values(DEVICES).map((d) => ['Instrument', `New ${d.name} instrument`, d.tag, `strumento add ${d.id}`, () => app.addInstrument(d.id)]),
    ['Instrument', 'Clone the current instrument', '', 'copia duplicate', () => app.addInstrument('clone')],
    ['Instrument', 'Delete the current instrument', '', 'elimina', () => app.deleteInstrument()],
    ...DEMOS.map((d) => ['Demo songs', `Open ${d.title}`, d.genre, 'demo esempio example', () => {
      app.setSong(migrateSong(d.build()), storage.newSongId());
      app.changed();
    }]),
    ['Help', 'Help: keys, effects, text language', 'F1', 'aiuto guida reference riferimento', () => app.help.open()],
    ['Help', 'About Hexline', '', 'informazioni credits licenza license version', () => app.about.open()],
  ];
  return list.map(([group, label, detail, keywords, run]) => ({ group, label, detail, keywords, run }));
}

export class Commands {
  constructor(app, dialog) {
    this.app = app;
    this.dialog = dialog;
    this.rows = [];
    this.selected = 0;
    this.search = el('input', { type: 'search', autocomplete: 'off', spellcheck: false, placeholder: 'Type a command…' });
    this.search.setAttribute('aria-label', 'Command');
    this.list = el('div', { className: 'command-list' });
    this.list.setAttribute('role', 'listbox');
    dialog.append(this.search, this.list, el('p', { className: 'hint', textContent: '↑ ↓ to move · Enter to run · Esc to close' }));

    this.search.addEventListener('input', () => { this.selected = 0; this.show(); });
    this.search.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const n = this.rows.length;
        if (n) this.selected = (this.selected + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        this.show();
        e.preventDefault();
      } else if (e.key === 'Enter') {
        this.run(this.rows[this.selected]);
        e.preventDefault();
      }
    });
    this.list.addEventListener('click', (e) => {
      const row = e.target.closest('button');
      if (row) this.run(this.rows[Number(row.dataset.index)]);
    });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    // Ctrl+K from anywhere, text fields included.
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') {
        e.preventDefault();
        e.stopPropagation();
        this.toggle();
      }
    }, true);
  }

  toggle() {
    if (this.dialog.open) {
      this.dialog.close();
      return;
    }
    this.commands = buildCommands(this.app);
    this.search.value = '';
    this.selected = 0;
    this.show();
    this.dialog.showModal();
    this.search.focus();
  }

  show() {
    const words = fold(this.search.value).split(/\s+/).filter(Boolean);
    this.rows = this.commands.filter((c) => {
      const hay = fold(`${c.label} ${c.group} ${c.detail} ${c.keywords}`);
      return words.every((w) => hay.includes(w));
    });
    const parts = [];
    let group = '';
    this.rows.forEach((c, i) => {
      if (c.group !== group) {
        group = c.group;
        parts.push(el('p', { className: 'command-group', textContent: group }));
      }
      const row = el('button', { type: 'button', className: i === this.selected ? 'on' : '' },
        el('span', { textContent: c.label }), el('small', { textContent: c.detail }));
      row.dataset.index = i;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', i === this.selected);
      parts.push(row);
    });
    if (!this.rows.length) parts.push(el('p', { className: 'hint', textContent: `Nothing is called "${this.search.value}".` }));
    this.list.replaceChildren(...parts);
    const on = this.list.querySelector('button.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }

  run(command) {
    if (!command) return;
    this.dialog.close();
    command.run();
  }
}
