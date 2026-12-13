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

export const DEMOS = [
  { id: 'trance', title: 'Glasshouse', genre: 'Trance', build: trance },
  { id: 'dnb', title: 'Night Bus', genre: "Drum 'n bass", build: dnb },
  { id: 'dub', title: 'Harbour Lights', genre: 'Dub', build: dub },
  { id: 'triphop', title: 'Grey Afternoon', genre: 'Trip hop', build: triphop },
  { id: 'supersaw', title: 'Thin Air', genre: 'Super saw trance (Ottomila)', build: supersaw },
  { id: 'progressive', title: 'Night Drive', genre: 'Progressive trance (Ottomila)', build: progressive },
  { id: 'hardtrance', title: 'Red Shift', genre: 'Hard trance (Ottomila)', build: hardtrance },
  { id: 'dreamtrance', title: 'Last Tram Home', genre: 'Dream trance (Ottomila)', build: dreamtrance },
  { id: 'smallhours', title: 'Small Hours', genre: 'Uplifting trance (Ottomila)', build: smallhours },
  { id: 'paperlanterns', title: 'Paper Lanterns', genre: 'Uplifting trance (Ottomila)', build: paperlanterns },
  { id: 'longwayround', title: 'Long Way Round', genre: 'Melodic trance (Ottomila)', build: longwayround },
  { id: 'softrain', title: 'Soft Rain', genre: "Liquid drum 'n bass (Ottomila)", build: softrain },
  { id: 'windowseat', title: 'Window Seat', genre: "Liquid drum 'n bass (Ottomila)", build: windowseat },
  { id: 'slowglass', title: 'Slow Glass', genre: "Liquid drum 'n bass (Ottomila)", build: slowglass },
  { id: 'lowtide', title: 'Low Tide', genre: 'Ambient (Ottomila)', build: lowtide },
  { id: 'sloworbit', title: 'Slow Orbit', genre: 'Space ambient (Ottomila)', build: sloworbit },
  { id: 'firstsnow', title: 'First Snow', genre: 'Ambient (Ottomila)', build: firstsnow },
  { id: 'neonmile', title: 'Neon Mile', genre: 'Synthwave (Ottomila)', build: neonmile },
  { id: 'tapesunset', title: 'Tape Sunset', genre: 'Dreamy synthwave (Ottomila)', build: tapesunset },
  { id: 'chromeharbour', title: 'Chrome Harbour', genre: 'Dark synthwave (Ottomila)', build: chromeharbour },
  { id: 'sid', title: 'First Light', genre: 'SID chiptune', build: demoSong },
];
