// Main-thread side of the engine: owns the AudioContext and the 'hexline'
// worklet node, and turns calls into the port messages listed in
// engine/worklet.js. The context starts on the first user gesture, since
// browsers keep audio suspended until one.

export class Audio {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = null;
    this.song = null;
    this.onRow = null;
    this.onScope = null;
    this.pendingSong = false;
    this.muted = [];
  }

  start() {
    if (!this.ready) this.ready = this.init();
    return this.ready;
  }

  async init() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    await this.ctx.audioWorklet.addModule(new URL('./engine/worklet.js', import.meta.url));
    this.node = new AudioWorkletNode(this.ctx, 'hexline', {
      numberOfInputs: 0,
      outputChannelCount: [2],
    });
    this.node.port.onmessage = (e) => {
      if (e.data.type === 'row' && this.onRow) this.onRow(e.data);
      else if (e.data.type === 'scope' && this.onScope) this.onScope(e.data);
    };
    this.node.connect(this.ctx.destination);
    if (this.song) this.post({ type: 'song', song: this.song });
    this.post({ type: 'mute', muted: this.muted });
  }

  post(message) {
    if (this.node) this.node.port.postMessage(message);
  }

  // Sends the song at most once per animation frame, however many edits.
  setSong(song) {
    this.song = song;
    if (this.pendingSong) return;
    this.pendingSong = true;
    requestAnimationFrame(() => {
      this.pendingSong = false;
      this.post({ type: 'song', song: this.song });
    });
  }

  // Flushes a pending song update now, so a play starts on the latest edit.
  flush() {
    if (this.song) this.post({ type: 'song', song: this.song });
  }

  async play(options) {
    await this.start();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.flush();
    this.post({ type: 'play', ...options });
  }

  stop() { this.post({ type: 'stop' }); }
  panic() { this.post({ type: 'panic' }); }

  // key: the computer key or MIDI note holding this voice (polyphony).
  async preview(track, note, inst, key) {
    await this.start();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.post({ type: 'preview', track, note, inst, key });
  }

  previewOff(track, key) { this.post({ type: 'previewOff', track, key }); }
  setMuted(muted) {
    this.muted = muted.slice();
    this.post({ type: 'mute', muted: this.muted });
  }

  setMaster(gain) { this.post({ type: 'master', gain }); }

  // One value of the song, already changed in this.song by the caller.
  setValue(path, value) {
    if (!this.pendingSong) this.post({ type: 'set', path, value });
  }
}
