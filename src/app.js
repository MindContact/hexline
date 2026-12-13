// Hexline's main thread: the song being edited, the cursor and edit state,
// undo, playback and autosave. Panels and keys call into App; App redraws
// them through render().

import {
  NOTE, INST, VOL, FX, PARAM, EMPTY, NOTE_OFF, NOTE_COUNT, MIDI_OFFSET,
  emptyCell, createPattern, createTrack, createSong,
  cellText, parseCell,
} from './engine/song.js';
import { demoSong } from './engine/demo.js';
import { Audio } from './audio.js';
import { PatternView, COLUMN_COUNT } from './ui/pattern-view.js';
import { shiftEnvelopes } from './engine/envelopes.js';
import { Panels } from './ui/panels.js';
import { RollView } from './ui/roll-view.js';
import { SongBrowser } from './ui/songs.js';
import { InstrumentEditor } from './ui/instrument-editor.js';
import { installKeyboard } from './ui/keyboard.js';
import { describeCell } from './ui/effects-help.js';
import { createInstrument } from './devices/index.js';
import { EDITORS } from './devices/editors.js';
import { Mixer } from './ui/mixer.js';
import { Midi } from './ui/midi.js';
import { MidiPanel } from './ui/midi-panel.js';
import { TextView } from './ui/text-view.js';
import { Commands } from './ui/commands.js';
import { Help } from './ui/help.js';
import { About } from './ui/about.js';
import * as storage from './storage.js';

const UNDO_LIMIT = 200;
const AUTOSAVE_DELAY = 800;
const MAX_TRACKS = 32;
// Edits from the text view closer than this share one undo step.
const TEXT_UNDO_GAP = 2000;

// Field of a cell each cursor column edits, and which nibble (1 = high).
const COLUMN_FIELD = [NOTE, INST, INST, VOL, VOL, FX, PARAM, PARAM];
const COLUMN_NIBBLE = [0, 1, 0, 1, 0, 0, 1, 0];
// First cursor column of the group each column belongs to: a digit moves
// right inside the group, and after its last digit back to the start and
// down by the edit step.
const COLUMN_GROUP = [0, 1, 1, 3, 3, 5, 5, 5];

export class App {
  constructor() {
    this.audio = new Audio();
    // MIDI note -> track it started on, for its release.
    this.midiTrack = new Map();
    this.song = null;
    this.songId = null;
    this.fileHandle = null;
    this.track = 0;
    this.col = 0;
    this.row = 0;
    this.orderPos = 0;
    this.octave = 4;
    this.step = 1;
    this.inst = 1;
    this.editMode = false;
    // The text view is open in place of the grid.
    this.textMode = false;
    this.rollMode = false;
    this.follow = true;
    this.playing = false;
    this.playPos = null;
    this.muted = [];
    this.selection = null;
    this.anchor = null;
    this.clipboard = null;
    this.undoStack = [];
    this.redoStack = [];
    this.saveTimer = 0;
    this.status = '';
    this.drawQueued = false;

    this.view = new PatternView(document.getElementById('pattern'));
    this.panels = new Panels(this);
    this.instrumentEditor = new InstrumentEditor(this, document.getElementById('instrument-editor'));
    this.mixer = new Mixer(this, document.getElementById('mixer'));
    this.midi = new Midi(this);
    this.midiPanel = new MidiPanel(this, document.getElementById('midi-dialog'));
    this.textView = new TextView(this, document.getElementById('center'));
    this.rollView = new RollView(this, document.getElementById('center'));
    this.commands = new Commands(this, document.getElementById('commands-dialog'));
    this.songs = new SongBrowser(this, document.getElementById('songs-dialog'));
    this.help = new Help(document.getElementById('help-dialog'));
    this.about = new About(document.getElementById('about-dialog'));
    // F1 from anywhere, text fields included.
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'F1') return;
      e.preventDefault();
      this.help.toggle();
    }, true);
    installKeyboard(this);
    this.audio.onRow = (pos) => this.onPlayRow(pos);
    this.audio.onScope = (scopes) => {
      this.view.setScopes(scopes);
      this.draw();
    };
    window.addEventListener('resize', () => { this.view.resize(); this.draw(); });
    // Closing or hiding the tab must not drop an edit still waiting for the
    // autosave delay.
    window.addEventListener('pagehide', () => this.flushSave());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.flushSave();
    });
    this.installMouse();
  }

  async boot() {
    storage.requestPersistence();
    let song = null;
    const last = storage.lastSongId();
    if (last) {
      try { song = await storage.loadSong(last); } catch (e) { console.warn('load failed', e); }
    }
    if (song) this.setSong(song, last);
    else this.setSong(demoSong(), storage.newSongId());
  }

  // --- song lifecycle ---

  setSong(song, id, handle = null) {
    if (this.playing) this.stop();
    this.song = song;
    this.songId = id;
    this.fileHandle = handle;
    this.track = 0;
    this.col = 0;
    this.row = 0;
    this.orderPos = 0;
    this.inst = 1;
    this.selection = null;
    this.muted = song.tracks.map(() => false);
    this.undoStack = [];
    this.redoStack = [];
    this.audio.setSong(song);
    this.audio.setMuted(this.muted);
    this.render();
  }

  newSong() {
    this.setSong(createSong(4), storage.newSongId());
    this.changed();
  }

  // Sets one value by path (['tracks', 0, 'volume']) from a slider or a MIDI
  // controller: no full song to the engine, one undo step per gesture.
  // `source` identifies the control, for the undo grouping.
  setValue(path, value, source = path.join('/')) {
    const now = performance.now();
    if (source !== this.valueSource || now - this.valueTime > 1000) this.record('song');
    this.valueSource = source;
    this.valueTime = now;
    let obj = this.song;
    for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
    obj[path[path.length - 1]] = value;
    this.audio.song = this.song;
    this.audio.setValue(path, value);
    this.scheduleSave();
    if (!this.valueRefresh) {
      this.valueRefresh = true;
      requestAnimationFrame(() => {
        this.valueRefresh = false;
        this.panels.update();
        this.instrumentEditor.update();
        this.mixer.update();
      });
    }
  }

  // The whole song replaced by an edit made as text: one undo step per
  // burst of typing, nothing reset.
  replaceSong(song, source) {
    const now = performance.now();
    if (source !== this.valueSource || now - this.valueTime > TEXT_UNDO_GAP) this.record('song');
    this.valueSource = source;
    this.valueTime = now;
    this.song = song;
    this.muted.length = song.tracks.length;
    this.clampCursor();
    this.changed();
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.setStatus('modified');
    this.savePending = true;
    this.saveTimer = setTimeout(() => this.autosave(), AUTOSAVE_DELAY);
  }

  // Every edit ends here: engine, autosave, redraw.
  changed() {
    this.audio.setSong(this.song);
    clearTimeout(this.saveTimer);
    this.setStatus('modified');
    this.savePending = true;
    this.saveTimer = setTimeout(() => this.autosave(), AUTOSAVE_DELAY);
    this.render();
  }

  flushSave() {
    if (!this.savePending) return;
    clearTimeout(this.saveTimer);
    this.autosave();
  }

  async autosave() {
    this.savePending = false;
    try {
      await storage.saveSong(this.songId, this.song);
      this.setStatus('saved in browser');
    } catch (e) {
      this.setStatus(`browser save failed: ${e.message}`);
    }
  }

  setStatus(text) {
    this.status = text;
    this.panels.updateStatus();
  }

  // --- undo ---

  // Call before changing something. 'pattern' snapshots the current pattern
  // only; 'song' snapshots everything (structure, instruments, settings).
  record(kind = 'pattern') {
    this.undoStack.push(this.snapshot(kind, this.patternIndex));
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  snapshot(kind, index) {
    if (kind === 'song') return { kind, data: structuredClone(this.song) };
    return { kind, index, data: structuredClone(this.song.patterns[index]) };
  }

  restore(entry) {
    if (entry.kind === 'song') this.song = entry.data;
    else this.song.patterns[entry.index] = entry.data;
    this.muted.length = this.song.tracks.length;
    this.clampCursor();
    this.changed();
  }

  undo() { this.swapHistory(this.undoStack, this.redoStack); }
  redo() { this.swapHistory(this.redoStack, this.undoStack); }

  swapHistory(from, to) {
    const entry = from.pop();
    if (!entry) return;
    to.push(this.snapshot(entry.kind, entry.index));
    this.restore(entry);
  }

  // --- cursor ---

  get patternIndex() { return this.song.orders[this.orderPos]; }
  get pattern() { return this.song.patterns[this.patternIndex]; }

  clampCursor() {
    const song = this.song;
    this.orderPos = Math.max(0, Math.min(this.orderPos, song.orders.length - 1));
    this.track = Math.max(0, Math.min(this.track, song.tracks.length - 1));
    this.row = Math.max(0, Math.min(this.row, this.pattern.rows - 1));
    this.inst = Math.max(1, Math.min(this.inst, Math.max(1, song.instruments.length)));
    for (let i = 0; i < song.tracks.length; i++) this.muted[i] = !!this.muted[i];
  }

  moveRow(delta, wrap = true) {
    const rows = this.pattern.rows;
    let r = this.row + delta;
    if (wrap) r = ((r % rows) + rows) % rows;
    this.row = Math.max(0, Math.min(rows - 1, r));
    this.draw();
  }

  moveCol(delta) {
    let col = this.col + delta;
    let track = this.track;
    const n = this.song.tracks.length;
    if (col < 0) { col = COLUMN_COUNT - 1; track = (track - 1 + n) % n; }
    if (col >= COLUMN_COUNT) { col = 0; track = (track + 1) % n; }
    this.col = col;
    this.track = track;
    this.draw();
  }

  moveTrack(delta) {
    const n = this.song.tracks.length;
    this.track = (this.track + delta + n) % n;
    this.col = 0;
    this.render();
  }

  setOrderPos(pos) {
    this.orderPos = Math.max(0, Math.min(pos, this.song.orders.length - 1));
    this.clampCursor();
    this.render();
  }

  // Shift+arrows: grow a block selection from where the cursor was.
  extendSelection(fn) {
    if (!this.anchor) this.anchor = { track: this.track, row: this.row };
    fn();
    const a = this.anchor;
    this.selection = {
      t0: Math.min(a.track, this.track), t1: Math.max(a.track, this.track),
      r0: Math.min(a.row, this.row), r1: Math.max(a.row, this.row),
    };
    this.draw();
  }

  clearSelection() {
    this.anchor = null;
    if (this.selection) {
      this.selection = null;
      this.draw();
    }
  }

  // The selection, or the cell under the cursor.
  block() {
    return this.selection || { t0: this.track, t1: this.track, r0: this.row, r1: this.row };
  }

  // --- editing ---

  cell(track = this.track, row = this.row) {
    return this.pattern.tracks[track][row];
  }

  // A note key: always heard; written only in edit mode.
  // volume: written in the volume column too (MIDI velocity). key: the
  // key holding the note, so live playing is polyphonic.
  noteKey(note, volume, key) {
    if (note !== NOTE_OFF && (note < 0 || note >= NOTE_COUNT)) return;
    if (!this.playing || !this.editMode) this.audio.preview(this.track, note, this.inst, key);
    if (!this.editMode) return;
    this.record();
    const cell = this.cell();
    cell[NOTE] = note;
    if (note !== NOTE_OFF && this.song.instruments.length) cell[INST] = this.inst;
    if (note !== NOTE_OFF && volume !== undefined) cell[VOL] = volume;
    this.moveRow(this.step);
    this.changed();
  }

  // Key released: its voice goes into release.
  noteKeyUp(track, key) {
    this.audio.previewOff(track, key);
  }

  // A note from a MIDI keyboard (MIDI number).
  midiNote(midi, volume) {
    const note = midi - MIDI_OFFSET;
    if (note < 0 || note >= NOTE_COUNT) return;
    this.noteKey(note, volume, `midi${midi}`);
    this.midiTrack.set(midi, this.track);
  }

  midiNoteOff(midi) {
    const track = this.midiTrack.has(midi) ? this.midiTrack.get(midi) : this.track;
    this.midiTrack.delete(midi);
    this.noteKeyUp(track, `midi${midi}`);
  }

  // Named actions, for MIDI-mapped buttons.
  action(name) {
    switch (name) {
      case 'play': this.playSong(); break;
      case 'playPattern': this.playPattern(); break;
      case 'stop': this.stop(); break;
      case 'panic': this.panic(); break;
      case 'edit': this.editMode = !this.editMode; this.render(); break;
      case 'follow': this.follow = !this.follow; this.render(); break;
      default: break;
    }
  }

  // Master volume, 0..1 (not part of the song).
  setMaster(gain) {
    const slider = document.getElementById('master');
    slider.value = gain;
    this.audio.setMaster(gain);
  }

  // A hex digit (or effect letter) in one of the number columns.
  digitKey(value) {
    if (!this.editMode) return;
    const field = COLUMN_FIELD[this.col];
    if (field === FX) {
      if (value > 35) return;
    } else if (value > 15) {
      return;
    }
    this.record();
    const cell = this.cell();
    if (field === FX) {
      cell[FX] = value;
      if (cell[PARAM] === EMPTY) cell[PARAM] = 0;
    } else {
      const old = cell[field] === EMPTY ? 0 : cell[field];
      cell[field] = COLUMN_NIBBLE[this.col] ? (old & 0x0f) | (value << 4) : (old & 0xf0) | value;
      if (field === INST && cell[INST] === 0) cell[INST] = EMPTY;
      if (field === VOL && cell[VOL] > 0x40) cell[VOL] = 0x40;
      if (field === PARAM && cell[FX] === EMPTY) cell[FX] = 0;
    }
    const next = this.col + 1;
    if (next < COLUMN_COUNT && COLUMN_GROUP[next] === COLUMN_GROUP[this.col]) {
      this.col = next;
    } else {
      this.col = COLUMN_GROUP[this.col];
      this.moveRow(this.step);
    }
    this.changed();
  }

  // Delete: the field under the cursor (note clears its instrument too), or
  // with whole=true the cell / the selected block.
  clear(whole) {
    if (!this.editMode) return;
    this.record();
    if (whole || this.selection) {
      this.forBlock((t, r) => { this.pattern.tracks[t][r] = emptyCell(); });
    } else {
      const cell = this.cell();
      const field = COLUMN_FIELD[this.col];
      cell[field] = EMPTY;
      if (field === NOTE) cell[INST] = EMPTY;
      if (field === FX || field === PARAM) { cell[FX] = EMPTY; cell[PARAM] = EMPTY; }
      this.moveRow(this.step);
    }
    this.changed();
  }

  forBlock(fn) {
    const b = this.block();
    for (let t = b.t0; t <= b.t1; t++) for (let r = b.r0; r <= b.r1; r++) fn(t, r);
  }

  insertRow() {
    if (!this.editMode) return;
    this.record();
    const rows = this.pattern.tracks[this.track];
    rows.splice(this.row, 0, emptyCell());
    rows.pop();
    this.changed();
  }

  deleteRow() {
    if (!this.editMode || this.row === 0) return;
    this.record();
    const rows = this.pattern.tracks[this.track];
    rows.splice(this.row - 1, 1);
    rows.push(emptyCell());
    this.row--;
    this.changed();
  }

  copy() {
    const b = this.block();
    this.clipboard = [];
    for (let t = b.t0; t <= b.t1; t++) {
      const lines = [];
      for (let r = b.r0; r <= b.r1; r++) lines.push(cellText(this.pattern.tracks[t][r]));
      this.clipboard.push(lines);
    }
    // Also as text, one track per tab-separated column, for other apps.
    const text = this.clipboard[0].map((_, r) => this.clipboard.map((lines) => lines[r]).join('\t')).join('\n');
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  }

  cut() {
    if (!this.editMode) return;
    this.copy();
    this.clear(true);
  }

  paste() {
    if (!this.editMode || !this.clipboard) return;
    this.record();
    const pat = this.pattern;
    this.clipboard.forEach((lines, k) => {
      const t = this.track + k;
      if (t >= pat.tracks.length) return;
      lines.forEach((line, r) => {
        if (this.row + r < pat.rows) pat.tracks[t][this.row + r] = parseCell(line);
      });
    });
    this.changed();
  }

  transpose(semitones) {
    if (!this.editMode) return;
    this.record();
    this.forBlock((t, r) => {
      const cell = this.pattern.tracks[t][r];
      if (cell[NOTE] !== EMPTY && cell[NOTE] !== NOTE_OFF) {
        cell[NOTE] = Math.max(0, Math.min(NOTE_COUNT - 1, cell[NOTE] + semitones));
      }
    });
    this.changed();
  }

  // Fills the volume or effect parameter column (whichever the cursor is
  // in) between the first and last row of the block with a straight line.
  // The effect command of the first row is copied down with it.
  interpolate() {
    if (!this.editMode) return;
    const field = COLUMN_FIELD[this.col];
    if (field !== VOL && field !== PARAM) {
      this.setStatus('interpolate: put the cursor in the volume or parameter column');
      return;
    }
    const b = this.block();
    if (b.r1 - b.r0 < 2) return;
    this.record();
    for (let t = b.t0; t <= b.t1; t++) {
      const rows = this.pattern.tracks[t];
      const from = rows[b.r0];
      const to = rows[b.r1];
      if (from[field] === EMPTY || to[field] === EMPTY) continue;
      for (let r = b.r0 + 1; r < b.r1; r++) {
        const k = (r - b.r0) / (b.r1 - b.r0);
        rows[r][field] = Math.round(from[field] + (to[field] - from[field]) * k);
        if (field === PARAM) rows[r][FX] = from[FX];
      }
    }
    this.changed();
  }

  // --- song structure ---

  editSong(fn) {
    this.record('song');
    fn(this.song);
    this.clampCursor();
    this.changed();
  }

  setOrderPattern(delta) {
    this.editSong((song) => {
      const p = song.orders[this.orderPos] + delta;
      if (p < 0) return;
      while (p >= song.patterns.length) song.patterns.push(createPattern(song.tracks.length, this.pattern.rows));
      song.orders[this.orderPos] = p;
    });
  }

  insertOrder() {
    this.editSong((song) => { song.orders.splice(this.orderPos + 1, 0, song.orders[this.orderPos]); });
    this.setOrderPos(this.orderPos + 1);
  }

  deleteOrder() {
    if (this.song.orders.length < 2) return;
    this.editSong((song) => {
      song.orders.splice(this.orderPos, 1);
      if (song.restart >= song.orders.length) song.restart = 0;
    });
  }

  // A fresh empty pattern (or a copy of the current one) at this position.
  newPattern(clone) {
    this.editSong((song) => {
      const pat = clone ? structuredClone(this.pattern) : createPattern(song.tracks.length, this.pattern.rows);
      song.patterns.push(pat);
      song.orders[this.orderPos] = song.patterns.length - 1;
    });
  }

  setPatternRows(rows) {
    rows = Math.max(1, Math.min(256, rows | 0));
    this.editSong(() => {
      const pat = this.pattern;
      for (const t of pat.tracks) {
        while (t.length < rows) t.push(emptyCell());
        t.length = rows;
      }
      for (const env of pat.envelopes || []) env.points = env.points.filter((p) => p[0] < rows);
      pat.rows = rows;
    });
  }

  addTrack() {
    if (this.song.tracks.length >= MAX_TRACKS) return;
    this.editSong((song) => {
      song.tracks.push(createTrack(song.tracks.length));
      for (const p of song.patterns) p.tracks.push(Array.from({ length: p.rows }, emptyCell));
      this.muted.push(false);
    });
    this.audio.setMuted(this.muted);
  }

  removeTrack() {
    if (this.song.tracks.length < 2) return;
    this.editSong((song) => {
      song.tracks.splice(this.track, 1);
      for (const p of song.patterns) p.tracks.splice(this.track, 1);
      shiftEnvelopes(song, 'tracks', this.track);
      this.muted.splice(this.track, 1);
    });
    this.audio.setMuted(this.muted);
  }

  // kind: a device id for a new instrument, or 'clone' for a copy of the
  // current one. A device editor may fill a new instrument in (initInstrument).
  addInstrument(kind) {
    this.editSong((song) => {
      const src = song.instruments[this.inst - 1];
      let ins;
      if (kind === 'clone') {
        if (!src) return;
        ins = Object.assign(structuredClone(src), { name: `${src.name} copy` });
      } else {
        ins = createInstrument(kind, `Instrument ${song.instruments.length + 1}`);
        const editor = EDITORS[kind];
        if (editor && editor.initInstrument) editor.initInstrument(ins);
      }
      song.instruments.push(ins);
      this.inst = song.instruments.length;
    });
  }

  deleteInstrument() {
    const n = this.inst;
    if (!this.song.instruments[n - 1]) return;
    // Later instruments shift down one number, so patterns follow them.
    this.editSong((song) => {
      song.instruments.splice(n - 1, 1);
      shiftEnvelopes(song, 'instruments', n - 1);
      for (const p of song.patterns) {
        for (const t of p.tracks) {
          for (const cell of t) {
            if (cell[INST] === n) cell[INST] = EMPTY;
            else if (cell[INST] > n) cell[INST]--;
          }
        }
      }
    });
  }

  selectInstrument(n) {
    this.inst = Math.max(1, Math.min(n, Math.max(1, this.song.instruments.length)));
    this.render();
  }

  toggleMute(track, solo) {
    if (solo) {
      const alone = this.muted.every((m, i) => (i === track ? !m : m));
      this.muted = this.muted.map((_, i) => (alone ? false : i !== track));
    } else {
      this.muted[track] = !this.muted[track];
    }
    this.audio.setMuted(this.muted);
    this.draw();
  }

  // --- transport ---

  playSong(fromCursor = true) {
    this.playing = true;
    this.audio.play({ order: this.orderPos, row: fromCursor ? this.row : 0 });
    this.render();
  }

  playPattern() {
    this.playing = true;
    this.audio.play({ pattern: this.patternIndex, order: this.orderPos, row: 0 });
    this.render();
  }

  // From the first position of the order list that plays `pattern` (the
  // song from the top if none does).
  playFromPattern(pattern) {
    const pos = this.song.orders.indexOf(pattern);
    this.orderPos = Math.max(0, pos);
    this.row = 0;
    this.playSong(false);
  }

  // Loops one pattern, whether or not the order list plays it.
  playPatternIndex(pattern) {
    if (!this.song.patterns[pattern]) return;
    const pos = this.song.orders.indexOf(pattern);
    if (pos >= 0) this.orderPos = pos;
    this.playing = true;
    this.audio.play({ pattern, order: this.orderPos, row: 0 });
    this.render();
  }

  stop() {
    this.playing = false;
    this.playPos = null;
    this.textView.playing(null);
    this.audio.stop();
    this.render();
  }

  // Everything silent at once: playback, held notes, effect tails.
  panic() {
    this.playing = false;
    this.playPos = null;
    this.midiTrack.clear();
    this.textView.playing(null);
    this.audio.panic();
    this.setStatus('panic: all sound off');
    this.render();
  }

  onPlayRow(pos) {
    if (!this.playing) return;
    this.playPos = pos;
    this.textView.playing(pos);
    if (this.follow) {
      if (pos.pattern === this.song.orders[pos.order]) this.orderPos = pos.order;
      this.row = pos.row;
      this.panels.updateOrders();
    }
    this.draw();
  }

  // --- files ---

  async openFromFile() {
    try {
      const res = await storage.openFile();
      if (!res) return;
      this.setSong(res.song, storage.newSongId(), res.handle);
      await this.autosave();
      this.setStatus(`opened ${res.handle ? res.handle.name : 'file'}`);
    } catch (e) {
      this.setStatus(`open failed: ${e.message}`);
    }
  }

  async saveToFile(saveAs) {
    try {
      const blob = await storage.songToFile(this.song);
      this.fileHandle = await storage.saveFile(blob, storage.fileName(this.song, 'hxl'), saveAs ? null : this.fileHandle);
      this.setStatus(this.fileHandle ? `saved ${this.fileHandle.name}` : 'downloaded');
    } catch (e) {
      this.setStatus(`save failed: ${e.message}`);
    }
  }

  // Renders in a worker so the page stays responsive.
  exportWav() {
    this.setStatus('rendering WAV…');
    const worker = new Worker(new URL('./render-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      worker.terminate();
      if (e.data.error) {
        this.setStatus(`export failed: ${e.data.error}`);
        return;
      }
      storage.download(new Blob([e.data.wav], { type: 'audio/wav' }), storage.fileName(this.song, 'wav'));
      this.setStatus(`exported ${e.data.seconds.toFixed(1)} s`);
    };
    worker.postMessage({ song: this.song });
  }

  // --- drawing ---

  installMouse() {
    const canvas = this.view.canvas;
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      const hit = this.view.hit(e.clientX - r.left, e.clientY - r.top, this.viewState());
      if (!hit) return;
      if (hit.header !== undefined) {
        this.toggleMute(hit.header, e.shiftKey);
        return;
      }
      if (hit.row < 0 || hit.row >= this.pattern.rows) return;
      this.clearSelection();
      this.track = hit.track;
      this.row = hit.row;
      this.col = hit.col;
      this.render();
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.playing && this.follow) return;
      this.moveRow(Math.sign(e.deltaY) * (e.shiftKey ? 16 : 1), false);
    }, { passive: false });
  }

  viewState() {
    const pos = this.playPos;
    return {
      song: this.song,
      pattern: this.patternIndex,
      row: this.row,
      track: this.track,
      col: this.col,
      editMode: this.editMode,
      playRow: pos && pos.pattern === this.patternIndex ? pos.row : -1,
      muted: this.muted,
      selection: this.selection,
    };
  }

  draw() {
    if (this.drawQueued) return;
    this.drawQueued = true;
    requestAnimationFrame(() => {
      this.drawQueued = false;
      if (!this.song) return;
      // In the text view the help line belongs to the token under the caret.
      if (this.textMode) return;
      // The piano roll draws itself and describes what the mouse is on.
      if (this.rollMode) {
        this.rollView.draw();
        return;
      }
      this.view.draw(this.viewState());
      const cell = this.cell();
      const n = cell[INST] !== EMPTY ? cell[INST] : this.inst;
      const help = describeCell(cell, this.col, this.song.instruments[n - 1]);
      this.setHelp(help);
    });
  }

  // The line at the top that describes what is under the cursor.
  setHelp(text) {
    if (this.helpText === text) return;
    this.helpText = text;
    document.getElementById('fx-help').textContent = text;
  }

  // Redraws the pattern and refreshes every panel.
  render() {
    // Note keys must not write into a grid that is not on screen.
    if (this.textMode || this.rollMode) this.editMode = false;
    this.textView.update();
    this.rollView.update();
    this.draw();
    this.panels.update();
    this.instrumentEditor.update();
    this.mixer.update();
  }
}

const app = new App();
window.hexline = app;
app.boot();
