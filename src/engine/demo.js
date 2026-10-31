// A short original tune that ships as the first song and drives the engine
// tests: bass, lead, arpeggio chords and drums on four SID tracks.

import { createSong, patternFromText } from './song.js';

const ROWS = 32;

// Places `cells` every `step` rows, leaving the rows between empty.
function every(step, cells) {
  const lines = new Array(ROWS).fill('');
  cells.forEach((c, i) => { lines[i * step] = c; });
  return lines;
}

// An arpeggio chord held for `rows` rows: the note on the first row, the
// 0xy command on every row so the arpeggio keeps cycling.
function chord(note, arp, rows, first = '01 1C') {
  return [`${note} ${first} 0${arp}`, ...new Array(rows - 1).fill(`... .. .. 0${arp}`)];
}

function drums() {
  return every(4, ['C-4 04', 'G-5 04 28', 'C-4 04', 'G-5 04 28', 'C-4 04', 'G-5 04 28', 'C-4 04', 'G-5 04 28 E91']);
}

export function demoSong() {
  const song = createSong(4);
  song.title = 'First Light';
  song.author = 'Hexline';
  song.tracks[0].name = 'Bass';
  song.tracks[1].name = 'Lead';
  song.tracks[2].name = 'Chords';
  song.tracks[3].name = 'Drums';
  song.tracks[2].pan = -0.4;
  song.tracks[1].pan = 0.3;
  song.patterns = [
    patternFromText([
      every(4, ['A-2 02', 'A-3', 'A-2', 'G-2', 'F-2', 'F-3', 'G-2', 'G-3']),
      ['E-5 03', '', '', '', '', '', 'D-5', '', 'C-5', '', '', '', 'D-5', '', '', '',
        'E-5', '', '', '', '', '', 'G-5 .. .. 308', '', 'A-5', '', '', '', '===', '', '', ''],
      [...chord('A-3', '37', 8), ...chord('A-3', '37', 8, '.. ..'), ...chord('F-3', '47', 8), ...chord('G-3', '47', 8)],
      drums(),
    ], ROWS),
    patternFromText([
      every(4, ['C-3 02', 'C-4', 'C-3', 'E-2', 'F-2', 'F-3', 'E-2', 'E-3 .. .. 103']),
      ['G-5 03', '', '', '', 'E-5', '', '', '', 'C-5', '', 'D-5', '', 'E-5', '', '', '',
        'F-5 .. .. 448', '', '', '', '', '', '', '', 'E-5 .. .. 304', '', '', '', '', '', '', ''],
      [...chord('C-4', '37', 8), ...chord('C-4', '47', 8, '.. ..'), ...chord('F-3', '47', 8), ...chord('E-3', '37', 8)],
      drums(),
    ], ROWS),
  ];
  song.orders = [0, 1, 0, 1];
  return song;
}
