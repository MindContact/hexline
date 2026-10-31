// Offline render of a song to a 16-bit stereo WAV, for export and tests.
// Pure computation: returns bytes, the caller saves them.

import { Engine } from './engine.js';

export function renderSong(song, { sampleRate = 48000, seconds = 0, maxSeconds = 600 } = {}) {
  const engine = new Engine(sampleRate);
  engine.setSong(song);
  // Without a length, stop when the song wraps back to an earlier order.
  let done = false;
  let lastOrder = 0;
  engine.onRow = (order) => {
    if (order < lastOrder) done = true;
    lastOrder = order;
  };
  engine.play();
  const block = 1024;
  const limit = Math.round((seconds || maxSeconds) * sampleRate);
  const left = new Float32Array(limit);
  const right = new Float32Array(limit);
  let n = 0;
  while (n < limit && (seconds || !done)) {
    const len = Math.min(block, limit - n);
    engine.render(left.subarray(n, n + len), right.subarray(n, n + len), len);
    n += len;
  }
  return { left: left.subarray(0, n), right: right.subarray(0, n), sampleRate };
}

export function encodeWav({ left, right, sampleRate }) {
  const n = left.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 4, true);
  const pcm = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, pcm(left[i]), true);
    v.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  return new Uint8Array(buf);
}
