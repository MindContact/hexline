// The piano roll's view of a track (notes with a length) and its edits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCell, cellText, parseNote } from '../src/engine/song.js';
import { trackNotes, noteAt, addNote, removeNote, moveNote, resizeNote } from '../src/roll/notes.js';

const track = (...lines) => lines.map(parseCell);
const text = (cells) => cells.map((c) => cellText(c).replace(/[ .]+$/, '') || '.').join(' | ');
const blank = (n) => Array.from({ length: n }, () => parseCell(''));
const C4 = parseNote('C-4');
const E4 = parseNote('E-4');

test('a note lasts to the next note, a note off, or the end', () => {
  const cells = track('C-4 01', '', 'E-4 01 20', '===', '', 'G-4 02', '', '');
  assert.deepEqual(trackNotes(cells).map((n) => [n.row, n.len, n.inst]), [[0, 2, 1], [2, 1, 1], [5, 3, 2]]);
  const notes = trackNotes(cells);
  assert.equal(noteAt(notes, 1, C4).row, 0);
  assert.equal(noteAt(notes, 3, E4), null);
  assert.equal(trackNotes(cells)[1].vol, 0x20);
});

test('adding a note closes it with a note off and clears what it covers', () => {
  const cells = blank(8);
  assert.equal(addNote(cells, 8, 2, C4, 3, 1), 3);
  assert.equal(text(cells), '. | . | C-4 01 | . | . | === | . | .');
  // Over the tail of another note: that one is cut, mono as a track is.
  addNote(cells, 8, 4, E4, 2, 2);
  assert.equal(text(cells), '. | . | C-4 01 | . | E-4 02 | . | === | .');
  // At the end of the pattern the note is shorter and needs no note off.
  assert.equal(addNote(cells, 8, 7, C4, 4, 1), 1);
  assert.deepEqual(trackNotes(cells).map((n) => [n.row, n.len]), [[2, 2], [4, 2], [7, 1]]);
});

test('removing a note leaves the one before at its length', () => {
  const cells = track('C-4 01', '', 'E-4 01', '', '===', '');
  assert.equal(removeNote(cells, 6, 2).len, 2);
  assert.deepEqual(trackNotes(cells).map((n) => [n.row, n.len]), [[0, 2]]);
  assert.equal(removeNote(cells, 6, 3), null);
  removeNote(cells, 6, 0);
  assert.equal(text(cells), '. | . | . | . | . | .');
});

test('moving keeps length, instrument, volume and the effect column', () => {
  const cells = track('C-4 03 30 A04', '', '===', '', '', '');
  assert.equal(moveNote(cells, 6, 0, 3, E4), 3);
  assert.equal(text(cells), '... .. .. A04 | . | . | E-4 03 30 | . | ===');
  // Past the end it stops at the last row.
  assert.equal(moveNote(cells, 6, 3, 40, E4), 5);
  assert.deepEqual(trackNotes(cells).map((n) => [n.row, n.len, n.vol]), [[5, 1, 0x30]]);
});

test('resizing stops at the next note', () => {
  const cells = track('C-4 01', '===', '', '', 'E-4 01', '');
  assert.equal(resizeNote(cells, 6, 0, 3), 3);
  assert.equal(text(cells), 'C-4 01 | . | . | === | E-4 01 | .');
  assert.equal(resizeNote(cells, 6, 0, 9), 4);
  assert.equal(text(cells), 'C-4 01 | . | . | . | E-4 01 | .');
  assert.equal(resizeNote(cells, 6, 0, 1), 1);
  assert.equal(text(cells), 'C-4 01 | === | . | . | E-4 01 | .');
  assert.equal(resizeNote(cells, 6, 2, 2), 0);
});
