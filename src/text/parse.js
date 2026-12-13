// The pattern language of the text view: text in, song out. parseText reads
// the text against a song (its tracks and instruments give the names) and
// returns what it says plus diagnostics; applyText returns the song with
// the text applied. Syntax in reference.js and docs/text.md.
//
// A diagnostic: { line (from 0), start, end, severity: 'error' | 'warning',
// message }. With an error nothing is applied.

import {
  NOTE, INST, VOL, FX, PARAM, EMPTY, NOTE_OFF, NOTE_COUNT, MAX_VOLUME,
  emptyCell, createPattern,
} from '../engine/song.js';
import { getDevice } from '../devices/index.js';
import { keyword, LINE_KEYWORDS } from './reference.js';
import { scanLine, CELL_RE, SUFFIX_RE, STEP_RE, INSTRUMENT_RE } from './scan.js';

export const MAX_ROWS = 256;
const MAX_PATTERNS = 256;
const CHORD_FX = parseInt('H', 36);
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 'C4', 'C#4', 'Db4', 'C-4' -> 0..95, or -1.
export function noteNumber(text) {
  const m = /^([A-G])([#b-]?)(\d)$/.exec(text);
  if (!m) return -1;
  const n = SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + Number(m[3]) * 12;
  return n >= 0 && n < NOTE_COUNT ? n : -1;
}

const unquote = (s) => (s[0] === '"' ? s.slice(1, s.endsWith('"') && s.length > 1 ? -1 : undefined) : s);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// Instrument number (from 1) for a name or a hex number; 0 for '.', -1 if
// there is none.
export function findInstrument(song, ref) {
  if (ref === '.') return 0;
  const i = song.instruments.findIndex((ins) => same(ins.name || '', ref));
  if (i >= 0) return i + 1;
  if (/^[0-9A-Fa-f]{1,2}$/.test(ref)) {
    const n = parseInt(ref, 16);
    if (n >= 1 && n <= song.instruments.length) return n;
  }
  return -1;
}

// Track index for a number from 1 or a name; -1 if there is none.
export function findTrack(song, ref, quoted = false) {
  if (!quoted && /^\d+$/.test(ref)) {
    const n = Number(ref);
    return n >= 1 && n <= song.tracks.length ? n - 1 : -1;
  }
  return song.tracks.findIndex((t) => same(t.name || '', ref));
}

function hasChords(song, inst) {
  const ins = song.instruments[inst - 1];
  return !!(ins && (getDevice(ins.device).commands || {}).H);
}

export function parseText(text, song) {
  const diagnostics = [];
  const out = { title: null, author: null, bpm: null, speed: null, orders: null, restart: null, patterns: new Map() };
  let current = null;   // the pattern the track lines go into

  const lines = text.split('\n');
  lines.forEach((line, ln) => {
    const { tokens } = scanLine(line);
    if (!tokens.length) return;
    const report = (tok, message, severity = 'error') => {
      diagnostics.push({ line: ln, start: tok.start, end: tok.end, severity, message });
    };
    // A number after a keyword; reports and returns null if it is not one.
    const number = (i, what, min, max, radix = 10) => {
      const tok = tokens[i];
      const after = tokens[i - 1];
      if (!tok) {
        report(after, `${what} missing after "${after.text}"`);
        return null;
      }
      const ok = radix === 16 ? /^[0-9A-Fa-f]+$/.test(tok.text) : /^\d+$/.test(tok.text);
      const n = ok ? parseInt(tok.text, radix) : NaN;
      if (!ok || n < min || n > max) {
        const show = (v) => (radix === 16 ? v.toString(16).toUpperCase().padStart(2, '0') : v);
        report(tok, `${what}: "${tok.text}" is not a ${radix === 16 ? 'hex ' : ''}number from ${show(min)} to ${show(max)}`);
        return null;
      }
      return n;
    };

    const first = tokens[0];
    const key = first.text[0] === '"' ? null : keyword(first.text);
    if (key && LINE_KEYWORDS.includes(key)) {
      let i = 1;
      const unexpected = () => { if (tokens[i]) report(tokens[i], `"${tokens[i].text}" is not expected here`); };
      switch (key) {
        case 'song':
          if (tokens[i] && tokens[i].text[0] === '"') out.title = unquote(tokens[i++].text);
          else report(tokens[i] || first, 'song: the title goes in quotes');
          if (tokens[i] && keyword(tokens[i].text) === 'by') {
            i++;
            if (tokens[i] && tokens[i].text[0] === '"') out.author = unquote(tokens[i++].text);
            else report(tokens[i] || tokens[i - 1], 'by: the author goes in quotes');
          }
          unexpected();
          break;
        case 'tempo':
          out.bpm = number(i++, 'tempo', 32, 255);
          if (tokens[i] && keyword(tokens[i].text) === 'speed') {
            i++;
            out.speed = number(i++, 'speed', 1, 31);
          }
          unexpected();
          break;
        case 'speed':
          out.speed = number(i++, 'speed', 1, 31);
          unexpected();
          break;
        case 'order': {
          const orders = [];
          for (; tokens[i] && keyword(tokens[i].text) !== 'restart'; i++) {
            const n = number(i, 'order', 0, MAX_PATTERNS - 1, 16);
            orders.push({ n, tok: tokens[i], line: ln });
          }
          if (!orders.length) report(first, 'order: no pattern numbers');
          out.orders = orders;
          if (tokens[i]) {
            i++;
            out.restart = { n: number(i, 'restart', 0, 255, 16), tok: tokens[i] || tokens[i - 1] };
            i++;
          }
          unexpected();
          break;
        }
        case 'restart':
          out.restart = { n: number(i, 'restart', 0, 255, 16), tok: tokens[i] || first };
          i++;
          unexpected();
          break;
        default: {   // pattern
          const index = number(i++, 'pattern', 0, MAX_PATTERNS - 1, 16);
          const pat = { index, rows: null, step: 1, tracks: new Map(), line: ln, tok: first };
          for (; tokens[i]; i += 2) {
            const k = keyword(tokens[i].text);
            if (k === 'rows') pat.rows = number(i + 1, 'rows', 1, MAX_ROWS);
            else if (k === 'step') pat.step = number(i + 1, 'step', 1, MAX_ROWS) || 1;
            else { unexpected(); break; }
          }
          current = index === null ? { ...pat, index: -1 } : pat;
          if (index !== null) {
            if (out.patterns.has(index)) report(tokens[1], `pattern ${tokens[1].text} is already written above`);
            else out.patterns.set(index, pat);
          }
        }
      }
      return;
    }

    // A track line.
    if (!current) {
      report(first, `"${first.text}" is not a keyword, and a track line needs a pattern line above it`);
      return;
    }
    const quoted = first.text[0] === '"';
    const t = findTrack(song, unquote(first.text), quoted);
    if (t < 0) {
      const what = /^\d+$/.test(first.text)
        ? `the song has ${song.tracks.length} tracks: add one in the Track panel`
        : 'no track has this name';
      report(first, `track ${first.text}: ${what}`);
      return;
    }
    let track = current.tracks.get(t);
    if (!track) {
      track = { cells: [], pos: 0, inst: -1 };
      current.tracks.set(t, track);
    }
    track.tok = first;
    track.line = ln;
    parseTrack(tokens.slice(1), track, current.step, song, report);
  });

  finish(out, song, diagnostics);
  diagnostics.sort((a, b) => a.line - b.line || a.start - b.start);
  return { ...out, diagnostics };
}

// The tokens of a track line, appended to the track from its position.
function parseTrack(tokens, track, patternStep, song, report) {
  let step = patternStep;
  // Rows of the bars closed on this line, to compare their lengths.
  const bars = [];
  let barStart = -1;

  const instrument = (ref, tok) => {
    const n = findInstrument(song, ref);
    if (n < 0) report(tok, `instrument ${ref}: no instrument has this name or number`);
    return n;
  };

  const cell = (tok) => {
    const m = CELL_RE.exec(tok.text);
    if (!m) {
      report(tok, `"${tok.text}" is not a note, a dot, a dash or anything else a track line takes`);
      return;
    }
    const c = emptyCell();
    let inst = track.inst;
    let ownInst = false;
    for (const s of m[2].match(SUFFIX_RE) || []) {
      if (s[0] === '@') {
        inst = instrument(unquote(s.slice(1)), tok);
        ownInst = true;
      } else if (s[0] === ':') {
        c[VOL] = parseInt(s.slice(1), 16);
        if (c[VOL] > MAX_VOLUME) report(tok, `volume ${s.slice(1)}: the most is 40`);
      } else {
        c[FX] = parseInt(s[1], 36);
        c[PARAM] = parseInt(s.slice(2), 16);
      }
    }
    const head = m[1];
    if (head === '-' || head === '===' || head === 'off') {
      c[NOTE] = NOTE_OFF;
    } else if (head !== '.') {
      const notes = head.split('+').map(noteNumber);
      if (notes.some((n) => n < 0)) {
        report(tok, `${head}: notes go from C0 to B7`);
        return;
      }
      c[NOTE] = notes[0];
      if (inst > 0) c[INST] = inst;
      if (notes.length > 1) {
        const intervals = notes.slice(1).map((n) => n - notes[0]);
        if (notes.length > 3) report(tok, `${head}: a chord has three notes at most`);
        else if (intervals.some((d) => d < 1 || d > 15)) report(tok, `${head}: the notes of a chord go above the first, 15 semitones at most`);
        else if (c[FX] !== EMPTY) report(tok, `${head}: a chord uses the effect column, so it cannot carry another effect`);
        else if (inst <= 0) report(tok, `${head}: a chord needs an instrument (@name before it)`);
        else if (!hasChords(song, inst)) report(tok, `${head}: the device of instrument ${song.instruments[inst - 1].name} does not play chords`);
        else {
          c[FX] = CHORD_FX;
          c[PARAM] = (intervals[0] << 4) | (intervals[1] || 0);
        }
      }
    } else if (ownInst && inst > 0) {
      c[INST] = inst;
    }
    if (track.pos < MAX_ROWS) track.cells[track.pos] = c;
    track.pos += step;
  };

  // Runs tokens[i...] until the bracket that closes the group; returns the
  // index after it.
  const run = (i, depth) => {
    while (i < tokens.length) {
      const tok = tokens[i];
      const text = tok.text;
      if (text === '|') {
        if (barStart >= 0) bars.push({ rows: track.pos - barStart, tok });
        barStart = track.pos;
        i++;
      } else if (text === '(') {
        const start = i + 1;
        let end = run(start, depth + 1);
        const close = tokens[end - 1];
        if (!close || close.text[0] !== ')') {
          report(tok, 'this bracket is never closed');
          return end;
        }
        const times = close.text.length > 1 ? Number(close.text.slice(2)) : 1;
        if (times < 1 || times > MAX_ROWS) report(close, `${close.text}: repeat from 1 to ${MAX_ROWS} times`);
        for (let k = 1; k < times && track.pos <= MAX_ROWS; k++) end = run(start, depth + 1);
        i = end;
      } else if (text[0] === ')') {
        if (!depth) {
          report(tok, 'this bracket closes nothing');
          i++;
        } else {
          return i + 1;
        }
      } else if (STEP_RE.test(text)) {
        const n = Number(text.slice(1));
        if (n < 1 || n > MAX_ROWS) report(tok, `${text}: a step goes from 1 to ${MAX_ROWS} rows`);
        else step = n;
        i++;
      } else if (INSTRUMENT_RE.test(text)) {
        track.inst = instrument(unquote(text.slice(1)), tok);
        i++;
      } else {
        cell(tok);
        i++;
      }
    }
    return i;
  };
  run(0, 0);

  // A bar unlike the others is probably a typo: say so, change nothing.
  if (bars.length > 1) {
    const counts = new Map();
    for (const b of bars) counts.set(b.rows, (counts.get(b.rows) || 0) + 1);
    const usual = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const odd = bars.find((b) => b.rows !== usual);
    if (odd) report(odd.tok, `this bar is ${odd.rows} rows long, the others on the line ${usual}`, 'warning');
  }
}

// Checks that need the whole text: pattern lengths, the order list.
function finish(out, song, diagnostics) {
  const report = (line, tok, message) => diagnostics.push({ line, start: tok.start, end: tok.end, severity: 'error', message });
  for (const pat of out.patterns.values()) {
    let longest = 0;
    for (const track of pat.tracks.values()) longest = Math.max(longest, track.pos);
    if (pat.rows === null) pat.rows = Math.max(1, longest);
    if (pat.rows > MAX_ROWS) {
      report(pat.line, pat.tok, `pattern of ${pat.rows} rows: the most is ${MAX_ROWS}`);
      pat.rows = MAX_ROWS;
    }
    for (const track of pat.tracks.values()) {
      if (track.pos > pat.rows && pat.rows < MAX_ROWS) {
        report(track.line, track.tok, `this track is ${track.pos} rows long, the pattern ${pat.rows}`);
        break;
      }
    }
  }
  if (out.orders) {
    const count = Math.max(song.patterns.length, ...[...out.patterns.keys()].map((i) => i + 1));
    for (const o of out.orders) {
      if (o.n !== null && o.n >= count) report(o.line, o.tok, `order: there is no pattern ${o.tok.text}`);
    }
  }
}

// The song with the text applied, or null if the text has errors.
export function applyText(song, text) {
  const parsed = parseText(text, song);
  const { diagnostics } = parsed;
  if (diagnostics.some((d) => d.severity === 'error')) return { song: null, diagnostics };
  const out = structuredClone(song);
  if (parsed.title !== null) out.title = parsed.title;
  if (parsed.author !== null) out.author = parsed.author;
  if (parsed.bpm !== null) out.bpm = parsed.bpm;
  if (parsed.speed !== null) out.speed = parsed.speed;
  for (const pat of parsed.patterns.values()) {
    while (out.patterns.length <= pat.index) out.patterns.push(createPattern(out.tracks.length));
    const fresh = createPattern(out.tracks.length, pat.rows);
    for (const [t, track] of pat.tracks) {
      for (let r = 0; r < pat.rows; r++) if (track.cells[r]) fresh.tracks[t][r] = track.cells[r];
    }
    // The text does not write envelopes: the pattern keeps the ones it had.
    const before = out.patterns[pat.index];
    if (before && before.envelopes) {
      fresh.envelopes = before.envelopes.map((env) => ({ ...env, points: env.points.filter((p) => p[0] < pat.rows) }));
    }
    out.patterns[pat.index] = fresh;
  }
  if (parsed.orders) out.orders = parsed.orders.map((o) => o.n);
  if (parsed.restart) out.restart = parsed.restart.n;
  if (out.restart >= out.orders.length) out.restart = 0;
  return { song: out, diagnostics };
}
