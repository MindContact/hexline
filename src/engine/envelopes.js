// Envelopes: a value of the song drawn over a pattern. A pattern keeps them
// in `envelopes`, each
//   { track, name, path, min, max, step, curve, points: [[row, value], ...] }
// where `path` names the value like a slider does (['tracks', 0, 'volume'],
// ['instruments', 2, 'cutoff']), `value` goes from 0 (min) to 1 (max),
// `curve` is 'linear' (a line between points) or 'step' (held until the
// next), and `track` is the track the envelope is shown under. While the
// pattern plays the engine sets the value every tick; before the first point
// and after the last it stays at theirs. No points, no effect.
//
// Pure computation: runs in the AudioWorklet and in Node.

export const CURVES = ['linear', 'step'];

export function patternEnvelopes(pattern) {
  return (pattern && pattern.envelopes) || [];
}

// 0..1 at a row position (fractions are ticks), or null without points.
export function envelopeAt(env, pos) {
  const pts = env.points;
  if (!pts || !pts.length) return null;
  if (pos <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (pos < pts[i][0]) {
      const [r0, v0] = pts[i - 1];
      const [r1, v1] = pts[i];
      if (env.curve === 'step') return v0;
      return v0 + ((v1 - v0) * (pos - r0)) / (r1 - r0);
    }
  }
  return pts[pts.length - 1][1];
}

// 0..1 to the value's own units, on its step.
export function envelopeScale(env, v) {
  let value = env.min + Math.max(0, Math.min(1, v)) * (env.max - env.min);
  if (env.step > 0) {
    value = env.min + Math.round((value - env.min) / env.step) * env.step;
    // Steps like 0.01 leave binary dust behind.
    value = Number(value.toFixed(6));
  }
  return Math.max(env.min, Math.min(env.max, value));
}

// The value the envelope gives at a row position, or null.
export function envelopeValue(env, pos) {
  const v = envelopeAt(env, pos);
  return v === null ? null : envelopeScale(env, v);
}

// A point at `row`: replaces the one already there. Returns its index.
export function setPoint(env, row, value) {
  const v = Math.max(0, Math.min(1, value));
  const at = env.points.findIndex((p) => p[0] === row);
  if (at >= 0) {
    env.points[at][1] = v;
    return at;
  }
  env.points.push([row, v]);
  env.points.sort((a, b) => a[0] - b[0]);
  return env.points.findIndex((p) => p[0] === row);
}

export function removePoint(env, index) {
  env.points.splice(index, 1);
}

function resolves(song, path) {
  let obj = song;
  for (const key of path) {
    if (obj === undefined || obj === null) return false;
    obj = obj[key];
  }
  return typeof obj === 'number';
}

// After a track or an instrument is removed: envelopes on it go, the ones
// on later tracks or instruments follow them down. `key` is 'tracks' or
// 'instruments', `index` what was removed (from 0).
export function shiftEnvelopes(song, key, index) {
  for (const pattern of song.patterns) {
    if (!pattern.envelopes) continue;
    pattern.envelopes = pattern.envelopes.filter((env) => {
      if (key === 'tracks') {
        if (env.track === index) return false;
        if (env.track > index) env.track--;
      }
      if (env.path[0] !== key) return true;
      if (env.path[1] === index) return false;
      if (env.path[1] > index) env.path[1]--;
      return true;
    });
  }
}

// Envelopes that no longer name a number in the song are dropped, points
// are kept inside the pattern and in order. For songs from files.
export function fixEnvelopes(song) {
  for (const pattern of song.patterns) {
    if (!pattern.envelopes) continue;
    if (!Array.isArray(pattern.envelopes)) {
      delete pattern.envelopes;
      continue;
    }
    pattern.envelopes = pattern.envelopes.filter((env) => env && Array.isArray(env.path) && Array.isArray(env.points)
      && typeof env.min === 'number' && typeof env.max === 'number' && resolves(song, env.path));
    for (const env of pattern.envelopes) {
      env.track = Math.max(0, Math.min(song.tracks.length - 1, env.track | 0));
      if (!CURVES.includes(env.curve)) env.curve = 'linear';
      env.points = env.points
        .filter((p) => Array.isArray(p) && p[0] >= 0 && p[0] < pattern.rows && Number.isFinite(p[1]))
        .map(([row, v]) => [Math.round(row), Math.max(0, Math.min(1, v))])
        .sort((a, b) => a[0] - b[0])
        .filter((p, i, all) => i === 0 || p[0] !== all[i - 1][0]);
    }
  }
  return song;
}
