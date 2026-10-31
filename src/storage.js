// Songs in the browser (IndexedDB) and on disk (.hxl files).
//
// IndexedDB database 'hexline', store 'songs': { id, title, modified, song }.
// A .hxl file is the song as JSON, gzip-compressed; plain .json opens too.

import { migrateSong } from './engine/song.js';

const DB_NAME = 'hexline';
const STORE = 'songs';
const LAST_KEY = 'hexline.lastSong';

let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      // Version 2 adds the user presets (presets.js).
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
        if (!d.objectStoreNames.contains('presets')) d.createObjectStore('presets', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

export async function run(mode, fn, store = STORE) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
}

// Asks the browser not to evict our storage under pressure. Best effort.
export async function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) {
    try { return await navigator.storage.persist(); } catch { return false; }
  }
  return false;
}

export function newSongId() {
  return crypto.randomUUID();
}

export async function saveSong(id, song) {
  await run('readwrite', (s) => s.put({ id, title: song.title, modified: Date.now(), song }));
  localStorage.setItem(LAST_KEY, id);
}

export async function loadSong(id) {
  const rec = await run('readonly', (s) => s.get(id));
  if (!rec) return null;
  localStorage.setItem(LAST_KEY, id);
  return migrateSong(rec.song);
}

export async function deleteSong(id) {
  await run('readwrite', (s) => s.delete(id));
  if (localStorage.getItem(LAST_KEY) === id) localStorage.removeItem(LAST_KEY);
}

// Newest first, without the song bodies.
export async function listSongs() {
  const all = await run('readonly', (s) => s.getAll());
  return all
    .map(({ id, title, modified }) => ({ id, title, modified }))
    .sort((a, b) => b.modified - a.modified);
}

export function lastSongId() {
  return localStorage.getItem(LAST_KEY);
}

// --- files ---

async function gzip(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/octet-stream' });
}

async function gunzip(blob) {
  const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

export async function songToFile(song) {
  return gzip(JSON.stringify(song));
}

// Reads a .hxl (gzip) or .json file into a migrated song; throws on garbage.
export async function songFromFile(file) {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const text = head[0] === 0x1f && head[1] === 0x8b ? await gunzip(file) : await file.text();
  return migrateSong(JSON.parse(text));
}

export function fileName(song, ext) {
  const base = (song.title || 'song').trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-') || 'song';
  return `${base}.${ext}`;
}

const PICKER_TYPES = [{ description: 'Hexline song', accept: { 'application/octet-stream': ['.hxl'] } }];

// Saves through the File System Access API where there is one (so "Save"
// can overwrite the same file next time), else downloads. Returns the file
// handle, or null.
export async function saveFile(blob, name, handle = null, types = PICKER_TYPES) {
  if (window.showSaveFilePicker) {
    try {
      const h = handle || await window.showSaveFilePicker({ suggestedName: name, types });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return h;
    } catch (e) {
      if (e.name === 'AbortError') return handle;
      throw e;
    }
  }
  download(blob, name);
  return null;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Opens a song file: returns { song, handle } or null if cancelled.
export async function openFile() {
  if (window.showOpenFilePicker) {
    try {
      const [h] = await window.showOpenFilePicker({
        types: [{ description: 'Hexline song', accept: { 'application/octet-stream': ['.hxl'], 'application/json': ['.json'] } }],
      });
      return { song: await songFromFile(await h.getFile()), handle: h };
    } catch (e) {
      if (e.name === 'AbortError') return null;
      throw e;
    }
  }
  const file = await new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.hxl,.json';
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
  return file ? { song: await songFromFile(file), handle: null } : null;
}
