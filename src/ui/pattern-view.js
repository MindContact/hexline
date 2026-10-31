// The pattern editor, drawn on a canvas: one column per track, the edit row
// fixed in the middle and the pattern scrolling under it, FastTracker style.
// Drawing only; keys and edits live in app.js and keyboard.js.

import { NOTE, INST, VOL, FX, PARAM, EMPTY, noteName, hex, fxChar } from '../engine/song.js';

// Character offset of each cursor column inside 'C-4 01 40 A0F'.
export const COLUMN_CHARS = [[0, 3], [4, 1], [5, 1], [7, 1], [8, 1], [10, 1], [11, 1], [12, 1]];
export const COLUMN_COUNT = COLUMN_CHARS.length;

const CELL_CHARS = 13;
const TRACK_CHARS = 15;
const ROWNUM_CHARS = 4;
const NAME_HEIGHT = 22;
const SCOPE_HEIGHT = 38;
const HEADER = NAME_HEIGHT + SCOPE_HEIGHT + 3;
// Samples drawn per scope, out of the SCOPE_SIZE the engine sends.
const SCOPE_SPAN = 512;

const C = {
  bg: '#0d1117',
  bgBeat: '#141b24',
  bgBar: '#1a2330',
  edit: '#203047',
  editRec: '#3a1e2a',
  play: '#1e3a2a',
  sep: '#253040',
  rownum: '#5b6b80',
  rownumBar: '#9fb3c8',
  dim: '#2f3b4a',
  note: '#e6edf3',
  inst: '#79c0ff',
  vol: '#7ee787',
  fx: '#ffa657',
  param: '#f2cc60',
  cursor: '#f0f6fc',
  cursorText: '#0d1117',
  header: '#161d27',
  headerText: '#c9d1d9',
  muted: '#6e3a3a',
  scope: '#79c0ff',
  scopeMuted: '#3a4656',
  scopeBg: '#0a0e14',
  vu: ['#3fb950', '#d29922', '#f85149'],
};

export class PatternView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.font = '14px "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace';
    this.rowHeight = 18;
    this.firstTrack = 0;
    this.scopes = null;
    this.vu = [];
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(100, rect.width);
    this.height = Math.max(100, rect.height);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.font = this.font;
    this.charWidth = this.ctx.measureText('0').width;
  }

  get trackWidth() { return TRACK_CHARS * this.charWidth; }
  get gridLeft() { return ROWNUM_CHARS * this.charWidth; }
  get visibleTracks() { return Math.max(1, Math.floor((this.width - this.gridLeft) / this.trackWidth)); }
  get centerY() {
    const rows = Math.floor((this.height - HEADER) / this.rowHeight);
    return HEADER + Math.floor(rows / 2) * this.rowHeight;
  }

  // Keeps the cursor track on screen.
  scrollTo(track, trackCount) {
    const n = this.visibleTracks;
    if (track < this.firstTrack) this.firstTrack = track;
    if (track >= this.firstTrack + n) this.firstTrack = track - n + 1;
    this.firstTrack = Math.max(0, Math.min(this.firstTrack, Math.max(0, trackCount - n)));
  }

  // Screen position to { track, row, col } or { header: track }; null outside.
  hit(x, y, view) {
    const t = this.firstTrack + Math.floor((x - this.gridLeft) / this.trackWidth);
    if (x < this.gridLeft || t >= view.song.tracks.length) return null;
    if (y < HEADER) return { header: t };
    const row = view.row + Math.floor((y - this.centerY) / this.rowHeight);
    const ch = (x - this.gridLeft - (t - this.firstTrack) * this.trackWidth) / this.charWidth - 1;
    let col = 0;
    COLUMN_CHARS.forEach(([start], i) => { if (ch >= start - 0.5) col = i; });
    return { track: t, row, col };
  }

  // Latest scope data from the engine: { tracks, data } (see worklet.js).
  setScopes(scopes) {
    this.scopes = scopes;
  }

  // view: { song, pattern, row, track, col, editMode, playRow, muted, selection }
  draw(view) {
    const { ctx, charWidth: cw, rowHeight: rh } = this;
    const { song } = view;
    const pattern = song.patterns[view.pattern];
    this.scrollTo(view.track, song.tracks.length);
    const tracks = Math.min(this.visibleTracks, song.tracks.length - this.firstTrack);
    const right = this.gridLeft + tracks * this.trackWidth;

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textBaseline = 'middle';

    const cy = this.centerY;
    const above = Math.ceil((cy - HEADER) / rh);
    const below = Math.ceil((this.height - cy) / rh);
    const sel = view.selection;
    for (let i = -above; i < below; i++) {
      const row = view.row + i;
      if (row < 0 || row >= pattern.rows) continue;
      const y = cy + i * rh;
      let bg = row % 16 === 0 ? C.bgBar : row % 4 === 0 ? C.bgBeat : null;
      if (row === view.playRow) bg = C.play;
      if (i === 0) bg = view.editMode ? C.editRec : C.edit;
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, y, right, rh);
      }
      ctx.fillStyle = row % 4 === 0 ? C.rownumBar : C.rownum;
      ctx.fillText(hex(row, 2), cw * 0.5, y + rh / 2);
      for (let k = 0; k < tracks; k++) {
        const t = this.firstTrack + k;
        const x = this.gridLeft + k * this.trackWidth + cw;
        if (sel && t >= sel.t0 && t <= sel.t1 && row >= sel.r0 && row <= sel.r1) {
          ctx.fillStyle = 'rgba(121,192,255,0.18)';
          ctx.fillRect(x - cw, y, this.trackWidth, rh);
        }
        this.drawCell(pattern.tracks[t][row], x, y + rh / 2, view.muted[t]);
      }
    }

    // Cursor.
    const ck = view.track - this.firstTrack;
    const [start, len] = COLUMN_CHARS[view.col];
    const cx = this.gridLeft + ck * this.trackWidth + cw + start * cw;
    ctx.strokeStyle = C.cursor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 1, cy + 1, len * cw + 2, rh - 2);

    // Track separators and headers.
    ctx.fillStyle = C.sep;
    for (let k = 0; k <= tracks; k++) ctx.fillRect(this.gridLeft + k * this.trackWidth - 1, HEADER, 1, this.height);
    ctx.fillStyle = C.header;
    ctx.fillRect(0, 0, this.width, HEADER - 2);
    for (let k = 0; k < tracks; k++) {
      const t = this.firstTrack + k;
      const x = this.gridLeft + k * this.trackWidth;
      if (view.muted[t]) {
        ctx.fillStyle = C.muted;
        ctx.fillRect(x, 0, this.trackWidth - 1, NAME_HEIGHT);
      }
      ctx.fillStyle = t === view.track ? C.cursor : C.headerText;
      const name = `${hex(t + 1, 2)} ${song.tracks[t].name}`.slice(0, TRACK_CHARS - 1);
      ctx.fillText(name, x + cw * 0.5, NAME_HEIGHT / 2);
      this.drawScope(t, x + 2, NAME_HEIGHT, this.trackWidth - 5, SCOPE_HEIGHT, view.muted[t]);
    }
    if (this.firstTrack > 0 || this.firstTrack + tracks < song.tracks.length) {
      ctx.fillStyle = C.rownumBar;
      ctx.fillText(`${this.firstTrack > 0 ? '◀' : ' '}${this.firstTrack + tracks < song.tracks.length ? '▶' : ''}`, 2, NAME_HEIGHT / 2);
    }
  }

  // One track's oscilloscope, started on a rising zero crossing so a steady
  // note stands still, with a peak meter along its left edge.
  drawScope(t, x, y, w, h, muted) {
    const { ctx } = this;
    ctx.fillStyle = C.scopeBg;
    ctx.fillRect(x, y, w, h);
    const sc = this.scopes;
    if (!sc || t >= sc.tracks) return;
    const size = sc.data.length / sc.tracks;
    const d = sc.data.subarray(t * size, (t + 1) * size);
    let start = 0;
    for (let i = 1; i < size - SCOPE_SPAN; i++) {
      if (d[i - 1] <= 0 && d[i] > 0) { start = i; break; }
    }
    let peak = 0;
    for (let i = size - SCOPE_SPAN; i < size; i++) peak = Math.max(peak, Math.abs(d[i]));
    this.vu[t] = Math.max(peak, (this.vu[t] || 0) * 0.85);

    const meter = 4;
    const level = Math.min(1, this.vu[t] * 2);
    ctx.fillStyle = C.vu[level > 0.9 ? 2 : level > 0.6 ? 1 : 0];
    ctx.fillRect(x, y + h * (1 - level), meter, h * level);

    const sx = x + meter + 2;
    const sw = w - meter - 2;
    const mid = y + h / 2;
    const gain = (h / 2 - 1) * 2;
    ctx.strokeStyle = muted ? C.scopeMuted : C.scope;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let px = 0; px <= sw; px++) {
      const v = d[start + Math.floor((px / sw) * (SCOPE_SPAN - 1))];
      const py = mid - Math.max(-1, Math.min(1, v * 2)) * (gain / 2);
      if (px === 0) ctx.moveTo(sx + px, py);
      else ctx.lineTo(sx + px, py);
    }
    ctx.stroke();
  }

  drawCell(cell, x, y, muted) {
    const { ctx, charWidth: cw } = this;
    const field = (text, offset, color, empty) => {
      ctx.fillStyle = empty ? C.dim : color;
      ctx.fillText(text, x + offset * cw, y);
    };
    ctx.globalAlpha = muted ? 0.4 : 1;
    field(noteName(cell[NOTE]), 0, C.note, cell[NOTE] === EMPTY);
    field(hex(cell[INST], 2), 4, C.inst, cell[INST] === EMPTY);
    field(hex(cell[VOL], 2), 7, C.vol, cell[VOL] === EMPTY);
    field(fxChar(cell[FX]), 10, C.fx, cell[FX] === EMPTY);
    field(hex(cell[PARAM], 2), 11, C.param, cell[PARAM] === EMPTY);
    ctx.globalAlpha = 1;
  }
}
