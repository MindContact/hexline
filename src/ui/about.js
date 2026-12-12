// The About dialog: what Hexline is, what it is made of, the licence.

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });

// The libraries in lib/, by the same author: what plays what.
const LIBRARIES = [
  ['sidicio', 'the SID chip of the Commodore 64', 'https://github.com/MindContact/sidicio'],
  ['ottomila', 'a virtual analog polysynth with the super saw'],
  ['campione', 'the sampler'],
  ['ayemme', 'the AY-3-8910 / YM2149 chip'],
  ['eterofono', 'the theremin'],
  ['tappeto', 'the pad'],
  ['tamburo', 'the drum kit'],
  ['ruotafonica', 'the tonewheel organ'],
];

export class About {
  constructor(dialog) {
    this.dialog = dialog;
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  }

  open() {
    const close = el('button', { type: 'button', textContent: 'Close' });
    close.addEventListener('click', () => this.dialog.close());
    this.dialog.replaceChildren(
      el('div', { className: 'brand' }, 'HEX', el('span', { textContent: 'LINE' })),
      el('p', { textContent: 'A music tracker for the browser in the FastTracker 2 style: patterns in a grid or as text, synths emulated in JavaScript, nothing to install.' }),
      el('h3', { textContent: 'Made of' }),
      el('ul', {}, ...LIBRARIES.map(([name, what, href]) => el('li', {}, href ? link(name, href) : el('b', { textContent: name }), ` · ${what}`))),
      el('p', { className: 'hint', textContent: 'Plain ES modules, no framework, no build. Songs stay in this browser (IndexedDB) and in the .hxl files you save.' }),
      el('p', { className: 'hint' },
        `© ${new Date().getFullYear()} MindContact | Roberto Luttino · PolyForm Noncommercial 1.0.0 · `,
        link('source', 'https://github.com/MindContact/hexline')),
      el('div', { className: 'buttons end' }, close),
    );
    this.dialog.showModal();
  }
}
