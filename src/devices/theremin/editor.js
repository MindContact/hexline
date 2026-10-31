// Theremin editor: glide, hand (attack/release), vibrato, drift, tone.

const ms = (v) => `${v} ms`;
const two = (v) => Number(v).toFixed(2);

function build(kit) {
  return [
    kit.section('Hand',
      kit.range('Glide', 5, 1000, 1, (i) => i.glide, (i, v) => { i.glide = v; }, ms),
      kit.range('Attack', 1, 2000, 1, (i) => i.attack, (i, v) => { i.attack = v; }, ms),
      kit.range('Release', 5, 3000, 1, (i) => i.release, (i, v) => { i.release = v; }, ms),
      kit.range('Drift', 0, 1, 0.01, (i) => i.drift, (i, v) => { i.drift = v; }, two)),
    kit.section('Vibrato',
      kit.range('Rate', 0, 10, 0.1, (i) => i.vibRate, (i, v) => { i.vibRate = v; }, (v) => `${Number(v).toFixed(1)} Hz`),
      kit.range('Depth', 0, 1.5, 0.01, (i) => i.vibDepth, (i, v) => { i.vibDepth = v; }, (v) => `${two(v)} st`),
      kit.range('Delay', 0, 2000, 10, (i) => i.vibDelay, (i, v) => { i.vibDelay = v; }, ms)),
    kit.section('Tone',
      kit.range('Brightness', 0, 1, 0.01, (i) => i.bright, (i, v) => { i.bright = v; }, two),
      kit.range('Volume', 0, 1.5, 0.01, (i) => i.volume, (i, v) => { i.volume = v; }, two)),
  ];
}

export default { id: 'theremin', build };
