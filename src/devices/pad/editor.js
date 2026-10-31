// Pad editor: oscillators, unison, filter, envelope, choir formant.

const ms = (v) => `${v} ms`;
const two = (v) => Number(v).toFixed(2);
const VOWELS = [['a', 'A'], ['e', 'E'], ['i', 'I'], ['o', 'O'], ['u', 'U']];

function build(kit) {
  return [
    kit.section('Oscillators',
      kit.range('Saw', 0, 1, 0.01, (i) => i.saw, (i, v) => { i.saw = v; }, two),
      kit.range('Square', 0, 1, 0.01, (i) => i.square, (i, v) => { i.square = v; }, two),
      kit.range('Sub', 0, 1, 0.01, (i) => i.sub, (i, v) => { i.sub = v; }, two),
      kit.range('Air', 0, 1, 0.01, (i) => i.air, (i, v) => { i.air = v; }, two)),
    kit.section('Unison',
      kit.range('Voices', 1, 9, 1, (i) => i.voices, (i, v) => { i.voices = v; }),
      kit.range('Detune', 0, 60, 0.5, (i) => i.detune, (i, v) => { i.detune = v; }, (v) => `${v}¢`),
      kit.range('Spread', 0, 1, 0.01, (i) => i.spread, (i, v) => { i.spread = v; }, two)),
    kit.section('Filter',
      kit.range('Cutoff', 60, 12000, 1, (i) => i.cutoff, (i, v) => { i.cutoff = v; }, (v) => `${Math.round(v)} Hz`),
      kit.range('Resonance', 0, 0.95, 0.01, (i) => i.resonance, (i, v) => { i.resonance = v; }, two),
      kit.range('Env amount', 0, 6, 0.05, (i) => i.envAmount, (i, v) => { i.envAmount = v; }, (v) => `${two(v)} oct`),
      kit.range('LFO rate', 0, 4, 0.01, (i) => i.lfoRate, (i, v) => { i.lfoRate = v; }, (v) => `${two(v)} Hz`),
      kit.range('LFO depth', 0, 3, 0.01, (i) => i.lfoDepth, (i, v) => { i.lfoDepth = v; }, (v) => `${two(v)} oct`)),
    kit.section('Envelope',
      kit.range('Attack', 1, 8000, 1, (i) => i.attack, (i, v) => { i.attack = v; }, ms),
      kit.range('Decay', 1, 8000, 1, (i) => i.decay, (i, v) => { i.decay = v; }, ms),
      kit.range('Sustain', 0, 1, 0.01, (i) => i.sustain, (i, v) => { i.sustain = v; }, two),
      kit.range('Release', 1, 10000, 1, (i) => i.release, (i, v) => { i.release = v; }, ms)),
    kit.section('Choir',
      kit.range('Vowel', 0, 1, 0.01, (i) => i.vowel, (i, v) => { i.vowel = v; }, two),
      kit.select('Vowel type', VOWELS, (i) => i.vowelType, (i, v) => { i.vowelType = v; }),
      kit.range('Volume', 0, 2, 0.01, (i) => i.volume, (i, v) => { i.volume = v; }, two)),
    kit.el('p', { className: 'hint', textContent: 'Hxy on a note row plays a chord: the note, +x and +y semitones (H47 = major, H37 = minor).' }),
  ];
}

export default { id: 'pad', build };
