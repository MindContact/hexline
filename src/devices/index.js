// Device registry. A device is a synth an instrument can name in its
// `device` field, or an effect (kind 'effect') for the send buses and the
// master chain; the contract is in docs/devices.md. Most synths are
// libraries of their own in lib/ (the SID device wraps sidicio here); the
// effects live in src/devices/<id>/. To add one, add a line here (synths
// also an editor in src/devices/<id>/editor.js and a line in editors.js).
//
// Runs in the AudioWorklet and in Node: device modules must not use Web APIs.

import sid from './sid/device.js';
import sampler from '../../lib/campione/src/device.js';
import ay from '../../lib/ayemme/src/device.js';
import theremin from '../../lib/eterofono/src/device.js';
import pad from '../../lib/tappeto/src/device.js';
import drums from '../../lib/tamburo/src/device.js';
import tonewheel from '../../lib/ruotafonica/src/device.js';
import ottomila from '../../lib/ottomila/src/device.js';
import delay from './delay/effect.js';
import reverb from './reverb/effect.js';
import chorus from './chorus/effect.js';
import crusher from './crusher/effect.js';
import limiter from './limiter/effect.js';

export const API_VERSION = 1;

// Effect letters Hexline handles itself; devices get the rest.
export const HOST_COMMANDS = '012345678ABCDEFK';

export const DEVICES = {};
export const EFFECTS = {};

export function registerDevice(device) {
  if (device.api !== API_VERSION) {
    throw new Error(`device "${device.id}": api ${device.api}, Hexline speaks ${API_VERSION}`);
  }
  if (device.kind === 'effect') {
    if (!Array.isArray(device.params)) throw new Error(`effect "${device.id}": params missing`);
    EFFECTS[device.id] = device;
    return;
  }
  for (const letter of Object.keys(device.commands || {})) {
    if (letter.length !== 1 || HOST_COMMANDS.includes(letter) || !/^[0-9A-Z]$/.test(letter)) {
      throw new Error(`device "${device.id}": command "${letter}" is not free for devices`);
    }
  }
  DEVICES[device.id] = device;
}

registerDevice(sid);
registerDevice(sampler);
registerDevice(ay);
registerDevice(theremin);
registerDevice(pad);
registerDevice(drums);
registerDevice(tonewheel);
registerDevice(ottomila);
for (const fx of [delay, reverb, chorus, crusher, limiter]) registerDevice(fx);

export const DEFAULT_DEVICE = 'sid';

export function getDevice(id) {
  return DEVICES[id] || DEVICES[DEFAULT_DEVICE];
}

export function createDevice(id, sampleRate) {
  return getDevice(id).create(sampleRate);
}

export function getEffect(id) {
  return EFFECTS[id] || null;
}

// An effect slot for the song: { device, params } with the defaults.
export function createEffect(id) {
  const fx = EFFECTS[id];
  const params = {};
  for (const p of fx.params) params[p.id] = p.default;
  return { device: id, params };
}

// A new instrument: the device's defaults plus name and device.
export function createInstrument(id, name) {
  return { name, device: id, ...getDevice(id).createInstrument() };
}
