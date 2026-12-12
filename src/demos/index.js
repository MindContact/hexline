// The demo songs, original pieces that show the devices and effects.

import { demoSong } from '../engine/demo.js';
import { trance } from './trance.js';
import { dnb } from './dnb.js';
import { dub } from './dub.js';
import { triphop } from './triphop.js';
import { supersaw } from './supersaw.js';

export const DEMOS = [
  { id: 'trance', title: 'Glasshouse', genre: 'Trance', build: trance },
  { id: 'dnb', title: 'Night Bus', genre: "Drum 'n bass", build: dnb },
  { id: 'dub', title: 'Harbour Lights', genre: 'Dub', build: dub },
  { id: 'triphop', title: 'Grey Afternoon', genre: 'Trip hop', build: triphop },
  { id: 'supersaw', title: 'Thin Air', genre: 'Super saw trance (Ottomila)', build: supersaw },
  { id: 'sid', title: 'First Light', genre: 'SID chiptune', build: demoSong },
];
