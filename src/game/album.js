// The album: one photograph from every mission, taken by itself at the best moment and kept in this browser (each under its own
// key and only for the game being played, so a full store never costs a stamp). The line under it says what was going on there. ui/passport.js shows them.
import { progress } from './progress.js';
const PHOTO = 'paperRocket.photo.', keyOf = id => PHOTO + progress.album() + id, W = 480, H = 300;
export const MOMENTS = {
  m1: { name: 'On the ice', es: 'En el hielo', text: 'A runway of frozen sea. It carries a plane, and still it floats: ice is lighter than water.' },
  m2: { name: 'The propeller’s ceiling', es: 'El techo de la hélice', text: 'Less air to burn and less air to grab. Up here the old engine can only gasp.' },
  m3: { name: 'The top of the leap', es: 'La punta del salto', text: 'No air, no fire, no sound. And Maya’s Lantern has to go higher still.' },
  m4: { name: 'Lift-off', text: 'Hot gas rushes down, so the rocket goes up. The fire needs no air: its oxygen is baked into the fuel.' },
  m5: { name: 'Max Q', text: 'Fast, and still low: here the air pushes hardest. A little later it is too thin to hurt.' },
  m6: { name: 'Stage 1 falls away', text: 'An empty tank is only weight. Without it, the same push takes you much further.' },
  m7: { name: 'The shells open', text: 'They carried the glass through the thick air. Up here there is no wind left to break it.' },
  m8: { name: 'In orbit', text: 'The engine is off and you fall all the time. But the ground curves away just as fast.' },
  m9: { name: 'Side by side', text: 'Both race around the Earth at 1,100 km/h. Next to each other, they stand still.' },
  m10: { name: 'Through the fire', text: 'The air cannot get out of the way fast enough. It is squeezed until it glows, and the shield keeps it off.' },
  m11: { name: 'Earthrise', text: 'Everyone you know lives on that little blue ball.' },
  m12: { name: 'On the Moon', text: 'No air, so no parachute: you came down on one flame. No wind will ever blow your landing marks away.' },
  boca: { name: 'Match day', es: 'El gran partido', text: 'A whole tube of paper, one loud stadium and your banner in the evening sun.' },
  sf: { name: 'Between the thunderstorms', es: 'Entre las tormentas', text: 'Over the equator warm wet air shoots up into towers. Down there it pours, up here the sun shines.' },
  usa: { name: 'Grandmother’s view', es: 'La foto de la abuela', text: 'Seventy years later, and the river is still digging. One grain of sand after the other.' },
  atl: { name: 'On the jet stream', es: 'Sobre el río de viento', text: 'A river of wind, high over the sea. It carries you to Europe, and it asks for nothing.' },
  aurora: { name: 'Northern lights', es: 'La aurora', text: 'Tiny pieces of the sun hit the air a hundred kilometres up, and oxygen glows green.' },
  kili: { name: 'Snow under the sun', es: 'Nieve bajo el sol', text: 'Ice on the equator! Up there it is as cold as at the pole, because the air is thin.' },
  home: { name: 'The island', es: 'La isla', text: 'A dot in the largest sea. People found it with nothing but the stars, the clouds and the birds.' },
  bcn: { name: 'Hello, Mum!', es: '¡Hola, mamá!', text: 'Upside down over the Thames, only to make her laugh.' },
  m13: { name: 'Pebble', text: 'Sixteen kilometres up, on a push no stronger than a sheet of paper. Slow, steady and tireless.' },
};
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };

export const album = {
  due: null, shot: null,   // the picture asked for, and the one from the present flight
  src: id => read(keyOf(id)),
  count: () => Object.keys(MOMENTS).filter(id => read(keyOf(id))).length,
  // Ask for a picture of mission `id` in `wait` seconds. where(): the place of the craft on the screen (0…1, from the top left).
  ask(id, wait = 0, where = null) { if (!this.due) this.due = { id, where, at: performance.now() + wait * 1000 }; },
  drop() { this.due = this.shot = null; },
  of(id) { return this.shot?.id === id ? [this.shot] : []; },
  // Right after a finished picture of the world: cut the photograph out of it.
  tick(canvas) { const d = this.due; if (!d || performance.now() < d.at) return; this.due = null; const [x, y] = d.where?.() || [0.5, 0.5]; this.put(d.id, canvas, x, y); },
  put(id, from, x = 0.5, y = 0.5, zoom = 0.84) {
    const w = Math.min(from.width, from.height * W / H) * (from.width === from.height ? 1 : zoom), h = w * H / W, c = document.createElement('canvas'), keep = (v, m) => Math.max(0, Math.min(m, v)); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(from, keep(x * from.width - w / 2, from.width - w), keep(y * from.height - h * 0.52, from.height - h), w, h, 0, 0, W, H); this.shot = { id, name: MOMENTS[id].name, es: MOMENTS[id].es, canvas: c };
    if (!progress.dry) setTimeout(() => { try { localStorage.setItem(keyOf(id), c.toDataURL('image/jpeg', 0.82)); this.fresh?.(id); } catch {} }, 0);
  },
  clear() { for (const id in MOMENTS) try { localStorage.removeItem(keyOf(id)); } catch {} },
};
