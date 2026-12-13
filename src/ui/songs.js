// The song browser: the songs kept in this browser and the demo songs, in
// one dialog with a search field. Demos are grouped by style; the keyboard
// moves through the list like in the command panel.

import * as storage from '../storage.js';
import { DEMOS } from '../demos/index.js';
import { migrateSong } from '../engine/song.js';

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// Lower case without accents.
const fold = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const TABS = [['songs', 'My songs'], ['demos', 'Demo songs']];

// The rows of one tab that match the words typed.
export function filterRows(rows, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    const hay = fold(`${r.title} ${r.group} ${r.detail} ${r.number}`);
    return words.every((w) => hay.includes(w));
  });
}

// { group, title, detail, number, open } for every demo.
export function demoRows(open) {
  return DEMOS.map((d) => ({
    group: d.style, title: d.title, detail: d.genre, number: `${d.bpm} BPM`, open: () => open(d),
  }));
}

export class SongBrowser {
  constructor(app, dialog) {
    this.app = app;
    this.dialog = dialog;
    this.tab = 'songs';
    this.all = { songs: [], demos: [] };
    this.rows = [];
    this.selected = 0;
    this.armed = null;
    this.search = el('input', { type: 'search', autocomplete: 'off', spellcheck: false, placeholder: 'Find a song by title, style or tempo…' });
    this.search.setAttribute('aria-label', 'Find a song');
    this.tabs = el('div', { className: 'song-tabs' });
    this.tabs.setAttribute('role', 'tablist');
    this.list = el('div', { className: 'song-list' });
    this.list.setAttribute('role', 'listbox');
    dialog.append(this.search, this.tabs, this.list,
      el('p', { className: 'hint', textContent: '↑ ↓ to move · Tab to change list · Enter to open · Esc to close. Opening a demo adds a copy to your songs.' }));

    this.search.addEventListener('input', () => { this.selected = 0; this.show(); });
    this.search.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const n = this.rows.length;
        if (n) this.selected = (this.selected + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        this.show();
        e.preventDefault();
      } else if (e.key === 'Tab') {
        this.setTab(this.tab === 'songs' ? 'demos' : 'songs');
        e.preventDefault();
      } else if (e.key === 'Enter') {
        const row = this.rows[this.selected];
        if (row) row.open();
        e.preventDefault();
      }
    });
    this.tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('button');
      if (tab) this.setTab(tab.dataset.tab);
      this.search.focus();
    });
    this.list.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const row = this.rows[Number(button.closest('.song-row').dataset.index)];
      if (button.classList.contains('delete')) this.remove(row);
      else row.open();
    });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }

  async open() {
    this.search.value = '';
    this.armed = null;
    this.all.demos = demoRows((d) => this.openDemo(d));
    await this.loadSongs();
    this.selected = Math.max(0, this.tab === 'songs' ? this.all.songs.findIndex((r) => r.current) : 0);
    this.show();
    this.dialog.showModal();
    this.search.focus();
  }

  async loadSongs() {
    const songs = await storage.listSongs();
    this.all.songs = songs.map((s) => ({
      id: s.id,
      group: '',
      title: s.title || 'Untitled',
      detail: new Date(s.modified).toLocaleString(),
      number: '',
      current: s.id === this.app.songId,
      open: () => this.openSong(s.id),
    }));
  }

  async openSong(id) {
    const song = await storage.loadSong(id);
    if (song) this.app.setSong(song, id);
    this.dialog.close();
  }

  async openDemo(demo) {
    this.app.setSong(migrateSong(demo.build()), storage.newSongId());
    await this.app.autosave();
    this.dialog.close();
  }

  // Delete asks once more on the same button.
  async remove(row) {
    if (this.armed !== row.id) {
      this.armed = row.id;
      this.show();
      return;
    }
    this.armed = null;
    await storage.deleteSong(row.id);
    await this.loadSongs();
    this.selected = Math.min(this.selected, Math.max(0, this.all.songs.length - 1));
    this.show();
  }

  setTab(tab) {
    this.tab = tab;
    this.selected = 0;
    this.armed = null;
    this.show();
  }

  show() {
    const query = this.search.value;
    this.tabs.replaceChildren(...TABS.map(([id, label]) => {
      const tab = el('button', { type: 'button', className: id === this.tab ? 'on' : '' },
        label, el('small', { textContent: String(filterRows(this.all[id], query).length) }));
      tab.dataset.tab = id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', id === this.tab);
      return tab;
    }));

    this.rows = filterRows(this.all[this.tab], query);
    const parts = [];
    let group = '';
    this.rows.forEach((r, i) => {
      if (r.group !== group) {
        group = r.group;
        parts.push(el('p', { className: 'command-group', textContent: group }));
      }
      const open = el('button', { type: 'button', className: 'open' },
        el('span', { textContent: r.title }), el('small', { textContent: r.detail }), el('small', { className: 'num', textContent: r.number }));
      const row = el('div', { className: `song-row${i === this.selected ? ' on' : ''}${r.current ? ' current' : ''}` }, open);
      row.dataset.index = i;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', i === this.selected);
      if (r.current) open.lastChild.textContent = 'open now';
      if (r.id && !r.current) {
        row.append(el('button', { type: 'button', className: 'delete', textContent: this.armed === r.id ? 'Sure?' : 'Delete' }));
      }
      parts.push(row);
    });
    if (!this.rows.length) {
      parts.push(el('p', { className: 'hint', textContent: query ? `No song matches "${query}" here.` : 'No songs yet.' }));
    }
    this.list.replaceChildren(...parts);
    const on = this.list.querySelector('.song-row.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
}
