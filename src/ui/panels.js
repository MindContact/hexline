// The DOM panels around the pattern editor: file and transport bar, song
// settings, order list, track settings, instrument list, songs dialog.

import { hex } from '../engine/song.js';
import * as storage from '../storage.js';
import { DEVICES, getDevice, getEffect } from '../devices/index.js';
import { pathRange, markMappable } from './controls.js';
import { DEMOS } from '../demos/index.js';
import { migrateSong } from '../engine/song.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// Sets an input's value unless the user is typing in it.
function setValue(el, value) {
  if (document.activeElement !== el) el.value = value;
}

export class Panels {
  constructor(app) {
    this.app = app;
    this.bind();
  }

  bind() {
    const app = this.app;
    const click = (id, fn) => $(id).addEventListener('click', (e) => { fn(e); e.currentTarget.blur(); });

    click('btn-new', () => app.newSong());
    click('btn-songs', () => this.openSongs());
    click('btn-open', () => app.openFromFile());
    click('btn-save', () => app.saveToFile(false));
    click('btn-save-as', () => app.saveToFile(true));
    click('btn-wav', () => app.exportWav());
    click('btn-play', () => app.playSong());
    click('btn-play-pattern', () => app.playPattern());
    click('btn-stop', () => app.stop());
    click('btn-panic', () => app.panic());
    click('btn-edit', () => { app.editMode = !app.editMode; app.render(); });
    click('btn-mixer', () => app.mixer.toggle());
    click('btn-midi', () => app.midiPanel.open());
    click('btn-map', () => app.midi.setLearning(!app.midi.learning));
    for (const [id, name] of [['btn-play', 'play'], ['btn-play-pattern', 'playPattern'], ['btn-stop', 'stop'], ['btn-panic', 'panic'], ['btn-edit', 'edit'], ['btn-follow', 'follow']]) {
      markMappable($(id), { kind: 'action', name });
    }
    markMappable($('master'), { kind: 'master' });
    click('btn-follow', () => { app.follow = !app.follow; app.render(); });
    click('btn-text', () => app.textView.toggle());
    click('btn-commands', () => app.commands.toggle());
    click('btn-help', () => app.help.open());
    click('btn-about', () => app.about.open());

    click('btn-order-ins', () => app.insertOrder());
    click('btn-order-del', () => app.deleteOrder());
    click('btn-order-dec', () => app.setOrderPattern(-1));
    click('btn-order-inc', () => app.setOrderPattern(1));
    click('btn-pattern-new', () => app.newPattern(false));
    click('btn-pattern-clone', () => app.newPattern(true));
    click('btn-track-add', () => app.addTrack());
    click('btn-track-del', () => app.removeTrack());
    // One "+ name" button per registered device.
    for (const device of Object.values(DEVICES)) {
      const b = el('button', { textContent: `+ ${device.name}`, title: `New ${device.name} instrument` });
      b.addEventListener('click', () => { app.addInstrument(device.id); b.blur(); });
      $('btn-inst-clone').before(b);
    }
    click('btn-inst-clone', () => app.addInstrument('clone'));
    click('btn-inst-del', () => app.deleteInstrument());

    const songField = (id, key, parse = (v) => v) => {
      $(id).addEventListener('change', (e) => {
        const value = parse(e.target.value);
        if (value === null) return;
        app.editSong((song) => { song[key] = value; });
      });
    };
    const int = (min, max) => (v) => {
      const n = parseInt(v, 10);
      return Number.isNaN(n) ? null : Math.max(min, Math.min(max, n));
    };
    songField('song-title', 'title');
    songField('song-author', 'author');
    songField('song-bpm', 'bpm', int(32, 255));
    songField('song-speed', 'speed', int(1, 31));
    songField('song-restart', 'restart', int(0, 255));
    $('pattern-rows').addEventListener('change', (e) => app.setPatternRows(parseInt(e.target.value, 10) || 64));

    const trackField = (id, key, parse) => {
      $(id).addEventListener('change', (e) => {
        app.editSong((song) => { song.tracks[app.track][key] = parse(e.target.value); });
      });
    };
    trackField('track-name', 'name', (v) => v);
    trackField('track-model', 'model', (v) => parseInt(v, 10));

    $('master').addEventListener('input', (e) => app.audio.setMaster(parseFloat(e.target.value)));

    $('orders').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) app.setOrderPos(Number(li.dataset.pos));
    });
    $('instruments').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) app.selectInstrument(Number(li.dataset.inst));
    });
    $('songs-close').addEventListener('click', () => $('songs-dialog').close());
  }

  update() {
    const app = this.app;
    const song = app.song;
    if (!song) return;
    setValue($('song-title'), song.title);
    setValue($('song-author'), song.author);
    setValue($('song-bpm'), song.bpm);
    setValue($('song-speed'), song.speed);
    setValue($('song-restart'), song.restart);
    setValue($('pattern-rows'), app.pattern.rows);
    $('octave').textContent = app.octave;
    $('step').textContent = app.step;
    $('btn-edit').classList.toggle('on', app.editMode);
    $('btn-follow').classList.toggle('on', app.follow);
    $('btn-play').classList.toggle('on', app.playing);
    $('btn-map').classList.toggle('on', app.midi.learning);
    document.body.classList.toggle('editing', app.editMode);

    const track = song.tracks[app.track];
    $('track-label').textContent = `Track ${hex(app.track + 1, 2)}`;
    setValue($('track-name'), track.name);
    setValue($('track-model'), track.model);
    this.updateTrackMix();

    this.updateOrders();
    this.updateInstruments();
    this.updateStatus();
  }

  // Volume, pan and sends of the cursor's track, as path controls (mappable).
  updateTrackMix() {
    const app = this.app;
    const song = app.song;
    const shape = `${app.track}:${song.sends.map((s) => s.device).join(',')}`;
    if (shape !== this.trackMixShape) {
      this.trackMixShape = shape;
      const t = app.track;
      const two = (v) => Number(v).toFixed(2);
      this.trackMix = [
        pathRange(app, 'Volume', ['tracks', t, 'volume'], { min: 0, max: 1.5, step: 0.01, show: two }),
        pathRange(app, 'Pan', ['tracks', t, 'pan'], { min: -1, max: 1, step: 0.05, show: two }),
        ...song.sends.map((slot, b) => pathRange(app, `→ ${getEffect(slot.device).name}`, ['tracks', t, 'sends', b], {
          min: 0, max: 1, step: 0.01, show: two,
        })),
      ];
      $('track-mix').replaceChildren(...this.trackMix.map((c) => c.row));
    } else {
      for (const c of this.trackMix) c.refresh();
    }
  }

  updateOrders() {
    const app = this.app;
    const list = $('orders');
    const orders = app.song.orders;
    if (list.children.length !== orders.length) {
      list.replaceChildren(...orders.map((_, i) => {
        const li = document.createElement('li');
        li.dataset.pos = i;
        return li;
      }));
    }
    orders.forEach((p, i) => {
      const li = list.children[i];
      const text = `${hex(i, 2)}  ${hex(p, 2)}`;
      if (li.textContent !== text) li.textContent = text;
      li.classList.toggle('current', i === app.orderPos);
      li.classList.toggle('playing', !!app.playPos && app.playing && i === app.playPos.order);
      li.classList.toggle('restart', i === app.song.restart);
    });
    const cur = list.children[app.orderPos];
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  updateInstruments() {
    const app = this.app;
    const list = $('instruments');
    list.replaceChildren(...app.song.instruments.map((ins, i) => {
      const li = document.createElement('li');
      li.dataset.inst = i + 1;
      const device = getDevice(ins.device);
      const kind = el('span', { className: `kind kind-${device.id}`, textContent: device.tag });
      li.append(`${hex(i + 1, 2)} `, kind, ` ${ins.name}`);
      if (i + 1 === app.inst) li.classList.add('current');
      return li;
    }));
    const cur = list.children[app.inst - 1];
    if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  updateStatus() {
    $('status').textContent = this.app.status;
  }

  async openSongs() {
    const app = this.app;
    const list = $('songs-list');
    const render = async () => {
      const songs = await storage.listSongs();
      list.replaceChildren(...songs.map((s) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = `${s.title || 'Untitled'}`;
        const date = document.createElement('small');
        date.textContent = new Date(s.modified).toLocaleString();
        const open = document.createElement('button');
        open.textContent = 'Open';
        open.onclick = async () => {
          const song = await storage.loadSong(s.id);
          if (song) app.setSong(song, s.id);
          $('songs-dialog').close();
        };
        const del = document.createElement('button');
        del.textContent = 'Delete';
        del.disabled = s.id === app.songId;
        del.title = del.disabled ? 'This song is open' : '';
        del.onclick = async () => {
          if (del.dataset.armed) {
            await storage.deleteSong(s.id);
            render();
          } else {
            del.dataset.armed = '1';
            del.textContent = 'Sure?';
          }
        };
        if (s.id === app.songId) li.classList.add('current');
        li.append(name, date, open, del);
        return li;
      }));
    };
    await render();
    $('demos-list').replaceChildren(...DEMOS.map((d) => {
      const open = document.createElement('button');
      open.textContent = 'Open';
      open.onclick = async () => {
        app.setSong(migrateSong(d.build()), storage.newSongId());
        await app.autosave();
        $('songs-dialog').close();
      };
      return el('li', {}, el('span', { textContent: d.title }), el('small', { textContent: d.genre }), open);
    }));
    $('songs-dialog').showModal();
  }
}
