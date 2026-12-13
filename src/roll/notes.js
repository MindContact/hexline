// A track's cells seen as notes with a length, for the piano roll, and the
// edits it makes. A track plays one note at a time: a note lasts until the
// next note, a note off, or the end of the pattern. The edits only touch
// the note, instrument and volume columns; effects stay where they are.
//
// Pure: no DOM, tested in Node.

import { NOTE, INST, VOL, EMPTY, NOTE_OFF } from '../engine/song.js';

const isNote = (cell) => cell[NOTE] !== EMPTY && cell[NOTE] !== NOTE_OFF;

// [{ row, note, len, inst, vol }] in row order.
export function trackNotes(cells, rows = cells.length) {
  const out = [];
  let open = null;
  for (let r = 0; r < rows; r++) {
    const cell = cells[r];
    if (cell[NOTE] === EMPTY) continue;
    if (open) open.len = r - open.row;
    open = null;
    if (cell[NOTE] !== NOTE_OFF) {
      open = { row: r, note: cell[NOTE], len: rows - r, inst: cell[INST], vol: cell[VOL] };
      out.push(open);
    }
  }
  return out;
}

export function noteAt(notes, row, note) {
  return notes.find((n) => n.note === note && row >= n.row && row < n.row + n.len) || null;
}

function clearNote(cell) {
  cell[NOTE] = EMPTY;
  cell[INST] = EMPTY;
  cell[VOL] = EMPTY;
}

// Was a note sounding at `row`, started before it?
function soundingBefore(cells, row) {
  for (let r = row - 1; r >= 0; r--) {
    if (cells[r][NOTE] !== EMPTY) return cells[r][NOTE] !== NOTE_OFF;
  }
  return false;
}

// Row of the next note (not note off) after `row`, or `rows`.
function nextNote(cells, rows, row) {
  for (let r = row + 1; r < rows; r++) if (isNote(cells[r])) return r;
  return rows;
}

// Takes the note starting at `row` away; the note before it does not grow
// into the gap. Returns what was there ({ note, len, inst, vol }) or null.
export function removeNote(cells, rows, row) {
  const found = trackNotes(cells, rows).find((n) => n.row === row);
  if (!found) return null;
  const end = row + found.len;
  if (end < rows && cells[end][NOTE] === NOTE_OFF) cells[end][NOTE] = EMPTY;
  clearNote(cells[row]);
  if (soundingBefore(cells, row)) cells[row][NOTE] = NOTE_OFF;
  return found;
}

// Writes a note of `len` rows at `row`: what it covers is cleared, a note
// off closes it unless another note starts right there. Returns the length
// it got (the pattern may end first).
export function addNote(cells, rows, row, note, len, inst = EMPTY, vol = EMPTY) {
  if (row < 0 || row >= rows) return 0;
  const end = Math.min(rows, row + Math.max(1, len));
  for (let r = row; r < end; r++) {
    if (cells[r][NOTE] === NOTE_OFF) cells[r][NOTE] = EMPTY;
    else if (cells[r][NOTE] !== EMPTY) clearNote(cells[r]);
  }
  cells[row][NOTE] = note;
  cells[row][INST] = inst;
  cells[row][VOL] = vol;
  if (end < rows && cells[end][NOTE] === EMPTY) cells[end][NOTE] = NOTE_OFF;
  return end - row;
}

// Moves the note starting at `row` to another row and pitch, keeping its
// length, instrument and volume. Returns the row it is at, or -1.
export function moveNote(cells, rows, row, toRow, toNote) {
  toRow = Math.max(0, Math.min(rows - 1, toRow));
  const n = removeNote(cells, rows, row);
  if (!n) return -1;
  // The note off that keeps the note before in its place is not needed
  // where the moved note starts anyway.
  addNote(cells, rows, toRow, toNote, n.len, n.inst, n.vol);
  return toRow;
}

// A new length for the note starting at `row`; it stops at the next note.
// Returns the length it got, 0 if there is no note.
export function resizeNote(cells, rows, row, len) {
  const found = trackNotes(cells, rows).find((n) => n.row === row);
  if (!found) return 0;
  const oldEnd = row + found.len;
  if (oldEnd < rows && cells[oldEnd][NOTE] === NOTE_OFF) cells[oldEnd][NOTE] = EMPTY;
  const end = Math.min(nextNote(cells, rows, row), row + Math.max(1, len));
  for (let r = row + 1; r < end; r++) if (cells[r][NOTE] === NOTE_OFF) cells[r][NOTE] = EMPTY;
  if (end < rows && cells[end][NOTE] === EMPTY) cells[end][NOTE] = NOTE_OFF;
  return end - row;
}
