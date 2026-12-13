// Each demo song builds, renders a full pass, stays finite and in range,
// and is not silent or clipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMOS } from '../src/demos/index.js';
import { renderSong } from '../src/engine/wav.js';
import { migrateSong } from '../src/engine/song.js';

for (const demo of DEMOS) {
  test(`demo ${demo.id} renders cleanly`, () => {
    const built = demo.build();
    const song = migrateSong(JSON.parse(JSON.stringify(built)));
    // Every envelope names a value the song has.
    const count = (x) => x.patterns.reduce((n, p) => n + (p.envelopes || []).length, 0);
    assert.equal(count(song), count(built), `${demo.id} keeps its envelopes`);
    assert.equal(demo.bpm, song.bpm, `${demo.id} lists its tempo`);
    assert.ok(demo.style && demo.genre && demo.title);
    const { left, right, sampleRate } = renderSong(song, { sampleRate: 22050, seconds: 40 });
    let peak = 0;
    let sum = 0;
    let hot = 0;
    for (let i = 0; i < left.length; i++) {
      const a = Math.abs(left[i]);
      const b = Math.abs(right[i]);
      assert.ok(Number.isFinite(a) && Number.isFinite(b));
      peak = Math.max(peak, a, b);
      sum += a * a + b * b;
      if (a > 0.97 || b > 0.97) hot++;
    }
    const rms = Math.sqrt(sum / (2 * left.length));
    assert.ok(rms > 0.03, `${demo.id} rms ${rms.toFixed(3)}`);
    assert.ok(peak <= 1, `${demo.id} peak ${peak}`);
    assert.ok(hot / left.length < 0.01, `${demo.id} spends ${(100 * hot / left.length).toFixed(1)}% near the ceiling`);
    console.log(`${demo.id}: rms ${rms.toFixed(3)} peak ${peak.toFixed(3)} (${(left.length / sampleRate).toFixed(0)} s)`);
  });
}
