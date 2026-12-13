// The song browser's list: demos grouped by style, and the search.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS } from '../src/demos/index.js';

// songs.js reaches the browser storage only when a song is opened.
const { demoRows, filterRows } = await import('../src/ui/songs.js');

test('demos of one style sit together', () => {
  const styles = DEMOS.map((d) => d.style);
  const runs = styles.filter((s, i) => s !== styles[i - 1]);
  assert.equal(runs.length, new Set(styles).size);
});

test('the search matches title, style, genre and tempo, every word', () => {
  const rows = demoRows(() => {});
  assert.equal(rows.length, DEMOS.length);
  assert.deepEqual(filterRows(rows, 'thin').map((r) => r.title), ['Thin Air']);
  assert.ok(filterRows(rows, 'ambient').length >= 3);
  assert.ok(filterRows(rows, 'ambient').every((r) => /ambient/i.test(r.group + r.detail)));
  assert.deepEqual(filterRows(rows, '174 liquid').map((r) => r.title), ['Window Seat']);
  assert.equal(filterRows(rows, '').length, rows.length);
  assert.equal(filterRows(rows, 'no such song').length, 0);
});

test('opening a row hands back its demo', () => {
  let got = null;
  const rows = demoRows((d) => { got = d; });
  rows.find((r) => r.title === 'Low Tide').open();
  assert.equal(got.id, 'lowtide');
});
