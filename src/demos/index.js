// The demo songs, original pieces that show the devices and effects.

import { demoSong } from '../engine/demo.js';
import { trance } from './trance.js';
import { dnb } from './dnb.js';
import { dub } from './dub.js';
import { triphop } from './triphop.js';
import { supersaw } from './supersaw.js';
import { progressive } from './progressive.js';
import { hardtrance } from './hardtrance.js';
import { dreamtrance } from './dreamtrance.js';
import { smallhours } from './smallhours.js';
import { paperlanterns } from './paperlanterns.js';
import { longwayround } from './longwayround.js';
import { softrain } from './softrain.js';
import { windowseat } from './windowseat.js';
import { slowglass } from './slowglass.js';
import { lowtide } from './lowtide.js';
import { sloworbit } from './sloworbit.js';
import { firstsnow } from './firstsnow.js';
import { neonmile } from './neonmile.js';
import { tapesunset } from './tapesunset.js';
import { chromeharbour } from './chromeharbour.js';
import { slowreveal } from './slowreveal.js';
import { pumphouse } from './pumphouse.js';
import { acidrain } from './acidrain.js';

// `style` groups the demos in the song browser; `bpm` is the song's tempo,
// kept here so the list does not build every song to show it.
export const DEMOS = [
  { id: 'trance', title: 'Glasshouse', style: 'Trance', genre: 'Trance', bpm: 138, build: trance },
  { id: 'supersaw', title: 'Thin Air', style: 'Trance', genre: 'Super saw trance (Ottomila)', bpm: 140, build: supersaw },
  { id: 'progressive', title: 'Night Drive', style: 'Trance', genre: 'Progressive trance (Ottomila)', bpm: 128, build: progressive },
  { id: 'hardtrance', title: 'Red Shift', style: 'Trance', genre: 'Hard trance (Ottomila)', bpm: 145, build: hardtrance },
  { id: 'dreamtrance', title: 'Last Tram Home', style: 'Trance', genre: 'Dream trance (Ottomila)', bpm: 136, build: dreamtrance },
  { id: 'smallhours', title: 'Small Hours', style: 'Trance', genre: 'Uplifting trance (Ottomila)', bpm: 134, build: smallhours },
  { id: 'paperlanterns', title: 'Paper Lanterns', style: 'Trance', genre: 'Uplifting trance (Ottomila)', bpm: 136, build: paperlanterns },
  { id: 'longwayround', title: 'Long Way Round', style: 'Trance', genre: 'Melodic trance (Ottomila)', bpm: 132, build: longwayround },
  { id: 'dnb', title: 'Night Bus', style: "Drum 'n bass", genre: "Drum 'n bass", bpm: 174, build: dnb },
  { id: 'softrain', title: 'Soft Rain', style: "Drum 'n bass", genre: "Liquid drum 'n bass (Ottomila)", bpm: 172, build: softrain },
  { id: 'windowseat', title: 'Window Seat', style: "Drum 'n bass", genre: "Liquid drum 'n bass (Ottomila)", bpm: 174, build: windowseat },
  { id: 'slowglass', title: 'Slow Glass', style: "Drum 'n bass", genre: "Liquid drum 'n bass (Ottomila)", bpm: 170, build: slowglass },
  { id: 'slowreveal', title: 'Slow Reveal', style: 'House', genre: 'Progressive house, envelopes (Ottomila)', bpm: 124, build: slowreveal },
  { id: 'pumphouse', title: 'Pump House', style: 'House', genre: 'Deep house, envelopes (Ottomila)', bpm: 120, build: pumphouse },
  { id: 'acidrain', title: 'Acid Rain', style: 'House', genre: 'Acid, envelopes (Ottomila)', bpm: 128, build: acidrain },
  { id: 'neonmile', title: 'Neon Mile', style: 'Synthwave', genre: 'Synthwave (Ottomila)', bpm: 112, build: neonmile },
  { id: 'tapesunset', title: 'Tape Sunset', style: 'Synthwave', genre: 'Dreamy synthwave (Ottomila)', bpm: 86, build: tapesunset },
  { id: 'chromeharbour', title: 'Chrome Harbour', style: 'Synthwave', genre: 'Dark synthwave (Ottomila)', bpm: 100, build: chromeharbour },
  { id: 'lowtide', title: 'Low Tide', style: 'Ambient', genre: 'Ambient (Ottomila)', bpm: 60, build: lowtide },
  { id: 'sloworbit', title: 'Slow Orbit', style: 'Ambient', genre: 'Space ambient (Ottomila)', bpm: 72, build: sloworbit },
  { id: 'firstsnow', title: 'First Snow', style: 'Ambient', genre: 'Ambient (Ottomila)', bpm: 80, build: firstsnow },
  { id: 'dub', title: 'Harbour Lights', style: 'Downtempo', genre: 'Dub', bpm: 72, build: dub },
  { id: 'triphop', title: 'Grey Afternoon', style: 'Downtempo', genre: 'Trip hop', bpm: 88, build: triphop },
  { id: 'sid', title: 'First Light', style: 'Chiptune', genre: 'SID chiptune', bpm: 125, build: demoSong },
];
