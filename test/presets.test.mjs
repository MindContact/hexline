import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICES, EFFECTS } from '../src/devices/index.js';
import { factoryPresets, instrumentFromPreset, paramsFromPreset } from '../src/presets.js';

test('every synth has factory presets that make a whole instrument', () => {
  for (const id of Object.keys(DEVICES)) {
    const list = factoryPresets(id);
    assert.ok(list.length >= 2, `${id} has presets`);
    for (const p of list) {
      const ins = instrumentFromPreset(p);
      assert.equal(ins.device, id);
      assert.equal(ins.name, p.name);
      for (const key of Object.keys(DEVICES[id].createInstrument())) assert.ok(key in ins, `${id}/${p.name}: ${key}`);
      assert.deepEqual(JSON.parse(JSON.stringify(ins)), ins, `${id}/${p.name} is JSON`);
    }
  }
});

test('every effect has factory presets with known, in-range params', () => {
  for (const [id, def] of Object.entries(EFFECTS)) {
    const list = factoryPresets(id);
    assert.ok(list.length >= 2, `${id} has presets`);
    for (const p of list) {
      const params = paramsFromPreset(p);
      for (const [key, v] of Object.entries(p.data)) {
        const spec = def.params.find((x) => x.id === key);
        assert.ok(spec, `${id}/${p.name}: unknown param ${key}`);
        if (spec.options) assert.ok(spec.options.some(([o]) => o === v), `${id}/${p.name}.${key}`);
        else assert.ok(v >= spec.min && v <= spec.max, `${id}/${p.name}.${key} = ${v}`);
      }
      assert.equal(Object.keys(params).length, def.params.length);
    }
  }
});
