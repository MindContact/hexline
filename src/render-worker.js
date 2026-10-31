// Renders a song to WAV off the main thread: { song } in, { wav, seconds } out.
import { renderSong, encodeWav } from './engine/wav.js';

self.onmessage = (e) => {
  try {
    const audio = renderSong(e.data.song);
    const wav = encodeWav(audio);
    self.postMessage({ wav, seconds: audio.left.length / audio.sampleRate }, [wav.buffer]);
  } catch (err) {
    self.postMessage({ error: err.message });
  }
};
