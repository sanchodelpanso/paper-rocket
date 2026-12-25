// The words of the journey with the jet, one file for each flight. Each may export SAID { person: { id: line } }, CALLS and BEFORE (story/calls.js), SPOKEN and TALE.
import * as globe from './globe.js';
import * as sf from './sf.js';
import * as usa from './usa.js';
import * as atl from './atl.js';
import * as bcn from './bcn.js';
import * as aurora from './aurora.js';
import * as kili from './kili.js';
import * as home from './home.js';
// The Lantern: from the jet that runs out of air to the last evening
import * as fire from './fire.js';
import * as orbit from './orbit.js';
import * as moon from './moon.js';
import * as pebble from './pebble.js';
export const TALES = [globe, sf, usa, atl, bcn, aurora, kili, home, fire, orbit, moon, pebble];
// What is said during the rocket flights, by flight (Flight.tale in game/flight.js).
export const TALE = Object.assign({}, ...TALES.map(t => t.TALE || {}));
