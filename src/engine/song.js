// The song format: plain JSON, the same object in the editor, in IndexedDB,
// in .hxl files and in the worklet. See docs/design.md for the full layout.
//
// A cell is [note, instrument, volume, effect, param]; -1 means empty.

import { fixEnvelopes } from './envelopes.js';
import { DEFAULT_DEVICE, getDevice, createInstrument, createEffect, getEffect } from '../devices/index.js';

export const FORMAT = 'hexline';
export const VERSION = 1;

export const NOTE = 0;
export const INST = 1;
export const VOL = 2;
export const FX = 3;
export const PARAM = 4;

export const EMPTY = -1;
export const NOTE_OFF = 96;
export const NOTE_COUNT = 96;
export const MAX_VOLUME = 0x40;

// Note 0 is C-0, so C-4 (note 48) is MIDI 60.
export const MIDI_OFFSET = 12;

export function emptyCell() {
  return [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
}

export function isEmptyCell(cell) {
  return cell.every((v) => v === EMPTY);
}

export function createPattern(trackCount, rows = 64) {
  return {
    rows,
    tracks: Array.from({ length: trackCount }, () =>
      Array.from({ length: rows }, emptyCell)),
  };
}

export const SEND_BUSES = 2;

// model: the SID chip this track's SID instruments play on; sends: amount
// (0..1) of the track sent to each send bus, after volume and pan.
export function createTrack(index) {
  return { name: `Track ${index + 1}`, model: 6581, volume: 1, pan: 0, sends: new Array(SEND_BUSES).fill(0) };
}

// Send buses (effects fed by the tracks' sends, wet only; volume is the
// return level) and the master chain (effects in series on the mix).
export function defaultSends() {
  return [
    { ...createEffect('reverb'), volume: 0.8 },
    { ...createEffect('delay'), volume: 0.6 },
  ];
}

export function createSong(trackCount = 4) {
  return {
    format: FORMAT,
    version: VERSION,
    title: 'Untitled',
    author: '',
    speed: 6,
    bpm: 125,
    tracks: Array.from({ length: trackCount }, (_, i) => createTrack(i)),
    sends: defaultSends(),
    master: [],
    // A new song starts with the default device's ready-made sounds.
    instruments: (getDevice(DEFAULT_DEVICE).presets || (() => []))()
      .map((p) => ({ device: DEFAULT_DEVICE, ...p })),
    patterns: [createPattern(trackCount)],
    orders: [0],
    restart: 0,
  };
}

const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];

export function noteName(note) {
  if (note === EMPTY) return '...';
  if (note === NOTE_OFF) return '===';
  return NOTE_NAMES[note % 12] + Math.floor(note / 12);
}

// 'C-4', 'C#4', 'C4', '===' -> note number; throws on anything else.
export function parseNote(text) {
  if (text === '===' || text === 'off') return NOTE_OFF;
  const m = /^([A-G])([-#]?)(\d)$/.exec(text);
  if (!m) throw new Error(`bad note "${text}"`);
  const base = NOTE_NAMES.indexOf(m[1] + (m[2] === '#' ? '#' : '-'));
  if (base < 0) throw new Error(`bad note "${text}"`);
  return base + Number(m[3]) * 12;
}

// Effect column digit: 0-9 then A-Z.
export function fxChar(fx) {
  return fx === EMPTY ? '.' : fx.toString(36).toUpperCase();
}

export function hex(value, digits) {
  if (value === EMPTY) return '.'.repeat(digits);
  return value.toString(16).toUpperCase().padStart(digits, '0');
}

// Brings any older or partial song object up to the current version.
// Throws if it is not a Hexline song at all.
export function migrateSong(song) {
  if (!song || song.format !== FORMAT) throw new Error('not a Hexline song');
  if (song.version > VERSION) throw new Error(`song version ${song.version} is newer than this Hexline`);
  const fresh = createSong(song.tracks ? song.tracks.length : 4);
  const out = { ...fresh, ...song, version: VERSION };
  out.tracks = out.tracks.map((t, i) => ({ ...createTrack(i), ...t }));
  // Fields an instrument lacks come from its device's defaults.
  out.instruments = out.instruments.map((ins) => {
    const device = ins.device || DEFAULT_DEVICE;
    return { ...createInstrument(device, ins.name), ...ins, device };
  });
  // Version 1 songs before samplers named a device per track; it is per
  // instrument now.
  for (const t of out.tracks) delete t.device;
  // Effect slots: unknown effects dropped, missing parameters defaulted.
  const fixEffects = (slots) => slots
    .filter((slot) => getEffect(slot.device))
    .map((slot) => {
      const fresh = createEffect(slot.device);
      return { ...fresh, ...slot, params: { ...fresh.params, ...slot.params } };
    });
  out.sends = fixEffects(out.sends || defaultSends());
  out.master = fixEffects(out.master || []);
  for (const t of out.tracks) {
    const sends = (t.sends || []).slice(0, out.sends.length);
    while (sends.length < out.sends.length) sends.push(0);
    t.sends = sends;
  }
  return fixEnvelopes(out);
}

// A cell as the pattern editor shows it: 'C-4 01 40 A0F', dots for empty.
export function cellText(cell) {
  return `${noteName(cell[NOTE])} ${hex(cell[INST], 2)} ${hex(cell[VOL], 2)} ${fxChar(cell[FX])}${hex(cell[PARAM], 2)}`;
}

function parseHexField(text) {
  return /^\.*$/.test(text) ? EMPTY : parseInt(text, 16);
}

// Inverse of cellText; trailing fields may be left out. Used for tests,
// demo songs and the clipboard.
export function parseCell(text) {
  const parts = text.trim() ? text.trim().split(/\s+/) : [];
  const [n = '.', i = '.', v = '.', e = '.'] = parts;
  const cell = emptyCell();
  if (!/^\.+$/.test(n)) cell[NOTE] = parseNote(n);
  cell[INST] = parseHexField(i);
  cell[VOL] = parseHexField(v);
  if (e[0] !== '.') cell[FX] = parseInt(e[0], 36);
  cell[PARAM] = parseHexField(e.slice(1));
  for (const x of cell) if (Number.isNaN(x)) throw new Error(`bad cell "${text}"`);
  return cell;
}

// Builds a pattern from one array of cell strings per track, padded to `rows`.
export function patternFromText(trackTexts, rows = 64) {
  const pattern = createPattern(trackTexts.length, rows);
  trackTexts.forEach((lines, t) => {
    lines.forEach((line, r) => { pattern.tracks[t][r] = parseCell(line); });
  });
  return pattern;
}
