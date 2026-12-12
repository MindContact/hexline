// What the token under the caret means, in one line: the inline help of the
// text view, the way the grid describes the effect under its cursor.

import { VOL, FX, PARAM, emptyCell, hex } from '../engine/song.js';
import { getDevice } from '../devices/index.js';
import { describeCell } from '../ui/effects-help.js';
import { keyword, LINE_KEYWORDS, REFERENCE } from './reference.js';
import { scanLine, CELL_RE, SUFFIX_RE, STEP_RE, INSTRUMENT_RE } from './scan.js';
import { findInstrument, findTrack, noteNumber } from './parse.js';

const unquote = (s) => s.replace(/^"|"$/g, '');
const FX_COLUMN = 5;

function referenceFor(key) {
  for (const group of REFERENCE) {
    const entry = group.entries.find((e) => e.words.includes(key));
    if (entry) return `${entry.syntax} — ${entry.text}`;
  }
  return '';
}

function instrumentText(song, ref) {
  if (ref === '.') return 'no instrument: the notes keep the one the track already has';
  const n = findInstrument(song, ref);
  if (n < 0) return `no instrument is called ${ref}`;
  const ins = song.instruments[n - 1];
  return `instrument ${hex(n, 2)} ${ins.name} · ${getDevice(ins.device).name}`;
}

// line: the text of the line; col: the caret's column in it.
export function describeAt(line, col, song) {
  const { tokens, comment } = scanLine(line);
  if (comment >= 0 && col > comment) return 'comment';
  const index = tokens.findIndex((t) => col >= t.start && col <= t.end);
  if (index < 0) return '';
  const tok = tokens[index];
  const text = tok.text;
  const firstKey = tokens[0].text[0] === '"' ? null : keyword(tokens[0].text);
  const header = !!firstKey && LINE_KEYWORDS.includes(firstKey);

  if (header) {
    const key = keyword(text);
    if (key) return referenceFor(key);
    return referenceFor(firstKey);
  }
  if (index === 0) {
    const t = findTrack(song, unquote(text), text[0] === '"');
    return t < 0 ? `no track is called ${text}` : `track ${t + 1}${song.tracks[t].name ? ` · ${song.tracks[t].name}` : ''}`;
  }
  if (text === '|') return 'bar line: changes nothing, a bar unlike the others is flagged';
  if (text === '(') return 'opens a group to repeat: ( … )*4';
  if (text[0] === ')') return text.length > 1 ? `repeats the group ${text.slice(2)} times` : 'closes the group';
  if (STEP_RE.test(text)) return `from here on this line a token takes ${text.slice(1)} rows`;
  if (INSTRUMENT_RE.test(text)) return `${instrumentText(song, unquote(text.slice(1)))} · for the notes that follow`;

  const m = CELL_RE.exec(text);
  if (!m) return `"${text}" is not something a track line takes`;
  // The instrument in force: the last @ before the token, or the token's own.
  let ref = null;
  for (let i = 1; i < index; i++) if (INSTRUMENT_RE.test(tokens[i].text)) ref = unquote(tokens[i].text.slice(1));
  const cell = emptyCell();
  for (const s of m[2].match(SUFFIX_RE) || []) {
    if (s[0] === '@') ref = unquote(s.slice(1));
    else if (s[0] === ':') cell[VOL] = parseInt(s.slice(1), 16);
    else { cell[FX] = parseInt(s[1], 36); cell[PARAM] = parseInt(s.slice(2), 16); }
  }
  const n = ref === null ? -1 : findInstrument(song, ref);
  const ins = n > 0 ? song.instruments[n - 1] : undefined;
  const parts = [];
  const head = m[1];
  const off = head === '-' || head === '===' || head === 'off';
  if (head === '.') parts.push('nothing on this step');
  else if (off) parts.push('note off');
  else if (head.includes('+')) parts.push(`chord ${head.split('+').join(' ')}`);
  else parts.push(noteNumber(head) < 0 ? `${head}: notes go from C0 to B7` : `note ${head}`);
  if (ins && head !== '.' && !off) parts.push(`${ins.name} (${getDevice(ins.device).name})`);
  if (cell[VOL] >= 0) parts.push(`volume ${hex(Math.min(cell[VOL], 0x40), 2)}`);
  if (cell[FX] >= 0) parts.push(describeCell(cell, FX_COLUMN, ins));
  return parts.filter(Boolean).join(' · ');
}
