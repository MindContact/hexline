// Renders the demo song (or a .json song) to a WAV: node tools/render.mjs [song.json] out.wav
import { readFileSync, writeFileSync } from 'node:fs';
import { demoSong } from '../src/engine/demo.js';
import { renderSong, encodeWav } from '../src/engine/wav.js';

const args = process.argv.slice(2);
const out = args.pop() || 'demo.wav';
const song = args[0] ? JSON.parse(readFileSync(args[0], 'utf8')) : demoSong();
const audio = renderSong(song);
writeFileSync(out, encodeWav(audio));
let peak = 0;
for (const x of audio.left) peak = Math.max(peak, Math.abs(x));
console.log(`${out}: ${(audio.left.length / audio.sampleRate).toFixed(2)} s, peak ${peak.toFixed(3)}`);
