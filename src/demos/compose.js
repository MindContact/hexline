// Helpers for writing demo songs in code. A track's lines are cell strings
// as the pattern editor shows them ('C-4 01 40 H47'), '' for empty rows.

import { createSong, createTrack, patternFromText, parseNote, cellText, emptyCell, EMPTY } from '../engine/song.js';
import { addNote } from '../roll/notes.js';
import { DEVICES, createInstrument, createEffect } from '../devices/index.js';

const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

// An instrument from a device preset by name, with overrides.
export function preset(device, name, overrides = {}) {
  const def = DEVICES[device];
  const p = (def.presets ? def.presets() : []).find((x) => x.name === name) || {};
  return { ...createInstrument(device, name), ...p, ...overrides, device };
}

// Drum-machine style: 'x' hit, 'o' soft hit, 'g' ghost, '.' rest; the
// pattern repeats to fill `rows`.
export function hits(rows, pattern, note, inst, { soft = 0x20, ghost = 0x10 } = {}) {
  const lines = new Array(rows).fill('');
  const p = pattern.replace(/\s+/g, '');
  for (let r = 0; r < rows; r++) {
    const c = p[r % p.length];
    if (c === 'x') lines[r] = `${note} ${hex2(inst)}`;
    else if (c === 'o') lines[r] = `${note} ${hex2(inst)} ${hex2(soft)}`;
    else if (c === 'g') lines[r] = `${note} ${hex2(inst)} ${hex2(ghost)}`;
  }
  return lines;
}

// Notes at rows: [[row, 'A-2'], [row, '==='], [row, 'C-3', '..', 'H47']].
// The instrument is written on every note.
export function notes(rows, list, inst) {
  const lines = new Array(rows).fill('');
  for (const [row, note, vol = '..', fx = '...'] of list) {
    if (row >= rows) continue;
    const i = note === '===' ? '..' : hex2(inst);
    lines[row] = `${note} ${i} ${vol} ${fx}`.replace(/( \.\.\.?)+$/, '');
  }
  return lines;
}

// A note sequence from a compact string, one token per step of `step`
// rows: 'A-2 . A-3 = C-3' ('.' rest, '=' note off, '-' hold the previous).
export function line(rows, text, inst, step = 1, offset = 0) {
  const list = [];
  text.trim().split(/\s+/).forEach((tok, k) => {
    const row = offset + k * step;
    if (tok === '.' || tok === '-') return;
    list.push([row, tok === '=' ? '===' : tok]);
  });
  return notes(rows, list, inst);
}

// Repeats a list of lines to `rows`.
export function repeat(rows, lines) {
  return Array.from({ length: rows }, (_, r) => lines[r % lines.length] || '');
}

// Sets an effect column value on every non-empty row of `lines` (or on the
// rows given), keeping what is there.
export function withFx(lines, fx, rows = null) {
  return lines.map((l, r) => {
    if (rows ? !rows.includes(r) : !l) return l;
    const parts = (l || '... .. ..').split(' ');
    while (parts.length < 3) parts.push('..');
    parts[3] = fx;
    return parts.join(' ');
  });
}

// A whole song. tracks: [{ name, pan, sends: [reverb, delay], volume }],
// patterns: [{ rows, tracks: [lines per track], envelopes }], master: effect ids.
export function makeSong({ title, author = 'Hexline demos', bpm, speed = 6, tracks, instruments, patterns, orders, restart = 0, sends, master = ['limiter'] }) {
  const song = createSong(tracks.length);
  Object.assign(song, { title, author, bpm, speed, orders, restart });
  song.instruments = instruments;
  song.tracks = tracks.map((t, i) => ({ ...createTrack(i), ...t, sends: t.sends || [0, 0] }));
  if (sends) {
    song.sends = song.sends.map((slot, b) => ({
      ...slot,
      ...(sends[b] || {}),
      params: { ...slot.params, ...((sends[b] || {}).params || {}) },
    }));
  }
  song.master = master.map((m) => (typeof m === 'string' ? createEffect(m) : { ...createEffect(m.device), params: { ...createEffect(m.device).params, ...m.params } }));
  song.patterns = patterns.map((p) => {
    const pattern = patternFromText(p.tracks.map((lines) => lines.slice(0, p.rows)), p.rows);
    if (p.envelopes && p.envelopes.length) pattern.envelopes = structuredClone(p.envelopes);
    return pattern;
  });
  return song;
}

const NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];

// A cell note from a MIDI number: 60 -> 'C-4'.
export const pitch = (midi) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

// The three MIDI notes of a chord written as [root, 'Hxy'].
export const chordTones = ([root, h]) => [root, root + parseInt(h[1], 16), root + parseInt(h[2], 16)];

// The root of a chord in the bass register, never below E1.
export function bassNote([root]) {
  const low = (root % 12) + 24;
  return low < 28 ? low + 12 : low;
}

// Notes as the piano roll writes them, each with its length in rows:
// [[row, 'A-2', length, volume]]. A note off closes every note that the
// next one does not.
export function roll(rows, list, inst) {
  const cells = Array.from({ length: rows }, emptyCell);
  for (const [row, note, len = 1, vol = EMPTY] of list) addNote(cells, rows, row, parseNote(note), len, inst, vol);
  return cells.map((cell) => cellText(cell).replace(/[ .]+$/, ''));
}

// An envelope for a pattern (docs/roll.md). `target` names the value and
// its range, { name, path, min, max, step }; points are [row, value] in
// the value's own units.
export function envelope(track, target, points, curve = 'linear') {
  const { name, path, min, max, step = 0 } = target;
  return {
    track, name, path, min, max, step, curve,
    points: points.map(([row, value]) => [row, Math.max(0, Math.min(1, (value - min) / (max - min)))]),
  };
}

// Envelope targets: the sliders of a track and of an Ottomila instrument
// (numbered from 1, as in the pattern), with the ranges of their sliders.
export const trackTarget = {
  volume: (t) => ({ name: 'Track · Volume', path: ['tracks', t, 'volume'], min: 0, max: 1.5, step: 0.01 }),
  pan: (t) => ({ name: 'Track · Pan', path: ['tracks', t, 'pan'], min: -1, max: 1, step: 0.05 }),
  send: (t, bus, label) => ({ name: `Track · → ${label}`, path: ['tracks', t, 'sends', bus], min: 0, max: 1, step: 0.01 }),
};
const OTTOMILA_SLIDERS = {
  cutoff: ['Filter Cutoff', 20, 16000, 1],
  resonance: ['Filter Resonance', 0, 1, 0.01],
  ctrl1: ['Oscillator 1 Control 1', 0, 1, 0.01],
  ctrl2: ['Oscillator 1 Control 2', 0, 1, 0.01],
  delayLevel: ['Tone and effects Delay level', 0, 1, 0.01],
  fxLevel: ['Tone and effects Effect level', 0, 1, 0.01],
};
// `range` narrows the lane to the part of the slider the envelope uses, so
// a cutoff that stays under 3 kHz is not drawn flat at the bottom.
export function ottomilaTarget(inst, instName, field, range = {}) {
  const [label, min, max, step] = OTTOMILA_SLIDERS[field];
  return { name: `${hex2(inst)} ${instName} · ${label}`, path: ['instruments', inst - 1, field], min, max, step, ...range };
}
