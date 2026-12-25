import { AIR } from './size.js';

// Rocket parts: sizes (the same as the nodes of assets/models/rocket.glb), masses, engines, and what a stack of them
// weighs and how it balances. Masses are toy masses: chosen so that burns last long enough to fly by hand.
//   h height · r radius · dry, prop kg · engine F vacuum thrust (N), ve exhaust speed (m/s), ae how much the outside air
//   takes away (m²), min lowest throttle · side: hangs beside the stack · cover: goes over the parts above its base
export const PARTS = {
  nose:         { name: 'Nose cone', h: 2.4, r: 1, dry: 50, tip: 'A point parts the air, so it slides past instead of piling up.' },
  chutepack:    { name: 'Parachute', h: 0.6, r: 1, dry: 80, chute: 1, tip: 'Folded cloth that catches the air and lets you down gently.' },
  tank_s:       { name: 'Small tank', h: 2.8, r: 1, dry: 90, prop: 500, tip: 'Orange is fuel, blue is oxygen. A rocket brings both.' },
  tank_l:       { name: 'Large tank', h: 7.0, r: 1, dry: 230, prop: 2100, tip: 'More push for longer, but all of it must be lifted first.' },
  engine_l:     { name: 'Liquid engine', h: 1.7, r: 0.75, dry: 230, engine: { kind: 'liquid', F: 28e3, ve: 435, ae: 0.021, min: 0.35, gimbal: 7, bells: 1 }, tip: 'Throttle, stop, start again.' },
  engine_3:     { name: 'Triple engine', h: 1.06, r: 1, dry: 420, engine: { kind: 'liquid', F: 64e3, ve: 500, ae: 0.046, min: 0.35, gimbal: 7, bells: 3 }, tip: 'Three liquid engines side by side for a heavy rocket.' },
  engine_v:     { name: 'Vacuum engine', h: 2.2, r: 0.95, dry: 200, engine: { kind: 'liquid', F: 22e3, ve: 620, ae: 0.1, min: 0.25, gimbal: 6, bells: 1, vac: true }, tip: 'The wide bell catches every bit of push in space. Near the ground it only wobbles.' },
  solid:        { name: 'Solid motor', h: 5.6, r: 1, dry: 260, prop: 620, engine: { kind: 'solid', F: 16.5e3, ve: 370, ae: 0.011, gimbal: 0, bells: 1 }, tip: 'Big push, no off-switch.' },
  booster:      { name: 'Booster', h: 6.6, r: 0.55, dry: 120, prop: 620, side: 'pair', engine: { kind: 'solid', F: 19e3, ve: 330, ae: 0.012, gimbal: 0, bells: 1 }, tip: 'Two solid motors that help at the start, when everything is heaviest.' },
  decoupler:    { name: 'Decoupler', h: 0.35, r: 1, dry: 30, split: true, tip: 'A ring that lets go: what is below falls away.' },
  fins:         { name: 'Fins', h: 1.9, r: 1, dry: 60, side: 'ring', tip: 'Feathers for an arrow: they keep the pointy end in front.' },
  fairing_base: { name: 'Fairing ring', h: 0.5, r: 1.25, dry: 25, tip: 'The shells stand on this ring.' },
  fairing:      { name: 'Fairing', h: 4.4, r: 1.25, dry: 70, cover: true, tip: 'Two shells that shield fragile things from the rushing air.' },
  glasssat:     { name: 'Glass lantern', h: 1.9, r: 1, dry: 150, glass: true, tip: 'Maya’s practice lantern. It is made of window glass, so be careful!' },
  capsule:      { name: 'Capsule', h: 1.75, r: 1.05, dry: 420, chute: 3, shield: true, tip: 'Blunt end first, it can fall through fire.' },
  service:      { name: 'Service module', h: 2.0, r: 1, dry: 230, prop: 470, rcs: true, engine: { kind: 'liquid', F: 9e3, ve: 420, ae: 0.05, min: 0.2, gimbal: 6, bells: 1, vac: true }, tip: 'Engine, fuel, sun panels and little steering jets for the trip.' },
  lander:       { name: 'Moon lander', h: 2.4, r: 1.3, dry: 420, prop: 330, rcs: true, legs: true, engine: { kind: 'liquid', F: 6.2e3, ve: 420, ae: 0.04, min: 0.12, gimbal: 6, bells: 1, vac: true }, tip: 'Thin gold foil and four legs. It never has to fly through air.' },
  probe:        { name: 'Ion probe', h: 1.9, r: 0.8, dry: 260, prop: 36, rcs: true, engine: { kind: 'ion', F: 7, ve: 1120, ae: 0, min: 1, gimbal: 0, bells: 1, vac: true }, tip: 'Sunlight in, a whisper of blue out.' },
};
export const partOf = id => PARTS[id];

// Stand the parts on each other, bottom first: gives each its height y in the stack. Side parts hang on the part above them
// in the list; a cover starts where the parts under it do.
export function layout(list) {
  let y = 0, base = 0; const out = [];
  for (const p of list) {
    const d = PARTS[p.id]; if (d.side) { p.y = y; out.push(p); continue; }
    if (d.cover) { p.y = base; out.push(p); y = Math.max(y, base + d.h); continue; }
    p.y = y; y += d.h; if (p.id === 'fairing_base') base = y; out.push(p);
  }
  return { parts: out, h: y };
}
export const makeStack = (ids, fill = {}) => layout(ids.map(x => { const id = typeof x === 'string' ? x : x.id, d = PARTS[id], cap = (typeof x === 'object' && x.prop) || fill[id] || d.prop || 0, n = d.side === 'pair' ? 2 : 1; return { id, n, prop: cap * n, cap: cap * n }; }));

// Mass, balance point, inertia and air surfaces of a list of parts.
export function weigh(parts) {
  let m = 0, my = 0; for (const p of parts) { const d = PARTS[p.id], w = d.dry * p.n + p.prop; m += w; my += w * (p.y + (p.prop ? tankCentre(p, d) : d.h / 2)); }
  const cm = m ? my / m : 0; let It = 0, Ia = 0, top = 0, noseY = 0, bottom = Infinity; const fins = [];   // fins: how high each set sits
  for (const p of parts) { const d = PARTS[p.id], w = d.dry * p.n + p.prop, y = p.y + (p.prop ? tankCentre(p, d) : d.h / 2), off = d.side === 'pair' ? 1.6 : 0; It += w * (d.h * d.h / 12 + d.r * d.r / 4 + (y - cm) ** 2); Ia += w * (d.r * d.r / 2 + off * off); top = Math.max(top, p.y + d.h); if (!d.side) bottom = Math.min(bottom, p.y); if (p.id === 'fins') fins.push(p.y); noseY = Math.max(noseY, p.y + d.h * 0.5); }
  return { m, cm, It, Ia, top, bottom: bottom === Infinity ? 0 : bottom, fins, noseY };
}
// Fuel sinks to the bottom of its tank as it is used.
const tankCentre = (p, d) => { const f = p.cap ? p.prop / p.cap : 0, w = d.dry * p.n, y = d.h * f / 2; return (w * d.h / 2 + p.prop * y) / (w + p.prop); };

// The parts of the lowest stage: everything up to and including the first decoupler.
export function lowest(parts) { const k = parts.findIndex(p => PARTS[p.id].split); return k < 0 ? parts : parts.slice(0, k + 1); }
export const hasNext = parts => parts.some(p => PARTS[p.id].split);
// Speed a stage can add in empty space (the rocket equation), for the workshop.
export function speedGain(parts) {
  let rest = parts, out = []; while (rest.length) { const s = lowest(rest), m0 = weigh(rest).m, e = s.find(p => PARTS[p.id].engine && !PARTS[p.id].side) || s.find(p => PARTS[p.id].engine), prop = s.reduce((a, p) => a + p.prop, 0); if (e && prop) out.push({ dv: PARTS[e.id].engine.ve * Math.log(m0 / (m0 - prop)), F: s.reduce((a, p) => a + (PARTS[p.id].engine?.F || 0) * p.n, 0), m: m0, id: e.id }); if (s.length === rest.length) break; rest = rest.slice(s.length); }
  return out;
}

// What each rocket mission is built from. stack: the plan, bottom first · extra: parts on the tray that are not in the
// plan (some help, some are traps) · qMax: how much push of air the skin takes (Pa) · need: speed the trip takes (m/s)
export const BUILDS = {
  m4: { stack: ['fins', 'solid', 'chutepack', 'nose'], extra: ['tank_l'], qMax: 2600 * AIR, need: 300, trip: '1,600 m up' },
  m5: { stack: ['fins', 'engine_l', 'tank_s', 'tank_s', 'chutepack', 'nose'], extra: ['engine_v', 'solid'], qMax: 2400 * AIR, need: 293, trip: 'the edge of space' },
  m6: { stack: ['fins', 'engine_l', 'tank_s', 'decoupler', 'engine_l', 'tank_s', 'chutepack', 'nose'], extra: ['tank_s', 'fins'], qMax: 2800 * AIR, need: 393, trip: '4,000 m up' },
  m7: { stack: ['fins', 'engine_l', 'tank_s', 'decoupler', 'engine_l', 'tank_s', 'fairing_base', 'glasssat', 'fairing'], extra: ['nose', 'chutepack'], qMax: 3000 * AIR, need: 343, trip: '2,400 m up' },
  m8: { stack: ['fins', 'engine_3', 'tank_l', 'decoupler', 'engine_v', 'tank_s', 'fairing_base', 'glasssat', 'fairing'], extra: ['engine_l', 'chutepack'], qMax: 3400 * AIR, need: 600, trip: 'orbit' },
  m11: { stack: ['fins', 'booster', 'engine_3', 'tank_l', 'decoupler', 'engine_v', 'tank_s', 'tank_s', 'decoupler', 'service', 'capsule'], extra: ['engine_l', 'nose'], qMax: 3600 * AIR, need: 796, trip: 'the Moon and back' },
  m12: { stack: ['fins', 'booster', 'engine_3', 'tank_l', 'decoupler', 'engine_v', 'tank_s', 'tank_s', 'decoupler', 'fairing_base', 'lander', 'fairing'], extra: ['chutepack', 'engine_l'], qMax: 3600 * AIR, need: 800, trip: 'the ground of the Moon' },
};

// Does the top of the stack part the air?
export const pointed = parts => { let t = null; for (const p of parts) if (!PARTS[p.id].side && (!t || p.y + PARTS[p.id].h > t.y + PARTS[t.id].h + 0.01)) t = p; return !!t && ['nose', 'fairing', 'capsule'].includes(t.id); };
// Where a set of fins is bolted on: at the foot of the part it hangs on, or above the bell if that is an engine (their tips
// reach 0.95 m above it, 1.95 m out).
export const finY = (parts, p) => { const c = parts.slice(parts.indexOf(p) + 1).find(q => !PARTS[q.id].side), d = c && PARTS[c.id]; return p.y + (!c || c.id === 'solid' ? 0.1 : d.engine && !d.rcs ? d.h : 0); };
// Is part i between the ring and the shells that stand on it? covered: and do they close over it?
export const inShells = (parts, i) => parts.some((p, k) => { if (p.id !== 'fairing' || k < i) return false; let r = k; while (r >= 0 && parts[r].id !== 'fairing_base') r--; return r >= 0 && r < i; });
export const covered = (parts, i) => { const f = parts.find((p, k) => p.id === 'fairing' && k > i); return !!f && inShells(parts, i) && parts[i].y + PARTS[parts[i].id].h <= f.y + PARTS.fairing.h + 0.05; };
