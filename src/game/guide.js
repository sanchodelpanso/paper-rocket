// What a flight asks of the player: one thing at a time, a picture of the key and a few words (ui/quiet.js draws it), gone as soon as it is done. And the runways as way.js wants them.
// Every plane flight has it from Flight (planeFlight.js): `asks(P, W, easy)` of a flight says what is special to it, everything else is here. Rules only: runs in Node, too.
import { dirOf, heightDir } from '../sim/planet.js';
import { level } from './way.js';

// The few words beside the picture of the key. At most eight.
export const ASK = {
  go: { es: 'Mantené apretado', en: 'Hold to go' }, now: { es: '¡Ahora, nariz arriba!', en: 'Now, nose up!' }, hill: { es: '¡Nariz arriba, un cerro!', en: 'Nose up, a hill!' }, sink: { es: 'Nariz abajo, a la pista', en: 'Nose down, to the runway' }, fast: { es: 'Más rápido', en: 'Faster' }, mark: { es: 'Hasta la marca amarilla', en: 'To the yellow mark' }, follow: { es: 'Seguí las flechas', en: 'Follow the arrows' }, land: { es: 'Seguilas hasta la pista', en: 'Follow them down to the runway' },
  full: { es: 'Acelerá a fondo', en: 'Full throttle' }, slow: { es: 'Menos motor, y bajá', en: 'Less throttle, and glide down' }, flare: { es: 'Levantá la nariz, suave', en: 'Nose up, gently' }, let: { es: 'Soltá la palanca', en: 'Let go of the stick' }, brake: { es: 'Frená', en: 'Brake' },
  flaps: { es: 'Flaps, todo', en: 'Flaps, all the way' }, shut: { es: 'Motor al mínimo', en: 'Throttle shut' }, light: { es: '¡Encendela!', en: 'Light it!' }, dive: { es: 'Bajá: acá no hay aire para el fuego', en: 'Dive: no air for the fire up here' },
};
export const PRESS = { es: 'apretá espacio', en: 'press Space' }, TAP = { es: 'tocá', en: 'tap' };

// Why a flight ended, in few words. A flight may have its own (`fails`).
export const WHY = {
  FLUTTERED: { stamp: { es: '¡SIN AIRE!', en: 'FLUTTERED' }, why: { es: 'Muy lento: el ala dejó de sostenerte. Con poca velocidad, nariz abajo.', en: 'Too slow, and the wing let go. When you’re slow, keep the nose lower.' } },
  CRUMPLED: { stamp: { es: '¡PUM!', en: 'CRUMPLED' }, why: { es: 'Tocaste el suelo demasiado fuerte. Bajá más suave.', en: 'You hit the ground too hard. Come down gently.' } },
  RIDGE: { stamp: { es: '¡EL CERRO!', en: 'THE HILL!' }, why: { es: 'Chocaste con un cerro. Subí antes.', en: 'You flew into a hill. Climb earlier.' } },
  SPLASH: { stamp: { es: '¡AL AGUA!', en: 'SPLASH!' }, why: { es: 'Muy bajo sobre el mar. Volá un poco más alto.', en: 'Too low over the sea. Fly a little higher.' } },
  MOWED: { stamp: { es: 'FUERA DE LA PISTA', en: 'OFF THE STRIP' }, why: { es: 'Te saliste de la pista. Frená antes y seguí derecho.', en: 'You rolled off the strip. Brake sooner, and keep straight.' } },
  WRONG_FIELD: { stamp: { es: 'AHÍ NO', en: 'WRONG FIELD' }, why: { es: 'Eso no es una pista. Seguí las flechas hasta el final.', en: 'That is no runway. Follow the arrows to the end.' } },
  BELLY: { stamp: { es: 'DE PANZA', en: 'BELLY FLOP' }, why: { es: 'Las ruedas estaban guardadas. Bajalas antes de aterrizar.', en: 'The wheels were tucked away. Lower them before you land.' }, touch: null },
  OVERSTRESS: { stamp: { es: 'SE ROMPIÓ EL ALA', en: 'WING SNAPPED' }, why: { es: 'Tiraste demasiado fuerte. A mucha velocidad, suave.', en: 'You pulled too hard. At high speed, gently.' } },
  GLIDER: { stamp: { es: 'SIN NAFTA', en: 'OUT OF FUEL' }, why: { es: 'Se acabó la nafta. Ir a fondo gasta el doble.', en: 'The tank ran dry. Full speed drinks twice as much.' } },
  THIN: { stamp: { es: 'POCO AIRE', en: 'TOO THIN TO GRIP' }, why: { es: 'Muy arriba el aire no sostiene las alas. Bajá la nariz antes.', en: 'High up the air is too thin for the wings. Nose down sooner.' } },
};

// A runway as a goal for way.js. at: where to touch down, way: along it, room: how much of it lies behind that place.
export const lane = ({ at, way, ...o }) => ({ lane: true, at, way: level(way, at), top: heightDir(...at), ...o });
// The jet comes in faster: from farther out, and flatter. cruise: how high it stays until it is time to come down (m).
export const JET_LANE = { jet: true, join: 1350, slope: 0.0787 };
// The home strip for the jet: rolling south, over the whole flat meadow. (The racer lands from the south, into the gold box: mission1.js.)
let home = null; export const jetHome = () => home ||= lane({ at: dirOf(-2, 0), way: [1, 0, 0], half: 14, room: 240, ...JET_LANE });
