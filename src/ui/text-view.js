// The text view: the song's patterns as text in the pattern language
// (src/text/), in place of the pattern grid. The song stays the only model:
// the text is written from it when the view opens or the song changes
// elsewhere, and every edit that parses without errors is applied to it,
// so playback, undo, autosave and files work as in the grid.

import { hex } from '../engine/song.js';
import { applyText } from '../text/parse.js';
import { songToText, instrumentRef, trackRef } from '../text/write.js';
import { scanLine, tokenKind } from '../text/scan.js';
import { keyword, KEYWORDS, LINE_KEYWORDS, REFERENCE } from '../text/reference.js';
import { describeAt } from '../text/describe.js';

const APPLY_DELAY = 300;
const MAX_CHOICES = 12;

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

const escapeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export class TextView {
  constructor(app, container) {
    this.app = app;
    this.visible = false;
    // The text the song would be written as, to tell an edit made elsewhere
    // from one made here.
    this.canonical = '';
    this.diagnostics = [];
    this.linePattern = [];
    this.playingPattern = -1;
    this.timer = 0;
    this.choices = [];
    this.choice = 0;

    this.input = el('textarea', { id: 'text-input', spellcheck: false, wrap: 'off', autocapitalize: 'off' });
    this.input.setAttribute('aria-label', 'Patterns as text');
    this.highlight = el('pre', { id: 'text-highlight' });
    this.highlight.setAttribute('aria-hidden', 'true');
    this.complete = el('ul', { id: 'text-complete', hidden: true });
    this.state = el('span', { id: 'text-state' });
    this.problems = el('ul', { id: 'text-problems' });
    this.help = el('aside', { id: 'text-help', hidden: true });
    this.helpButton = el('button', { type: 'button', className: 'toggle', textContent: 'Reference', title: 'The pattern language' });
    this.root = el('div', { id: 'text-view', hidden: true },
      el('div', { className: 'text-bar' },
        el('b', { textContent: 'Patterns as text' }),
        this.helpButton,
        el('span', { className: 'hint', textContent: 'Ctrl+Enter plays from the pattern under the cursor · Ctrl+Shift+Enter loops it · Esc stops' }),
        this.state),
      el('div', { className: 'text-body' },
        el('div', { className: 'text-editor' }, this.highlight, this.input, this.complete),
        this.help),
      this.problems);
    container.append(this.root);

    this.input.addEventListener('input', () => {
      this.paint();
      this.suggest();
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.apply(), APPLY_DELAY);
    });
    // The help line follows the caret.
    for (const type of ['keyup', 'click', 'focus', 'input']) this.input.addEventListener(type, () => this.describe());
    this.input.addEventListener('scroll', () => this.syncScroll());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.input.addEventListener('blur', () => this.closeChoices());
    this.input.addEventListener('click', () => this.closeChoices());
    this.helpButton.addEventListener('click', () => {
      this.help.hidden = !this.help.hidden;
      this.helpButton.classList.toggle('on', !this.help.hidden);
      if (!this.help.hidden) this.buildHelp();
    });
    this.problems.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) this.selectLine(Number(li.dataset.line), Number(li.dataset.start), Number(li.dataset.end));
    });
    this.complete.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      e.preventDefault();
      this.choice = Number(li.dataset.index);
      this.accept();
    });
  }

  toggle() {
    if (!this.visible && this.app.rollMode) this.app.rollView.toggle();
    this.visible = !this.visible;
    this.root.hidden = !this.visible;
    this.app.textMode = this.visible;
    document.getElementById('pattern').hidden = this.visible;
    document.getElementById('btn-text').classList.toggle('on', this.visible);
    if (this.visible) {
      this.canonical = '';
      this.app.render();
      this.input.focus();
    } else {
      this.flush();
      this.app.view.resize();
      this.app.render();
    }
  }

  // Called on every render of the app: rewrites the text when the song
  // changed somewhere else (grid, undo, a song opened).
  update() {
    if (!this.visible || !this.app.song) return;
    const text = songToText(this.app.song);
    if (text === this.canonical) return;
    this.canonical = text;
    this.setText(text);
    if (!this.help.hidden) this.buildHelp();
  }

  setText(text) {
    this.input.value = text;
    this.diagnostics = [];
    this.paint();
    this.showProblems();
    this.setState('', '');
    this.describe();
  }

  // An edit still waiting for its delay is applied now.
  flush() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.apply();
  }

  apply() {
    this.timer = 0;
    const app = this.app;
    const { song, diagnostics } = applyText(app.song, this.input.value);
    this.diagnostics = diagnostics;
    this.paint();
    this.showProblems();
    const errors = diagnostics.filter((d) => d.severity === 'error').length;
    if (!song) {
      this.setState(`${errors} ${errors === 1 ? 'error' : 'errors'}: not applied`, 'error');
      return;
    }
    const canonical = songToText(song);
    if (canonical !== this.canonical) {
      // Ours: update() must not write the text back over what is typed.
      this.canonical = canonical;
      app.replaceSong(song, 'text');
    }
    this.setState(diagnostics.length ? `applied, ${diagnostics.length} to check` : 'applied', diagnostics.length ? 'warning' : 'ok');
  }

  setState(text, kind) {
    this.state.textContent = text;
    this.state.className = kind;
  }

  // Inline help: what the token under the caret means.
  describe() {
    if (!this.visible) return;
    const value = this.input.value;
    const at = this.input.selectionStart;
    const start = value.lastIndexOf('\n', at - 1) + 1;
    const end = value.indexOf('\n', at);
    const line = value.slice(start, end < 0 ? value.length : end);
    this.app.setHelp(describeAt(line, at - start, this.app.song));
  }

  // --- colouring ---

  paint() {
    const lines = this.input.value.split('\n');
    const byLine = new Map();
    for (const d of this.diagnostics) {
      if (!byLine.has(d.line)) byLine.set(d.line, []);
      byLine.get(d.line).push(d);
    }
    let pattern = -1;
    this.linePattern = [];
    const html = lines.map((line, ln) => {
      const { tokens, comment } = scanLine(line);
      const marks = byLine.get(ln) || [];
      let out = '';
      let at = 0;
      let header = false;
      tokens.forEach((tok, k) => {
        let kind = tokenKind(tok.text);
        const key = tok.text[0] === '"' ? null : keyword(tok.text);
        if (k === 0) {
          header = !!key && LINE_KEYWORDS.includes(key);
          kind = header ? 'kw' : 'trk';
          // A header line closes the pattern above it.
          if (header) pattern = key === 'pattern' && tokens[1] && /^[0-9A-Fa-f]+$/.test(tokens[1].text) ? parseInt(tokens[1].text, 16) : -1;
        } else if (header && key) {
          kind = 'kw';
        }
        const mark = marks.find((d) => d.start < tok.end && d.end > tok.start);
        const cls = mark ? `${kind} ${mark.severity}` : kind;
        out += `${escapeHtml(line.slice(at, tok.start))}<span class="t-${cls}">${escapeHtml(tok.text)}</span>`;
        at = tok.end;
      });
      if (comment >= 0) out += `${escapeHtml(line.slice(at, comment))}<span class="t-comment">${escapeHtml(line.slice(comment))}</span>`;
      else out += escapeHtml(line.slice(at));
      this.linePattern.push(pattern);
      const playing = pattern >= 0 && pattern === this.playingPattern ? ' class="playing"' : '';
      return `<div${playing}>${out || ' '}</div>`;
    });
    this.highlight.innerHTML = html.join('');
    this.syncScroll();
  }

  syncScroll() {
    this.highlight.scrollTop = this.input.scrollTop;
    this.highlight.scrollLeft = this.input.scrollLeft;
  }

  // The pattern being played is tinted. pos: { pattern } or null.
  playing(pos) {
    const pattern = pos ? pos.pattern : -1;
    if (pattern === this.playingPattern) return;
    this.playingPattern = pattern;
    if (!this.visible) return;
    const rows = this.highlight.children;
    for (let i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('playing', pattern >= 0 && this.linePattern[i] === pattern);
    }
  }

  // --- problems ---

  showProblems() {
    this.problems.replaceChildren(...this.diagnostics.map((d) => {
      const li = el('li', { className: d.severity, textContent: `line ${d.line + 1}: ${d.message}` });
      li.dataset.line = d.line;
      li.dataset.start = d.start;
      li.dataset.end = d.end;
      return li;
    }));
  }

  lineOffset(line) {
    const lines = this.input.value.split('\n');
    let offset = 0;
    for (let i = 0; i < line && i < lines.length; i++) offset += lines[i].length + 1;
    return offset;
  }

  selectLine(line, start, end) {
    const offset = this.lineOffset(line);
    this.input.focus();
    this.input.setSelectionRange(offset + start, offset + end);
    const { lineHeight } = this.metrics();
    this.input.scrollTop = Math.max(0, line * lineHeight - this.input.clientHeight / 2);
  }

  // --- keys ---

  // Where the caret is: line number, the line's text up to it.
  caret() {
    const before = this.input.value.slice(0, this.input.selectionStart);
    const line = before.split('\n').length - 1;
    return { line, before: before.slice(before.lastIndexOf('\n') + 1) };
  }

  // The pattern the caret's line belongs to, or -1.
  caretPattern() {
    const { line } = this.caret();
    return this.linePattern[line] === undefined ? -1 : this.linePattern[line];
  }

  onKey(e) {
    const open = !this.complete.hidden;
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const n = this.choices.length;
      this.choice = (this.choice + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      this.showChoices();
      e.preventDefault();
    } else if (open && (e.key === 'Enter' || e.key === 'Tab') && !e.ctrlKey && !e.metaKey) {
      this.accept();
      e.preventDefault();
    } else if (e.key === 'Escape') {
      if (open) this.closeChoices();
      else if (e.shiftKey) this.app.panic();
      else this.app.stop();
      e.preventDefault();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      this.flush();
      const pattern = this.caretPattern();
      if (e.shiftKey) this.app.playPatternIndex(pattern);
      else this.app.playFromPattern(pattern);
      e.preventDefault();
    } else if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
      this.insert('  ');
      e.preventDefault();
    }
  }

  // Types `text` in place of the selection, keeping the browser's undo.
  insert(text, back = 0) {
    const input = this.input;
    input.setSelectionRange(input.selectionStart - back, input.selectionEnd);
    if (!document.execCommand('insertText', false, text)) {
      input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
      input.dispatchEvent(new Event('input'));
    }
  }

  // --- completion ---

  // What could go where the caret is: instruments after @, keywords and
  // tracks at the start of a line, pattern options on a pattern line.
  suggest() {
    const song = this.app.song;
    const { line, before } = this.caret();
    const word = /[^\s()|]*$/.exec(before)[0];
    const lead = before.slice(0, before.length - word.length);
    let prefix = word;
    let list = [];
    const at = word.lastIndexOf('@');
    if (at >= 0) {
      prefix = word.slice(at + 1);
      list = song.instruments.map((ins, i) => ({
        text: instrumentRef(song, i + 1), note: `${hex(i + 1, 2)} ${ins.device}`,
      }));
    } else if (!lead.trim() && word) {
      list = LINE_KEYWORDS.map((k) => ({ text: k, note: KEYWORDS[k].slice(1).join(' ') }));
      if (this.linePattern[line - 1] >= 0 || lead) {
        list = list.concat(song.tracks.map((t, i) => ({ text: trackRef(song, i), note: `track ${i + 1}` })));
      }
    } else if (word) {
      const first = keyword(lead.trim().split(/\s+/)[0] || '');
      const more = { pattern: ['rows', 'step'], song: ['by'], tempo: ['speed'], order: ['restart'] }[first] || [];
      list = more.map((k) => ({ text: k, note: KEYWORDS[k].slice(1).join(' ') }));
    }
    const p = prefix.replace(/^"/, '').toLowerCase();
    this.choices = list
      .filter((c) => c.text.replace(/^"/, '').toLowerCase().startsWith(p) && c.text !== prefix)
      .slice(0, MAX_CHOICES);
    this.prefix = prefix;
    this.choice = 0;
    if (this.choices.length) this.showChoices(line, before.length - prefix.length);
    else this.closeChoices();
  }

  metrics() {
    if (!this.cell) {
      const probe = el('span', { textContent: 'MMMMMMMMMM' });
      this.highlight.append(probe);
      const style = getComputedStyle(this.highlight);
      this.cell = {
        charWidth: probe.getBoundingClientRect().width / 10,
        lineHeight: parseFloat(style.lineHeight),
        pad: parseFloat(style.paddingLeft),
      };
      probe.remove();
    }
    return this.cell;
  }

  showChoices(line, col) {
    if (line !== undefined) {
      const { charWidth, lineHeight, pad } = this.metrics();
      this.complete.style.left = `${pad + col * charWidth - this.input.scrollLeft}px`;
      this.complete.style.top = `${pad + (line + 1) * lineHeight - this.input.scrollTop}px`;
    }
    this.complete.replaceChildren(...this.choices.map((c, i) => {
      const li = el('li', { className: i === this.choice ? 'on' : '' }, c.text, el('small', { textContent: c.note }));
      li.dataset.index = i;
      return li;
    }));
    this.complete.hidden = false;
  }

  closeChoices() {
    this.complete.hidden = true;
    this.choices = [];
  }

  accept() {
    const c = this.choices[this.choice];
    if (!c) return;
    const back = this.prefix.length;
    this.closeChoices();
    this.insert(`${c.text} `, back);
  }

  // --- reference ---

  buildHelp() {
    const song = this.app.song;
    const twins = (words) => words
      .filter((w) => KEYWORDS[w].length > 1)
      .map((w) => `${w} = ${KEYWORDS[w].slice(1).join(', ')}`).join(' · ');
    const parts = [];
    for (const group of REFERENCE) {
      parts.push(el('h3', { textContent: group.title }));
      for (const entry of group.entries) {
        parts.push(el('code', { textContent: entry.syntax }));
        const also = twins(entry.words);
        parts.push(el('p', { textContent: entry.text }, ...(also ? [el('small', { textContent: ` Also: ${also}.` })] : [])));
      }
    }
    parts.push(el('h3', { textContent: 'In this song' }));
    parts.push(el('p', {}, el('b', { textContent: 'Tracks ' }), song.tracks.map((_, t) => trackRef(song, t)).join(' · ')));
    parts.push(el('p', {}, el('b', { textContent: 'Instruments ' }),
      song.instruments.map((ins, i) => `${hex(i + 1, 2)} ${instrumentRef(song, i + 1)}`).join(' · ') || 'none'));
    this.help.replaceChildren(...parts);
  }
}
