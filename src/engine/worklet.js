// The AudioWorklet processor, registered as 'hexline': one Engine, stereo
// out. Messages it accepts on its port:
//   { type: 'song', song }                  the whole song, after any edit
//   { type: 'play', order, row, pattern }   pattern >= 0 loops that pattern
//   { type: 'stop' }                        { type: 'panic' } silence everything now
//   { type: 'preview', track, note, inst, key }  { type: 'previewOff', track, key }
//                                           live notes, one voice per key
//   { type: 'mute', muted }                 array of booleans per track
//   { type: 'master', gain }
//   { type: 'set', path, value }            one value of the song (see Engine.setValue)
// and posts back { type: 'row', order, pattern, row } as each row starts,
// and { type: 'scope', tracks, data } about 25 times a second: the last
// SCOPE_SIZE samples of each track, after volume and mute.
//
// Registration is guarded so the file can be imported outside a worklet.

import { Engine, SCOPE_SIZE } from './engine.js';

const SCOPE_INTERVAL = 0.04;

if (typeof registerProcessor === 'function') {
  class HexlineProcessor extends AudioWorkletProcessor {
    constructor() {
      super();
      this.engine = new Engine(sampleRate);
      this.engine.onRow = (order, pattern, row) =>
        this.port.postMessage({ type: 'row', order, pattern, row });
      this.port.onmessage = (e) => this.onMessage(e.data);
      this.scopeEvery = Math.round(sampleRate * SCOPE_INTERVAL);
      this.scopeCountdown = this.scopeEvery;
    }

    onMessage(m) {
      const engine = this.engine;
      switch (m.type) {
        case 'song': engine.setSong(m.song); break;
        case 'play': engine.play(m); break;
        case 'stop': engine.stop(); break;
        case 'panic': engine.panic(); break;
        case 'preview': engine.preview(m.track, m.note, m.inst, m.key); break;
        case 'previewOff': engine.previewOff(m.track, m.key); break;
        case 'mute': engine.setMuted(m.muted); break;
        case 'master': engine.master = m.gain; break;
        case 'set': engine.setValue(m.path, m.value); break;
        default: break;
      }
    }

    process(_inputs, outputs) {
      const [left, right] = outputs[0];
      left.fill(0);
      right.fill(0);
      this.engine.render(left, right, left.length);
      this.scopeCountdown -= left.length;
      if (this.scopeCountdown <= 0) {
        this.scopeCountdown += this.scopeEvery;
        const tracks = this.engine.channels.length;
        const data = new Float32Array(tracks * SCOPE_SIZE);
        this.engine.readScopes(data);
        this.port.postMessage({ type: 'scope', tracks, data }, [data.buffer]);
      }
      return true;
    }
  }

  registerProcessor('hexline', HexlineProcessor);
}
