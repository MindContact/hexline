// Controls bound to a value of the song by path (['tracks', 0, 'volume']).
// Moving one changes that value in place and in the engine, without sending
// the whole song (App.setValue). Each carries data-map with its target, so
// MIDI learn can bind a controller to it (ui/midi.js).

export function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

export function getPath(obj, path) {
  for (const key of path) {
    if (obj === undefined || obj === null) return undefined;
    obj = obj[key];
  }
  return obj;
}

// A mappable target: a song value with its range.
export function valueTarget(path, min, max, step) {
  return { kind: 'value', path, min, max, step };
}

export function markMappable(element, target) {
  element.dataset.map = JSON.stringify(target);
  element.classList.add('mappable');
}

// Slider row. opts: { min, max, step, show }. Returns { row, refresh }.
export function pathRange(app, label, path, { min, max, step, show = (v) => String(v) }) {
  const input = el('input', { type: 'range', min, max, step });
  const out = el('output');
  const refresh = () => {
    const v = getPath(app.song, path);
    if (v === undefined) return;
    if (document.activeElement !== input) input.value = v;
    out.textContent = show(v);
  };
  input.addEventListener('input', () => {
    app.setValue(path, parseFloat(input.value), input);
    out.textContent = show(parseFloat(input.value));
  });
  markMappable(input, valueTarget(path, min, max, step));
  refresh();
  return { row: el('label', { className: 'row' }, el('span', { textContent: label }), input, out), refresh, input };
}

// Select row; options [[value, text], ...]. Returns { row, refresh }.
export function pathSelect(app, label, path, options) {
  const input = el('select', {}, ...options.map(([v, text]) => el('option', { value: v, textContent: text })));
  const refresh = () => { if (document.activeElement !== input) input.value = getPath(app.song, path); };
  input.addEventListener('change', () => {
    const match = options.find(([v]) => String(v) === input.value);
    app.setValue(path, match ? match[0] : input.value, input);
  });
  markMappable(input, { kind: 'value', path, options: options.map(([v]) => v) });
  refresh();
  return { row: el('label', { className: 'row' }, el('span', { textContent: label }), input), refresh, input };
}

// One control per declared effect parameter (docs/devices.md).
export function effectControls(app, def, basePath) {
  return def.params.map((p) => {
    const path = [...basePath, 'params', p.id];
    if (p.options) return pathSelect(app, p.name, path, p.options);
    const decimals = p.step >= 1 ? 0 : p.step >= 0.1 ? 1 : 2;
    return pathRange(app, p.name, path, {
      min: p.min, max: p.max, step: p.step,
      show: (v) => `${Number(v).toFixed(decimals)}${p.unit && !p.name.includes(p.unit) ? ` ${p.unit}` : ''}`,
    });
  });
}
