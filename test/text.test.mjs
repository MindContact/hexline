// The pattern language of the text view: what the text means, what it
// refuses, and that a song written as text reads back the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSong, migrateSong, NOTE, INST, VOL, FX, PARAM, EMPTY, NOTE_OFF } from '../src/engine/song.js';
import { createInstrument } from '../src/devices/index.js';
import { DEMOS } from '../src/demos/index.js';
import { applyText, parseText, noteNumber } from '../src/text/parse.js';
import { songToText } from '../src/text/write.js';
import { scanLine, tokenKind, commentStart } from '../src/text/scan.js';
import { KEYWORDS, REFERENCE, keyword } from '../src/text/reference.js';
import { describeAt } from '../src/text/describe.js';

function song() {
  const s = createSong(3);
  s.tracks[0].name = 'Bass';
  s.tracks[1].name = 'Lead line';
  s.instruments = [
    { ...createInstrument('sid', 'Bass') },
    { ...createInstrument('pad', 'Warm pad') },
    { ...createInstrument('ottomila', 'Saw') },
    { ...createInstrument('sid', 'Bass') },
  ];
  return s;
}

const errors = (text, s = song()) => applyText(s, text).diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);
const cells = (text, track = 0, pattern = 0) => applyText(song(), text).song.patterns[pattern].tracks[track];

test('notes, dots, note off, volume, effect, step and bars', () => {
  const t = cells('pattern 00 step 2\n  1 @01 | C4 . D#4:20 - | Db4!P80 .!A0F /4 C-5 C4');
  assert.deepEqual(t[0], [48, 1, EMPTY, EMPTY, EMPTY]);
  assert.deepEqual(t[2], [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
  assert.deepEqual(t[4], [51, 1, 0x20, EMPTY, EMPTY]);
  assert.equal(t[6][NOTE], NOTE_OFF);
  assert.deepEqual(t[8], [49, 1, EMPTY, parseInt('P', 36), 0x80]);
  assert.deepEqual(t[10], [EMPTY, EMPTY, EMPTY, 10, 0x0f]);
  assert.equal(t[12][NOTE], 60);
  assert.equal(t[16][NOTE], 48);
  // Left out, the pattern is as long as its longest track.
  assert.equal(t.length, 20);
  assert.equal(noteNumber('C4'), 48);
  assert.equal(noteNumber('B7'), 95);
  assert.equal(noteNumber('C8'), -1);
});

test('instruments by name, by quoted name, by number, for one note, and none', () => {
  const t = cells('pattern 00\n  1 @"Warm pad" C4 @Saw D4 E4@02 F4 @04 G4 @. A4 .@Saw');
  assert.deepEqual([t[0], t[1], t[2], t[3], t[4], t[5]].map((c) => c[INST]), [2, 3, 2, 3, 4, EMPTY]);
  assert.deepEqual(t[6], [EMPTY, 3, EMPTY, EMPTY, EMPTY]);
});

test('tracks by number, by name and by quoted name; lines of one track continue', () => {
  const r = applyText(song(), 'pattern 00 rows 8\n  Bass @01 C4 D4\n  "Lead line" @01 E4\n  3 @01 G4\n  bass E4 F4');
  const p = r.song.patterns[0];
  assert.deepEqual(p.tracks[0].slice(0, 4).map((c) => c[NOTE]), [48, 50, 52, 53]);
  assert.equal(p.tracks[1][0][NOTE], 52);
  assert.equal(p.tracks[2][0][NOTE], 55);
  assert.equal(p.rows, 8);
});

test('a chord becomes the H command, where the device has it', () => {
  const t = cells('pattern 00\n  1 @"Warm pad" A3+C4+E4 @Saw C4+G4');
  assert.deepEqual(t[0], [45, 2, EMPTY, parseInt('H', 36), 0x37]);
  assert.deepEqual(t[1], [48, 3, EMPTY, parseInt('H', 36), 0x70]);
  assert.match(errors('pattern 00\n  1 @01 A3+C4+E4')[0], /does not play chords/);
  assert.match(errors('pattern 00\n  1 A3+C4')[0], /needs an instrument/);
  assert.match(errors('pattern 00\n  1 @Saw C4+E4!A01')[0], /cannot carry another effect/);
  assert.match(errors('pattern 00\n  1 @Saw C4+E6')[0], /15 semitones/);
});

test('brackets repeat, also nested', () => {
  const t = cells('pattern 00\n  1 @01 (C4 (D4)*2 .)*2 E4');
  assert.deepEqual(t.map((c) => c[NOTE]), [48, 50, 50, EMPTY, 48, 50, 50, EMPTY, 52]);
  assert.match(errors('pattern 00\n  1 @01 (C4 D4')[0], /never closed/);
  assert.match(errors('pattern 00\n  1 @01 C4 )')[0], /closes nothing/);
});

test('song, tempo, order and restart; what the text leaves out stays', () => {
  const s = song();
  s.patterns.push(structuredClone(s.patterns[0]));
  s.patterns[1].tracks[0][3][NOTE] = 40;
  const r = applyText(s, 'brano "Notte" di "Io"\ntempo 140 velocita 4\nordine 00 01 01 riparti 01\n// nothing about pattern 01\nmotivo 00 righe 4 passo 2\n  1 @01 C4 D4 # two notes');
  assert.deepEqual([r.song.title, r.song.author, r.song.bpm, r.song.speed], ['Notte', 'Io', 140, 4]);
  assert.deepEqual(r.song.orders, [0, 1, 1]);
  assert.equal(r.song.restart, 1);
  assert.equal(r.song.patterns[0].rows, 4);
  assert.equal(r.song.patterns[0].tracks[0][2][NOTE], 50);
  assert.equal(r.song.patterns[1].tracks[0][3][NOTE], 40, 'pattern 01 untouched');
  assert.equal(s.title, 'Untitled', 'the song given is not changed');
  const only = applyText(s, 'tempo 90');
  assert.equal(only.song.bpm, 90);
  assert.equal(only.song.speed, s.speed);
});

test('a new pattern number makes the pattern; a pattern replaces all its tracks', () => {
  const s = song();
  s.patterns[0].tracks[2][5][NOTE] = 30;
  const r = applyText(s, 'pattern 00 rows 16\n  1 @01 C4\npattern 02\n  2 @01 E4 .');
  assert.equal(r.song.patterns.length, 3);
  assert.equal(r.song.patterns[2].rows, 2);
  assert.equal(r.song.patterns[0].tracks[2][5][NOTE], EMPTY, 'tracks the text does not write are empty');
  assert.equal(r.song.patterns[0].tracks.length, 3);
});

test('errors say where and why, and nothing is applied', () => {
  const s = song();
  const r = applyText(s, 'tempo 999\npattern 00 rows 4\n  9 C4\n  1 @nope C4 H9 C4:99\n  1 @01 C4 C4 C4 C4\nfoo\norder 00 07\npattern 00');
  assert.equal(r.song, null);
  const at = (re) => r.diagnostics.find((d) => re.test(d.message));
  assert.equal(at(/tempo.*32 to 255/).line, 0);
  assert.equal(at(/track 9: the song has 3 tracks/).line, 2);
  assert.deepEqual([at(/instrument nope/).line, at(/instrument nope/).start], [3, 4]);
  assert.ok(at(/"H9" is not a note/));
  assert.ok(at(/volume 99/));
  assert.ok(at(/this track is 6 rows long, the pattern 4/));
  assert.ok(at(/"foo" is not a keyword/) || at(/track foo/));
  assert.ok(at(/there is no pattern 07/));
  assert.ok(at(/already written above/));
  assert.match(errors('  1 C4')[0], /needs a pattern line above/);
});

test('a bar unlike the others is flagged and still applied', () => {
  const r = applyText(song(), 'pattern 00\n  1 @01 | C4 . . . | D4 . . | E4 . . . |');
  assert.ok(r.song);
  assert.equal(r.diagnostics.length, 1);
  assert.equal(r.diagnostics[0].severity, 'warning');
  assert.match(r.diagnostics[0].message, /3 rows long, the others on the line 4/);
});

test('scanner: comments, quoted names, token kinds', () => {
  assert.equal(commentStart('  1 C#4 # sharp'), 8);
  assert.equal(commentStart('  1 C#4 "a # b" // x'), 16);
  assert.equal(commentStart('  1 C#4'), -1);
  assert.deepEqual(scanLine('  "Lead line" @"Warm pad" (C4 .)*2 |').tokens.map((t) => t.text), ['"Lead line"', '@"Warm pad"', '(', 'C4', '.', ')*2', '|']);
  assert.deepEqual(['C#4:20', '.', '-', '@Bass', '/4', '|', ')*3', '0A', 'what'].map(tokenKind), ['note', 'rest', 'off', 'instrument', 'step', 'bar', 'group', 'number', 'word']);
});

test('written as text and read back, every demo song is the same song', () => {
  for (const demo of DEMOS) {
    const s = migrateSong(JSON.parse(JSON.stringify(demo.build())));
    const text = songToText(s);
    const r = applyText(s, text);
    assert.deepEqual(r.diagnostics, [], demo.id);
    assert.deepEqual(r.song, s, demo.id);
    assert.equal(songToText(r.song), text, `${demo.id}: writing is stable`);
  }
});

test('names that cannot be told apart are written as numbers', () => {
  const s = song();
  s.tracks[2].name = 'Bass';
  s.patterns[0].tracks[0][0] = [48, 1, EMPTY, EMPTY, EMPTY];
  s.patterns[0].tracks[2][4] = [50, 4, 0x10, EMPTY, EMPTY];
  s.patterns[0].tracks[1][8] = [52, 2, EMPTY, EMPTY, EMPTY];
  const text = songToText(s);
  assert.match(text, /^ {2}1 +@01 /m);
  assert.match(text, /^ {2}3 +@04 /m);
  assert.match(text, /^ {2}"Lead line" +@"Warm pad" /m);
  assert.deepEqual(applyText(s, text).song.patterns, s.patterns);
  assert.equal(parseText(text, s).diagnostics.length, 0);
});

test('every keyword is in the reference and in docs/text.md, with its Italian twin', () => {
  // In a Markdown table a bar is written \|.
  const doc = readFileSync(new URL('../docs/text.md', import.meta.url), 'utf8').replace(/\\\|/g, '|');
  const documented = new Set(REFERENCE.flatMap((g) => g.entries.flatMap((e) => e.words)));
  for (const [key, words] of Object.entries(KEYWORDS)) {
    assert.ok(documented.has(key), `${key} is in the reference`);
    for (const w of words) {
      assert.equal(keyword(w), key);
      assert.ok(doc.includes(`\`${w}\``), `docs/text.md names ${w}`);
    }
  }
  for (const group of REFERENCE) for (const e of group.entries) assert.ok(doc.includes(e.syntax), `docs/text.md shows: ${e.syntax}`);
});

test('inline help: what is under the caret, in words', () => {
  const s = song();
  const line = '  Bass @"Warm pad" | A3+C4+E4:20 . C4!A0F @Saw D4!H47 - /4 (C4)*2 # hi';
  const at = (needle, plus = 1) => describeAt(line, line.indexOf(needle) + plus, s);
  assert.equal(at('Bass'), 'track 1 · Bass');
  assert.match(at('@"Warm'), /^instrument 02 Warm pad · Pad · for the notes that follow$/);
  assert.match(at('|'), /^bar line/);
  assert.equal(at('A3+'), 'chord A3 C4 E4 · Warm pad (Pad) · volume 20');
  assert.equal(at(' . ', 2), 'nothing on this step');
  assert.match(at('C4!A0F'), /^note C4 · Warm pad \(Pad\) · A0F: volume down 15 per tick$/);
  assert.match(at('D4!H47'), /^note D4 · Saw \(Ottomila\) · H47: Ottomila chord: note \+4 \+7 semitones$/);
  assert.equal(at(' - ', 2), 'note off');
  assert.match(at('/4'), /takes 4 rows/);
  assert.match(at(')*2'), /repeats the group 2 times/);
  assert.equal(at('# hi', 2), 'comment');
  assert.match(describeAt('pattern 00 righe 16', 13, s), /^pattern 00 rows 64 step 4 — Opens a pattern/);
  assert.match(describeAt('tempo 125', 3, s), /^tempo 125 speed 6 — BPM/);
  assert.match(describeAt('  1 @nope C4', 6, s), /no instrument is called nope/);
  assert.equal(describeAt('  1 C4   D4', 8, s), '');
});
