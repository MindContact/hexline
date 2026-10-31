// The MIDI dialog: enable Web MIDI, pick the input and channel, velocity to
// the volume column, and the list of mappings (made with the Map button).

import { el } from './controls.js';
import { describeSource, describeTarget } from './midi.js';

export class MidiPanel {
  constructor(app, root) {
    this.app = app;
    this.root = root;
    app.midi.onChange = () => { if (this.root.open) this.build(); };
  }

  open() {
    this.build();
    this.root.showModal();
  }

  build() {
    const app = this.app;
    const midi = app.midi;
    const s = midi.settings;
    const status = el('p', { className: 'hint' });

    const enable = el('input', { type: 'checkbox', checked: s.enabled && !!midi.access });
    enable.addEventListener('change', async () => {
      if (!enable.checked) { midi.disable(); return; }
      try {
        await midi.enable();
      } catch (e) {
        enable.checked = false;
        status.textContent = `MIDI not available: ${e.message}`;
      }
    });
    if (!midi.supported) {
      enable.disabled = true;
      status.textContent = 'This browser has no Web MIDI (Chrome, Edge and Opera do; Firefox asks for an add-on).';
    }

    const input = el('select', {}, el('option', { value: 'all', textContent: 'All inputs' }),
      ...midi.inputs().map((i) => el('option', { value: i.id, textContent: i.name })));
    input.value = s.input;
    input.addEventListener('change', () => { s.input = input.value; midi.listen(); midi.save(); });

    const channel = el('select', {}, el('option', { value: 0, textContent: 'Any' }),
      ...Array.from({ length: 16 }, (_, i) => el('option', { value: i + 1, textContent: String(i + 1) })));
    channel.value = s.channel;
    channel.addEventListener('change', () => { s.channel = parseInt(channel.value, 10); midi.save(); });

    const velocity = el('input', { type: 'checkbox', checked: s.velocity });
    velocity.addEventListener('change', () => { s.velocity = velocity.checked; midi.save(); });

    const rows = s.mappings.map((m, i) => {
      const del = el('button', { type: 'button', textContent: '×', title: 'Remove mapping' });
      del.addEventListener('click', () => midi.removeMapping(i));
      return el('tr', {}, el('td', { textContent: describeSource(m.src) }), el('td', { textContent: describeTarget(m.target) }), el('td', {}, del));
    });

    const learn = el('button', { type: 'button', textContent: midi.learning ? 'Stop mapping' : 'Start mapping' });
    learn.addEventListener('click', () => {
      midi.setLearning(!midi.learning);
      if (midi.learning) this.root.close();
      app.render();
    });
    const close = el('button', { type: 'button', textContent: 'Close' });
    close.addEventListener('click', () => this.root.close());

    const devices = midi.access ? `${midi.inputs().length} input(s) connected` : '';
    this.root.replaceChildren(
      el('h2', { textContent: 'MIDI' }),
      el('label', { className: 'row' }, el('span', { textContent: 'Enabled' }), enable),
      el('label', { className: 'row' }, el('span', { textContent: 'Input' }), input),
      el('label', { className: 'row' }, el('span', { textContent: 'Channel' }), channel),
      el('label', { className: 'row' }, el('span', { textContent: 'Velocity → volume' }), velocity),
      el('p', { className: 'hint', textContent: devices }),
      status,
      el('h2', { textContent: 'Mappings' }),
      el('p', { className: 'hint', textContent: 'Map: click a control with a dashed outline, then move a knob or press a pad. Works on sliders, menus, transport buttons and the master volume.' }),
      rows.length ? el('table', {}, ...rows) : el('p', { className: 'hint', textContent: 'No mappings yet.' }),
      el('div', { className: 'buttons' }, learn, close),
    );
  }
}
