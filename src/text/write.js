// The other way of parse.js: a song as text in the pattern language, laid
// out the way one would write it (bars, aligned columns, the coarsest step
// that fits). applyText(song, songToText(song)) gives the same patterns.

import { NOTE, INST, VOL, FX, PARAM, EMPTY, NOTE_OFF, noteName, hex, isEmptyCell } from '../engine/song.js';
import { getDevice } from '../devices/index.js';

const CHORD_FX = parseInt('H', 36);
const BAR_ROWS = 16;
const BARS_PER_LINE = 4;
const LINE_WIDTH = 110;
const MAX_COLUMN = 6;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const simple = (name) => /^[A-Za-z_][\w-]*$/.test(name);
const unique = (list, name) => list.filter((x) => (x.name || '').toLowerCase() === name.toLowerCase()).length === 1;

// How the text names instrument n (from 1): its name if that is enough to
// find it again, else its hex number.
export function instrumentRef(song, n) {
  const name = (song.instruments[n - 1] || {}).name || '';
  // A name that reads as a hex number would be taken for one only if no
  // instrument had it, so it is safe; quotes cannot be escaped.
  if (name && unique(song.instruments, name) && !name.includes('"')) return simple(name) ? name : `"${name}"`;
  return hex(n, 2);
}

export function trackRef(song, t) {
  const name = song.tracks[t].name || '';
  if (!name || /^Track \d+$/.test(name) || /^\d+$/.test(name) || name.includes('"') || !unique(song.tracks, name)) return String(t + 1);
  return simple(name) ? name : `"${name}"`;
}

const plainNote = (n) => noteName(n).replace('-', '');

function cellToken(song, cell, sticky) {
  let head = '.';
  let fx = cell[FX];
  if (cell[NOTE] === NOTE_OFF) head = '-';
  else if (cell[NOTE] !== EMPTY) {
    head = plainNote(cell[NOTE]);
    const inst = cell[INST] !== EMPTY ? cell[INST] : sticky;
    const ins = song.instruments[inst - 1];
    // Hxy on a device that plays chords reads better as the chord.
    if (fx === CHORD_FX && cell[PARAM] > 0 && ins && (getDevice(ins.device).commands || {}).H) {
      const x = cell[PARAM] >> 4;
      const y = cell[PARAM] & 15;
      const notes = [cell[NOTE] + x, cell[NOTE] + y].filter((n, k) => (k ? y : x) > 0);
      if (x > 0 && notes.every((n) => n < 96)) {
        head += notes.map((n) => `+${plainNote(n)}`).join('');
        fx = EMPTY;
      }
    }
  }
  let out = head;
  // An instrument with no note has nowhere else to go.
  if (cell[NOTE] === EMPTY && cell[INST] !== EMPTY) out += `@${instrumentRef(song, cell[INST])}`;
  if (cell[VOL] !== EMPTY) out += `:${hex(cell[VOL], 2)}`;
  if (fx !== EMPTY) out += `!${fx.toString(36).toUpperCase()}${hex(cell[PARAM] === EMPTY ? 0 : cell[PARAM], 2)}`;
  return out;
}

function patternLines(song, pattern, index) {
  // The coarsest step that still lands on every cell in use.
  let g = 0;
  let any = false;
  for (const track of pattern.tracks) {
    track.forEach((cell, r) => {
      if (!isEmptyCell(cell)) { g = gcd(g, r); any = true; }
    });
  }
  let step = g || (any ? BAR_ROWS : 1);
  while (step > BAR_ROWS) step = step % 2 ? 1 : step / 2;
  const perBar = BAR_ROWS % step ? 0 : BAR_ROWS / step;

  const lines = [`pattern ${hex(index, 2)} rows ${pattern.rows}${step > 1 ? ` step ${step}` : ''}`];
  const refs = song.tracks.map((_, t) => trackRef(song, t));
  const refWidth = Math.max(...refs.map((r) => r.length));
  const rows = [];
  pattern.tracks.forEach((track, t) => {
    let last = -1;
    track.forEach((cell, r) => { if (!isEmptyCell(cell)) last = r; });
    if (last < 0) return;
    // Tokens, with the instrument changes that go in front of them.
    let sticky = -1;
    let width = 1;
    const tokens = [];
    for (let r = 0; r <= last; r += step) {
      const cell = track[r];
      let before = '';
      const note = cell[NOTE] !== EMPTY && cell[NOTE] !== NOTE_OFF;
      if (note) {
        const inst = cell[INST] === EMPTY ? 0 : cell[INST];
        if (inst !== sticky && (inst > 0 || sticky > 0)) before = inst > 0 ? `@${instrumentRef(song, inst)}` : '@.';
        sticky = inst;
      }
      const text = cellToken(song, cell, sticky);
      width = Math.max(width, text.length);
      tokens.push({ before, text, note });
    }
    // Columns are aligned while the tokens are short; a track with chords
    // or effects would be mostly padding, so it is written as it comes.
    const mean = Math.ceil(tokens.reduce((sum, tok) => sum + tok.text.length, 0) / tokens.length);
    rows.push({ t, tokens, width: width <= MAX_COLUMN ? width : 1, room: width <= MAX_COLUMN ? width : mean });
  });
  for (const { t, tokens, width, room } of rows) {
    // As many bars on a line as fit a readable width; each track has the
    // column width its own tokens need.
    const perLine = perBar
      ? perBar * Math.max(1, Math.min(BARS_PER_LINE, Math.floor(LINE_WIDTH / (perBar * (room + 1) + 2))))
      : Math.max(4, Math.floor(LINE_WIDTH / (room + 1)));
    for (let from = 0; from < tokens.length; from += perLine) {
      const slice = tokens.slice(from, from + perLine);
      const parts = [];
      // The instrument of the line's first note opens the line, so the
      // columns stay aligned.
      const firstNote = slice.find((tok) => tok.note);
      const lead = firstNote && firstNote.before;
      if (lead) parts.push(lead);
      slice.forEach((tok, k) => {
        if (perBar && k % perBar === 0) parts.push('|');
        if (tok.before && tok !== firstNote) parts.push(tok.before);
        parts.push(tok.text.padEnd(width));
      });
      // Only a whole bar is closed: a short last one is not a mistake.
      if (perBar && slice.length % perBar === 0) parts.push('|');
      lines.push(`  ${refs[t].padEnd(refWidth)}  ${parts.join(' ').trimEnd()}`);
    }
  }
  return lines;
}

export function songToText(song) {
  const quote = (s) => `"${String(s || '').replace(/"/g, "'")}"`;
  const lines = [
    `song ${quote(song.title)}${song.author ? ` by ${quote(song.author)}` : ''}`,
    `tempo ${song.bpm} speed ${song.speed}`,
    `order ${song.orders.map((p) => hex(p, 2)).join(' ')}${song.restart ? ` restart ${hex(song.restart, 2)}` : ''}`,
  ];
  song.patterns.forEach((pattern, i) => {
    lines.push('', ...patternLines(song, pattern, i));
  });
  return `${lines.join('\n')}\n`;
}
