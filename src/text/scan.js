// Splits a line of the pattern language into tokens, for the parser and for
// the editor's colouring. Pure computation.

// A token is a bracket, a bar, or a run of characters without spaces in
// which a quoted string counts as one piece ("Warm pad", @"Warm pad").
const TOKEN = /\(|\)(?:\*\d+)?|\||(?:"[^"]*"?|[^\s()|"])+/g;

// Where a comment starts: # or // at the start of the line or after a space,
// outside quotes. -1 if there is none.
export function commentStart(line) {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    const opens = i === 0 || /\s/.test(line[i - 1]);
    if (opens && (c === '#' || (c === '/' && line[i + 1] === '/'))) return i;
  }
  return -1;
}

// { tokens: [{ text, start, end }], comment: index or -1 }
export function scanLine(line) {
  const comment = commentStart(line);
  const code = comment < 0 ? line : line.slice(0, comment);
  const tokens = [];
  TOKEN.lastIndex = 0;
  for (let m = TOKEN.exec(code); m; m = TOKEN.exec(code)) {
    tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return { tokens, comment };
}

const NOTE = '[A-G][#b-]?\\d';
// head, then any of @instrument, :volume, !effect.
export const CELL_RE = new RegExp(
  `^(\\.|-|===|off|${NOTE}(?:\\+${NOTE})*)((?:@(?:"[^"]*"|[\\w.-]+)|:[0-9A-Fa-f]{1,2}|![0-9A-Za-z][0-9A-Fa-f]{2})*)$`,
);
export const SUFFIX_RE = /@(?:"[^"]*"|[\w.-]+)|:[0-9A-Fa-f]{1,2}|![0-9A-Za-z][0-9A-Fa-f]{2}/g;
export const STEP_RE = /^\/(\d+)$/;
export const INSTRUMENT_RE = /^@(?:"([^"]*)"|([\w.-]+))$/;

// What a token is, for colouring: 'bar', 'group', 'step', 'instrument',
// 'note', 'rest', 'off', 'string', 'number' or 'word'.
export function tokenKind(text) {
  if (text === '|') return 'bar';
  if (text === '(' || text[0] === ')') return 'group';
  if (STEP_RE.test(text)) return 'step';
  if (text[0] === '@') return 'instrument';
  const m = CELL_RE.exec(text);
  if (m) return m[1] === '.' ? 'rest' : /^(-|===|off)$/.test(m[1]) ? 'off' : 'note';
  if (text[0] === '"') return 'string';
  if (/^[0-9A-Fa-f]+$/.test(text)) return 'number';
  return 'word';
}
