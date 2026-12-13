// The piano roll: one track of the current pattern as notes on a keyboard
// grid, in place of the pattern grid, and under it a lane for the notes'
// volume or for an envelope (a value of the song drawn over the pattern,
// src/engine/envelopes.js). The song stays the only model: notes are the
// track's cells (src/roll/notes.js), so the grid, the text view, undo and
// playback see every edit.

import { NOTE, INST, VOL, EMPTY, NOTE_COUNT, MAX_VOLUME, noteName, hex } from '../engine/song.js';
import { trackNotes, noteAt, addNote, removeNote, moveNote, resizeNote } from '../roll/notes.js';
import { patternEnvelopes, envelopeAt, envelopeScale, setPoint, CURVES } from '../engine/envelopes.js';

const KEYS = 52;        // width of the keyboard column
const NOTE_H = 12;
const EDGE = 6;         // pixels at a note's end that resize it
const POINT = 6;        // how close a click must be to a point
const LANE_PAD = 8;
const LENGTHS = [1, 2, 3, 4, 6, 8, 12, 16, 32];
const BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];

const C = {
  bg: '#0d1117', black: '#0a0e14', line: '#161d27', beat: '#222d3b', bar: '#33435a', octave: '#1f2a38',
  white: '#c9d1d9', blackKey: '#1b2430', keyText: '#0d1117', keyHover: '#ffa657',
  note: '#ffa657', noteOn: '#ffe0bd', noteEdge: '#0d1117', noteText: '#0d1117', ghost: 'rgba(121,192,255,0.16)',
  cursor: 'rgba(240,246,252,0.22)', play: '#3fb950',
  vol: '#7ee787', volDefault: '#2f6f45', env: '#79c0ff', envFill: 'rgba(121,192,255,0.12)', point: '#f0f6fc', text: '#6e7d8f',
};

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Sizes a canvas to its box and returns a context in CSS pixels.
function fit(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// The controls an envelope can follow: the sliders of the cursor's track
// and of the current instrument, the same ones MIDI can be mapped to.
export function envelopeTargets(app) {
  const out = [];
  const inputs = document.querySelectorAll('#track-mix input[type=range].mappable, #instrument-editor input[type=range].mappable');
  for (const input of inputs) {
    let map;
    try { map = JSON.parse(input.dataset.map); } catch { continue; }
    if (map.kind !== 'value' || typeof map.min !== 'number' || typeof map.max !== 'number') continue;
    const row = input.closest('label');
    const label = (row && row.querySelector('span') && row.querySelector('span').textContent) || String(map.path[map.path.length - 1]);
    let name = `Track · ${label}`;
    if (map.path[0] === 'instruments') {
      const ins = app.song.instruments[map.path[1]];
      const group = input.closest('fieldset');
      const legend = group && group.querySelector('legend');
      name = `${hex(map.path[1] + 1, 2)} ${ins ? ins.name : ''} · ${legend ? `${legend.textContent} ` : ''}${label}`;
    }
    out.push({ name, path: map.path, min: map.min, max: map.max, step: Number(map.step) || 0 });
  }
  return out;
}

export class RollView {
  constructor(app, container) {
    this.app = app;
    this.visible = false;
    this.scrollX = 0;
    this.scrollY = -1;
    this.rowW = 16;
    this.length = 4;
    this.selected = -1;       // row of the selected note
    this.lane = -1;           // -1 note volume, else index in pattern.envelopes
    this.drag = null;
    this.hover = null;
    this.shape = '';
    this.seen = '';

    this.trackLabel = el('b', { className: 'roll-track' });
    const prev = el('button', { type: 'button', textContent: '◀', title: 'Previous track' });
    const next = el('button', { type: 'button', textContent: '▶', title: 'Next track' });
    prev.addEventListener('click', () => app.moveTrack(-1));
    next.addEventListener('click', () => app.moveTrack(1));
    this.lengthSelect = el('select', { title: 'Length of a new note, in rows' },
      ...LENGTHS.map((n) => el('option', { value: n, textContent: `${n} row${n > 1 ? 's' : ''}` })));
    this.lengthSelect.value = this.length;
    this.lengthSelect.addEventListener('change', () => { this.length = Number(this.lengthSelect.value); this.lengthSelect.blur(); });
    this.canvas = el('canvas', { id: 'roll-canvas' });
    this.laneSelect = el('select', { title: 'What the lane below shows' });
    this.curveSelect = el('select', { title: 'How the envelope goes from a point to the next' },
      el('option', { value: 'linear', textContent: 'Lines' }), el('option', { value: 'step', textContent: 'Steps' }));
    this.removeButton = el('button', { type: 'button', textContent: 'Delete envelope' });
    this.laneInfo = el('span', { className: 'hint' });
    this.laneCanvas = el('canvas', { id: 'roll-lane' });
    this.root = el('div', { id: 'roll-view', hidden: true },
      el('div', { className: 'text-bar' },
        el('b', { textContent: 'Piano roll' }), prev, this.trackLabel, next,
        el('label', {}, 'New note ', this.lengthSelect),
        el('span', { className: 'hint', textContent: 'Click to add · drag to move · drag the end to resize · right click or Del to delete' })),
      this.canvas,
      el('div', { className: 'text-bar' }, el('label', {}, 'Lane ', this.laneSelect), this.curveSelect, this.removeButton, this.laneInfo),
      this.laneCanvas);
    container.append(this.root);

    this.laneSelect.addEventListener('change', () => this.pickLane());
    this.curveSelect.addEventListener('change', () => {
      const env = this.envelope();
      if (!env) return;
      app.record();
      env.curve = CURVES.includes(this.curveSelect.value) ? this.curveSelect.value : 'linear';
      this.curveSelect.blur();
      app.changed();
    });
    this.removeButton.addEventListener('click', () => {
      if (!this.envelope()) return;
      app.record();
      app.pattern.envelopes.splice(this.lane, 1);
      this.lane = -1;
      app.changed();
    });

    this.canvas.addEventListener('mousedown', (e) => this.gridDown(e));
    this.canvas.addEventListener('mousemove', (e) => { if (!this.drag) this.gridHover(e); });
    this.canvas.addEventListener('mouseleave', () => { this.hover = null; this.draw(); });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    this.laneCanvas.addEventListener('mousedown', (e) => this.laneDown(e));
    this.laneCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.laneCanvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    window.addEventListener('mousemove', (e) => { if (this.drag) this.dragMove(e); });
    window.addEventListener('mouseup', () => { if (this.drag) this.dragEnd(); });
    // Del removes the selected note and the arrows change track, before
    // the grid's keys see them.
    window.addEventListener('keydown', (e) => {
      if (!this.visible || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const remove = (e.key === 'Delete' || e.key === 'Backspace') && this.selected >= 0;
      const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!remove && !side) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') && t.type !== 'range') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (remove) this.deleteNote(this.selected);
      else app.moveTrack(side);
    }, true);
  }

  toggle() {
    if (!this.visible && this.app.textMode) this.app.textView.toggle();
    this.visible = !this.visible;
    this.root.hidden = !this.visible;
    this.app.rollMode = this.visible;
    document.getElementById('pattern').hidden = this.visible;
    document.getElementById('btn-roll').classList.toggle('on', this.visible);
    if (this.visible) {
      this.seen = '';
      this.app.render();
    } else {
      this.app.view.resize();
      this.app.render();
    }
  }

  // --- model ---

  cells() { return this.app.pattern.tracks[this.app.track]; }
  rows() { return this.app.pattern.rows; }
  notes() { return trackNotes(this.cells(), this.rows()); }

  envelope() {
    const env = patternEnvelopes(this.app.pattern)[this.lane];
    return env && env.track === this.app.track ? env : null;
  }

  // Called on every render of the app.
  update() {
    if (!this.visible || !this.app.song) return;
    const app = this.app;
    // Another track or pattern: the view starts where its notes are.
    const seen = `${app.patternIndex}:${app.track}`;
    if (seen !== this.seen) {
      this.seen = seen;
      this.selected = -1;
      this.lane = -1;
      this.centre();
    }
    if (this.lane >= 0 && !this.envelope()) this.lane = -1;
    const track = app.song.tracks[app.track];
    this.trackLabel.textContent = `Track ${hex(app.track + 1, 2)} · ${track.name}`;
    this.fillLanes();
  }

  centre() {
    const notes = this.notes();
    const mid = notes.length ? notes.reduce((a, n) => a + n.note, 0) / notes.length : 48;
    const h = this.canvas.clientHeight || 400;
    this.scrollY = clamp((NOTE_COUNT - 1 - mid) * NOTE_H - h / 2, 0, Math.max(0, NOTE_COUNT * NOTE_H - h));
    this.scrollX = 0;
  }

  fillLanes() {
    const app = this.app;
    const envs = patternEnvelopes(app.pattern);
    const mine = envs.map((env, i) => [i, env]).filter(([, env]) => env.track === app.track);
    const used = new Set(envs.map((env) => env.path.join('/')));
    this.targets = envelopeTargets(app).filter((t) => !used.has(t.path.join('/')));
    const shape = JSON.stringify([app.patternIndex, app.track, this.lane, mine.map(([i, env]) => [i, env.name]), this.targets.map((t) => t.name)]);
    if (shape !== this.shape) {
      this.shape = shape;
      const add = el('optgroup', { label: 'Add an envelope for' },
        ...this.targets.map((t, i) => el('option', { value: `add${i}`, textContent: t.name })));
      this.laneSelect.replaceChildren(
        el('option', { value: -1, textContent: 'Note volume' }),
        ...mine.map(([i, env]) => el('option', { value: i, textContent: `Envelope · ${env.name}` })),
        add);
      this.laneSelect.value = this.lane;
    }
    const env = this.envelope();
    this.curveSelect.hidden = !env;
    this.removeButton.hidden = !env;
    if (env) this.curveSelect.value = env.curve;
    if (!this.drag) {
      this.laneInfo.textContent = env
        ? (env.points.length ? 'Click to add a point · drag to move · right click to delete' : 'Click in the lane to add the first point')
        : 'Drag over the notes to set their volume';
    }
  }

  pickLane() {
    const app = this.app;
    const value = this.laneSelect.value;
    this.laneSelect.blur();
    if (value.startsWith('add')) {
      const target = this.targets[Number(value.slice(3))];
      if (!target) return;
      app.record();
      const pattern = app.pattern;
      if (!pattern.envelopes) pattern.envelopes = [];
      pattern.envelopes.push({ track: app.track, name: target.name, path: target.path, min: target.min, max: target.max, step: target.step, curve: 'linear', points: [] });
      this.lane = pattern.envelopes.length - 1;
      app.changed();
      return;
    }
    this.lane = Number(value);
    app.render();
  }

  // --- geometry ---

  layout(w) {
    const rows = this.rows();
    this.rowW = clamp((w - KEYS) / rows, 8, 36);
    this.scrollX = clamp(this.scrollX, 0, Math.max(0, rows * this.rowW - (w - KEYS)));
  }

  rowX(row) { return KEYS + row * this.rowW - this.scrollX; }
  noteY(note) { return (NOTE_COUNT - 1 - note) * NOTE_H - this.scrollY; }

  at(e, canvas) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    return {
      x, y, h: box.height,
      row: Math.floor((x - KEYS + this.scrollX) / this.rowW),
      note: NOTE_COUNT - 1 - Math.floor((y + this.scrollY) / NOTE_H),
    };
  }

  wheel(e) {
    e.preventDefault();
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      this.scrollX += e.shiftKey ? e.deltaY : e.deltaX;
    } else {
      const h = this.canvas.clientHeight;
      this.scrollY = clamp(this.scrollY + e.deltaY, 0, Math.max(0, NOTE_COUNT * NOTE_H - h));
    }
    this.draw();
  }

  // --- edits ---

  // The first change of a gesture records the undo step.
  touch() {
    if (this.drag && !this.drag.recorded) {
      this.app.record();
      this.drag.recorded = true;
    }
  }

  preview(note, inst) {
    const app = this.app;
    const n = inst !== EMPTY && inst > 0 ? inst : app.inst;
    if (note < 0 || note >= NOTE_COUNT || !app.song.instruments[n - 1]) return;
    app.audio.preview(app.track, note, n, 'roll');
  }

  deleteNote(row) {
    this.app.record();
    removeNote(this.cells(), this.rows(), row);
    this.selected = -1;
    this.app.changed();
  }

  gridHover(e) {
    const p = this.at(e, this.canvas);
    const n = p.x >= KEYS ? noteAt(this.notes(), p.row, p.note) : null;
    this.hover = { note: p.note, row: p.row };
    const edge = n && this.rowX(n.row + n.len) - p.x < EDGE && n.len * this.rowW > EDGE * 2;
    this.canvas.style.cursor = !n ? 'crosshair' : edge ? 'ew-resize' : 'move';
    if (p.note >= 0 && p.note < NOTE_COUNT) {
      this.app.setHelp(n
        ? `${noteName(n.note)} · row ${hex(n.row, 2)} · ${n.len} row${n.len > 1 ? 's' : ''}${n.inst !== EMPTY ? ` · instrument ${hex(n.inst, 2)}` : ''}`
        : `${noteName(p.note)}${p.x >= KEYS && p.row < this.rows() ? ` · row ${hex(Math.max(0, p.row), 2)}` : ''}`);
    }
    this.draw();
  }

  gridDown(e) {
    const app = this.app;
    const p = this.at(e, this.canvas);
    if (p.note < 0 || p.note >= NOTE_COUNT) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // The keyboard column plays the key.
    if (p.x < KEYS) {
      this.drag = { kind: 'key', recorded: true };
      this.preview(p.note, EMPTY);
      return;
    }
    if (p.row < 0 || p.row >= this.rows()) return;
    const cells = this.cells();
    const found = noteAt(this.notes(), p.row, p.note);
    if (e.button === 2) {
      if (found) this.deleteNote(found.row);
      return;
    }
    if (e.button !== 0) return;
    const base = structuredClone(cells);
    if (found) {
      const edge = this.rowX(found.row + found.len) - p.x < EDGE && found.len * this.rowW > EDGE * 2;
      this.drag = { kind: edge ? 'resize' : 'move', base, row: found.row, grab: p.row - found.row, at: `${found.row}:${found.note}`, recorded: false };
      this.selected = found.row;
      app.row = found.row;
      this.preview(found.note, found.inst);
      app.render();
      return;
    }
    this.drag = { kind: 'resize', base: null, row: p.row, recorded: false, at: '' };
    this.touch();
    addNote(cells, this.rows(), p.row, p.note, this.length, app.song.instruments.length ? app.inst : EMPTY);
    // Dragging on resizes the new note from what is on the track now.
    this.drag.base = structuredClone(cells);
    this.selected = p.row;
    app.row = p.row;
    this.preview(p.note, EMPTY);
    app.changed();
  }

  dragMove(e) {
    const d = this.drag;
    if (d.kind === 'key') return;
    if (d.kind === 'vol' || d.kind === 'point') {
      this.laneMove(e);
      return;
    }
    const app = this.app;
    const rows = this.rows();
    const p = this.at(e, this.canvas);
    const cells = this.cells();
    const restore = () => d.base.forEach((cell, r) => { cells[r] = cell.slice(); });
    if (d.kind === 'move') {
      const row = clamp(p.row - d.grab, 0, rows - 1);
      const note = clamp(p.note, 0, NOTE_COUNT - 1);
      const at = `${row}:${note}`;
      if (at === d.at) return;
      if (note !== Number(d.at.split(':')[1])) this.preview(note, d.base[d.row][INST]);
      d.at = at;
      this.touch();
      restore();
      this.selected = moveNote(cells, rows, d.row, row, note);
      app.row = this.selected;
    } else {
      const len = Math.max(1, p.row - d.row + 1);
      if (len === d.len) return;
      d.len = len;
      this.touch();
      restore();
      this.length = resizeNote(cells, rows, d.row, len) || this.length;
      if (LENGTHS.includes(this.length)) this.lengthSelect.value = this.length;
    }
    app.changed();
  }

  dragEnd() {
    this.drag = null;
    this.app.audio.previewOff(this.app.track, 'roll');
    this.app.render();
  }

  // --- lane ---

  laneValue(y, h) {
    return clamp(1 - (y - LANE_PAD) / (h - LANE_PAD * 2), 0, 1);
  }

  laneDown(e) {
    const p = this.at(e, this.laneCanvas);
    if (p.x < KEYS) return;
    e.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const env = this.envelope();
    if (!env) {
      if (e.button !== 0) return;
      this.drag = { kind: 'vol', recorded: false };
      this.laneMove(e);
      return;
    }
    const hit = env.points.findIndex(([row, v]) => Math.abs(this.rowX(row) - p.x) <= POINT
      && Math.abs(LANE_PAD + (1 - v) * (p.h - LANE_PAD * 2) - p.y) <= POINT);
    if (e.button === 2) {
      if (hit < 0) return;
      this.app.record();
      env.points.splice(hit, 1);
      this.app.changed();
      return;
    }
    if (e.button !== 0) return;
    // The other points stay put while this one moves.
    const base = env.points.filter((_, i) => i !== hit).map((pt) => pt.slice());
    this.drag = { kind: 'point', base, recorded: false };
    this.laneMove(e);
  }

  laneMove(e) {
    const app = this.app;
    const p = this.at(e, this.laneCanvas);
    const v = this.laneValue(p.y, p.h);
    const row = clamp(Math.round((p.x - KEYS + this.scrollX) / this.rowW), 0, this.rows() - 1);
    if (this.drag.kind === 'vol') {
      const cell = clamp(p.row, 0, this.rows() - 1);
      const n = this.notes().find((x) => cell >= x.row && cell < x.row + x.len);
      if (!n) return;
      const vol = Math.round(v * MAX_VOLUME);
      if (this.cells()[n.row][VOL] === vol) return;
      this.touch();
      this.cells()[n.row][VOL] = vol;
      this.laneInfo.textContent = `${noteName(n.note)} at row ${hex(n.row, 2)}: volume ${hex(vol, 2)}`;
    } else {
      const env = this.envelope();
      if (!env) return;
      this.touch();
      env.points = this.drag.base.map((pt) => pt.slice());
      setPoint(env, row, v);
      this.laneInfo.textContent = `${env.name}: ${envelopeScale(env, v)} at row ${hex(row, 2)}`;
    }
    app.changed();
  }

  // --- drawing ---

  draw() {
    if (!this.visible || !this.app.song) return;
    const app = this.app;
    const rows = this.rows();
    const { ctx, w, h } = fit(this.canvas);
    if (this.scrollY < 0) this.centre();
    this.layout(w);
    this.scrollY = clamp(this.scrollY, 0, Math.max(0, NOTE_COUNT * NOTE_H - h));
    const pos = app.playPos;
    const playRow = pos && pos.pattern === app.patternIndex ? pos.row : -1;
    // Keep the play head in sight.
    if (playRow >= 0 && app.follow && !this.drag) {
      const x = this.rowX(playRow);
      if (x < KEYS || x > w - this.rowW) this.scrollX = clamp(playRow * this.rowW - (w - KEYS) / 4, 0, Math.max(0, rows * this.rowW - (w - KEYS)));
    }

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    const top = clamp(NOTE_COUNT - 1 - Math.floor(this.scrollY / NOTE_H), 0, NOTE_COUNT - 1);
    const bottom = clamp(NOTE_COUNT - 1 - Math.floor((this.scrollY + h) / NOTE_H), 0, NOTE_COUNT - 1);
    const right = Math.min(w, this.rowX(rows));
    for (let n = top; n >= bottom; n--) {
      const y = this.noteY(n);
      if (BLACK[n % 12]) {
        ctx.fillStyle = C.black;
        ctx.fillRect(KEYS, y, right - KEYS, NOTE_H);
      }
      if (n % 12 === 0) {
        ctx.fillStyle = C.octave;
        ctx.fillRect(KEYS, y + NOTE_H - 1, right - KEYS, 1);
      }
    }
    this.columns(ctx, rows, h);

    // The other tracks, faint, to write against them.
    ctx.fillStyle = C.ghost;
    app.pattern.tracks.forEach((cells, t) => {
      if (t === app.track) return;
      for (const n of trackNotes(cells, rows)) {
        ctx.fillRect(this.rowX(n.row) + 1, this.noteY(n.note) + 3, n.len * this.rowW - 2, NOTE_H - 6);
      }
    });

    ctx.font = '10px "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.textBaseline = 'middle';
    for (const n of this.notes()) {
      const x = this.rowX(n.row);
      const y = this.noteY(n.note);
      const width = n.len * this.rowW;
      ctx.fillStyle = n.row === this.selected ? C.noteOn : C.note;
      ctx.globalAlpha = n.vol === EMPTY ? 1 : 0.45 + 0.55 * (n.vol / MAX_VOLUME);
      ctx.fillRect(x + 1, y + 1, width - 2, NOTE_H - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = C.noteEdge;
      ctx.fillRect(x + width - 3, y + 3, 1, NOTE_H - 6);
      if (width > 34) {
        ctx.fillStyle = C.noteText;
        ctx.fillText(noteName(n.note), x + 4, y + NOTE_H / 2 + 0.5);
      }
    }

    this.heads(ctx, h, playRow);

    // Keyboard column.
    for (let n = top; n >= bottom; n--) {
      const y = this.noteY(n);
      const hot = this.hover && this.hover.note === n;
      ctx.fillStyle = hot ? C.keyHover : BLACK[n % 12] ? C.blackKey : C.white;
      ctx.fillRect(0, y, BLACK[n % 12] && !hot ? KEYS * 0.62 : KEYS - 1, NOTE_H - 1);
      if (BLACK[n % 12] && !hot) {
        ctx.fillStyle = C.white;
        ctx.fillRect(KEYS * 0.62, y, KEYS * 0.38 - 1, NOTE_H);
      }
      if (n % 12 === 0 || hot) {
        ctx.fillStyle = C.keyText;
        ctx.fillText(noteName(n), KEYS - 26, y + NOTE_H / 2 + 0.5);
      }
    }
    this.drawLane(playRow);
  }

  columns(ctx, rows, h) {
    for (let r = 0; r <= rows; r++) {
      const x = Math.round(this.rowX(r));
      if (x < KEYS) continue;
      ctx.fillStyle = r % 16 === 0 || r === rows ? C.bar : r % 4 === 0 ? C.beat : C.line;
      ctx.fillRect(x, 0, 1, h);
    }
  }

  heads(ctx, h, playRow) {
    const x = this.rowX(this.app.row);
    if (x >= KEYS) {
      ctx.fillStyle = C.cursor;
      ctx.fillRect(x, 0, this.rowW, h);
    }
    if (playRow >= 0 && this.rowX(playRow) >= KEYS) {
      ctx.fillStyle = C.play;
      ctx.fillRect(this.rowX(playRow), 0, 2, h);
    }
  }

  drawLane(playRow) {
    const rows = this.rows();
    const { ctx, w, h } = fit(this.laneCanvas);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);
    this.columns(ctx, rows, h);
    const span = h - LANE_PAD * 2;
    const y = (v) => LANE_PAD + (1 - v) * span;
    const env = this.envelope();
    ctx.font = '10px "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.text;
    if (!env) {
      ctx.fillText('40', 6, y(1));
      ctx.fillText('00', 6, y(0));
      for (const n of this.notes()) {
        const v = n.vol === EMPTY ? 1 : n.vol / MAX_VOLUME;
        ctx.fillStyle = n.vol === EMPTY ? C.volDefault : C.vol;
        ctx.fillRect(this.rowX(n.row) + 1, y(v), Math.max(3, Math.min(this.rowW, 10) - 2), h - LANE_PAD - y(v));
      }
    } else {
      ctx.fillText(String(env.max), 6, y(1));
      ctx.fillText(String(env.min), 6, y(0));
      if (env.points.length) {
        ctx.beginPath();
        const step = env.curve === 'step';
        for (let r = 0; r <= rows; r += step ? 1 : 0.5) {
          const v = envelopeAt(env, step ? Math.min(r, rows - 0.001) : r);
          if (r === 0) ctx.moveTo(this.rowX(0), y(v));
          else if (step) {
            ctx.lineTo(this.rowX(r), y(envelopeAt(env, r - 0.001)));
            if (r < rows) ctx.lineTo(this.rowX(r), y(v));
          } else ctx.lineTo(this.rowX(r), y(v));
        }
        ctx.strokeStyle = C.env;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.lineTo(this.rowX(rows), y(0));
        ctx.lineTo(this.rowX(0), y(0));
        ctx.fillStyle = C.envFill;
        ctx.fill();
        ctx.fillStyle = C.point;
        for (const [row, v] of env.points) ctx.fillRect(this.rowX(row) - 3, y(v) - 3, 7, 7);
      }
    }
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, 4, h);
    this.heads(ctx, h, playRow);
  }
}
