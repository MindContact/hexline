// The pattern language of the text view: its keywords (English and Italian,
// interchangeable) and the reference shown in the help panel. The parser,
// the editor's colouring and completion, and docs/text.md all read this
// table; a test fails if a keyword is missing from the document.

// Canonical keyword -> every spelling accepted.
export const KEYWORDS = {
  song: ['song', 'brano'],
  by: ['by', 'di'],
  tempo: ['tempo', 'bpm'],
  speed: ['speed', 'velocita'],
  order: ['order', 'ordine'],
  restart: ['restart', 'riparti'],
  pattern: ['pattern', 'motivo'],
  rows: ['rows', 'righe'],
  step: ['step', 'passo'],
};

const LOOKUP = new Map();
for (const [key, words] of Object.entries(KEYWORDS)) for (const w of words) LOOKUP.set(w, key);

// The canonical keyword a word stands for, or null.
export function keyword(word) {
  return LOOKUP.get(word.toLowerCase()) || null;
}

// Keywords that open a line.
export const LINE_KEYWORDS = ['song', 'tempo', 'speed', 'order', 'restart', 'pattern'];

export const REFERENCE = [
  {
    title: 'Song',
    entries: [
      { syntax: 'song "Title" by "Author"', words: ['song', 'by'], text: 'Title and author. Optional, like every line here: what the text does not say stays as it is in the song.' },
      { syntax: 'tempo 125 speed 6', words: ['tempo', 'speed'], text: 'BPM (32–255) and ticks per row (1–31). At 125 BPM and speed 6 a row is a sixteenth note.' },
      { syntax: 'order 00 01 00 02 restart 00', words: ['order', 'restart'], text: 'The order list: pattern numbers in hex, as in the Orders panel, and the position the song loops back to.' },
      { syntax: '# comment', words: [], text: 'From # or // to the end of the line. The # must follow a space or open the line: C#4 is a note.' },
    ],
  },
  {
    title: 'Patterns',
    entries: [
      { syntax: 'pattern 00 rows 64 step 4', words: ['pattern', 'rows', 'step'], text: 'Opens a pattern (number in hex). rows: its length, the longest track if left out. step: rows each token takes, 1 if left out. The lines below it, one per track, replace the whole pattern; patterns the text does not name are left alone.' },
      { syntax: '1 @Bass | A2 . A3 . |', words: [], text: 'A track line: the track (its number from 1, or its name, in quotes if it has spaces), then one token per step. More lines for the same track continue where the last one ended.' },
    ],
  },
  {
    title: 'Tokens',
    entries: [
      { syntax: 'C4  C#4  Db4  C-4', words: [], text: 'A note, octaves 0 to 7 (C4 is the tracker\'s C-4, MIDI 60).' },
      { syntax: '.', words: [], text: 'Nothing on this step: the note before keeps sounding.' },
      { syntax: '-', words: [], text: 'Note off (also === or off).' },
      { syntax: '@Bass  @"Warm pad"  @0A', words: [], text: 'The instrument of the notes that follow on this track, by name or by its hex number in the Instruments list. Takes no step. @. means none.' },
      { syntax: 'C4@Lead', words: [], text: 'One note with another instrument.' },
      { syntax: 'C4:20', words: [], text: 'Volume column, hex 00 to 40.' },
      { syntax: 'C4!P80  .!A0F', words: [], text: 'Effect column: the command letter and two hex digits. On a dot it is an effect with no note.' },
      { syntax: 'C4+E4+G4', words: [], text: 'A chord, on instruments whose device has the H command (pad, organ, Ottomila): the first note, then up to two notes above it.' },
      { syntax: '|', words: [], text: 'A bar line. It changes nothing; a bar of a different length than the others on its line is flagged.' },
      { syntax: '/8', words: [], text: 'From here on this line a token takes 8 rows.' },
      { syntax: '(A2 . A3 .)*4', words: [], text: 'Repeats what is in the brackets.' },
    ],
  },
];
