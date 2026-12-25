// Going on where one left off: what goes into the save (progress.d.at) besides stamps and settings, and how a flight is taken up again from it.
//   { k: 'go', id, step }                         a place without a flight of its own: a lesson (it begins at its beginning), the garage, the map, the rocket yard
//   { k: 'plane', id, snap, cp, plane }           a plane flight. snap: the spot in the air where it was last, a checkpoint made by the flight's own rules · cp: its last real checkpoint, for the next crash · plane: tank, engine, wheels, flaps
//   { k: 'rocket', id, ids, from, saved, cp }     a rocket flight. ids: the parts, bottom first · saved, cp: the same two (flight.js `save`)
// main.js writes it every few seconds, at each checkpoint, on the pause card and when the window closes. Pure rules, so tools/resume.mjs can try every flight in Node.
import { stepOf } from './steps.js';

const GROUND = 28, JET = 40;   // m: lower than this nobody is dropped back into a flight (the racer often cruises at 30)
// Is this a moment to come back to? Not on the ground, in a stop with people, while the flight steers by itself, in trouble, or a few seconds before the hill.
export function calm(m, P) {
  if (m.phase !== 'air' || !m.flown || m.over || m.busy || m.past || m.hands || m.auto || m.school) return false;
  if (P.seized || P.fuel <= 0 || P.stalled || P.cfg?.jet && !P.lit || P.agl < (P.cfg?.jet ? JET : GROUND) || P.agl < -P.vRad * 7 || Math.abs(P.bank) > 100) return false;
  return !(m.cloth?.trail && !m.held) && !m.loaded;   // Match Day before the banner hangs, and Kilimanjaro with the coffee in: their own checkpoints know better
}
// The flight as it is now, as plain data; null when this is no moment to come back to. The flight itself notices nothing.
export function snap(m, P) {
  if (!calm(m, P)) return null; const was = m.checkpoint; m.emit = () => {};
  try { if (m.pics) m.save(P, { rings: m.rings.slice(), pics: m.pics.slice(), film: m.film }); else if (m.mark) m.mark(P); else if (m.remember) m.remember(P); else m.save(P); return { ...m.checkpoint, pos: { x: P.p.x, y: P.p.y, z: P.p.z }, speed: P.speed, fuel: P.fuel, note: undefined }; }
  finally { delete m.emit; m.checkpoint = was; }
}
export const craftOf = P => ({ thr: P.throttle, fuel: P.fuel, temp: P.temp, wear: P.wear, gear: P.gearCmd, flaps: P.flapCmd });
// After mission.start(): what a checkpoint gives back for free (a full tank, a cool engine) is not given here.
export function likeBefore(P, c) {
  if (!c) return; P.fuel = c.fuel; P.temp = c.temp ?? P.temp; P.wear = c.wear || 0; P.setMass(); P.throttle = P.spool = c.thr; if (P.cfg.jet) P.setJet(Math.max(0.3, c.thr), false); else P.rpm = 450 + 2300 * c.thr; P.flaps = P.flapCmd = c.flaps || 0; if (c.gear) P.setGear(1, true);
}
// The same for a rocket flight (flight.js): its state now, without touching its last checkpoint.
export function snapRocket(f) { if (f.over || f.count > 0) return null; const was = f.saved; f.save(true); const s = f.saved; f.saved = was; return s; }
export function backInto(f, at) { const s = at.saved || at.cp; if (!s) return false; f.jump(s); if (at.cp) f.saved = at.cp; return true; }

// Can this still be opened? A save may be older than the game.
const PLACES = ['map', 'garage', 'paper', 'prop', 'globe', 'last', 'free', 'freejet', 'own', 'lander', 'probe'];
export const known = at => !!at && ['go', 'plane', 'rocket'].includes(at.k) && (PLACES.includes(at.id) || !!stepOf(at.id));
