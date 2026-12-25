// The rocket workshop's brain: what a stack of parts will do, worked out before it flies. Push, weight, speed and balance
// use the formulas of rocket.js, so a warning here is what the flight really does. No drawing: this also runs in Node.
// The order of the parts counts there just as it does here: fins on top turn the rocket round, an engine above its tank
// roasts it, cargo outside its shells breaks.
//
//   inspect(ids, 'm6')   everything the gauges show, and the pencil notes, most important first
//   align(ids, plan)     how a build fits on the dashed plan · spotFor(id, ids): a sensible place for a part
//   tidy(ids)            the build in the order the flight expects (fins and boosters just before the part they hang on)
//   turn(B, angle, …)    how air swings the rocket round its balance pin (the shake test)
import { PARTS, BUILDS, makeStack, weigh, lowest, inShells, pointed } from './parts.js';
import { G0, AIR_P, density, SPACE } from './rocket.js';
import { LOW_ORBIT } from './orbit.js';
import { R as RE } from './planet.js';

export const MAX_H = 26;          // the tallest stack that fits under the pad's tower (m)
export const HOME = ['m4', 'm5', 'm6'];                                           // somebody wants this rocket back
export const CARGO = { m7: 'glasssat', m8: 'glasssat', m11: 'capsule', m12: 'lander' };   // what the trip is for
// Side pushes of the air, as in Rocket.step(): how strong (per Pa and slope) and where they act.
export const AIR = { nose: 5.2, noseY: 1.2, fins: 17, finsY: 0.9, flank: 0.9, damp: [5, 17], steady: 0.25 };

// ---------- The tray ----------
export const GROUPS = [
  { id: 'points', name: 'Points', parts: ['nose', 'fairing', 'fairing_base'] },
  { id: 'tanks', name: 'Tanks', parts: ['tank_s', 'tank_l'] },
  { id: 'engines', name: 'Engines', parts: ['solid', 'engine_l', 'engine_3', 'engine_v'] },
  { id: 'sides', name: 'Fins and boosters', parts: ['fins', 'booster'] },
  { id: 'special', name: 'Special', parts: ['chutepack', 'decoupler', 'glasssat', 'capsule', 'service', 'lander', 'probe'] },
];
// How many of each part lie on the tray of a mission; without one, everything, without end.
export function trayOf(mission) {
  const n = {}, b = BUILDS[mission]; if (!b) { for (const id in PARTS) n[id] = Infinity; return n; }
  for (const id of [...b.stack, ...b.extra]) n[id] = (n[id] || 0) + 1; return n;
}

// ---------- What kind of thing a part is ----------
const RANK = { split: 0, engine: 1, tank: 2, ring: 3, cargo: 4, service: 4.2, crew: 4.4, cover: 5, chute: 6, point: 7 };
export function kindOf(id) {
  const d = PARTS[id]; if (d.side) return 'side'; if (d.split) return 'split'; if (d.cover) return 'cover';
  if (id === 'fairing_base') return 'ring'; if (id === 'nose') return 'point'; if (id === 'chutepack') return 'chute';
  if (id === 'capsule') return 'crew'; if (id === 'service') return 'service'; if (id === 'glasssat' || id === 'lander' || id === 'probe') return 'cargo';
  return d.engine ? 'engine' : 'tank';
}
const fragile = id => id === 'glasssat' || id === 'lander';
const liquidFuel = p => p.prop > 0 && !PARTS[p.id].side && !['solid', 'ion'].includes(PARTS[p.id].engine?.kind);

// ---------- Numbers ----------
export const pressure = alt => AIR_P * density(alt) / 1.225;
export const pushAt = (id, alt = 0, n = 1) => { const e = PARTS[id].engine; return n * Math.max(0, e.F - pressure(alt) * e.ae); };
export const flow = id => { const e = PARTS[id].engine; return e.F / e.ve; };   // kg of fuel a second at full throttle

// Split the stack where it lets go. Each stage: its parts, main engine, what it can burn, the speed it adds (the rocket
// equation, like speedGain in parts.js; but fuel no engine can drink counts as weight) and its push.
export function stagesOf(parts) {
  const out = []; let rest = parts, at = 0;
  while (rest.length) {
    const s = lowest(rest), engines = s.filter(p => PARTS[p.id].engine && !PARTS[p.id].side), main = engines[0] || null, boost = s.find(p => p.id === 'booster') || null, m = weigh(rest).m, kind = main && PARTS[main.id].engine.kind;
    const fuel = !main ? 0 : kind === 'liquid' ? s.filter(liquidFuel).reduce((a, p) => a + p.prop, 0) : main.prop, lit = !!main && fuel > 0, burn = lit ? fuel + (boost ? boost.prop : 0) : 0;
    out.push({ parts: s, at, main, engines, boost, m, lit, fuel, dv: lit ? PARTS[main.id].engine.ve * Math.log(m / (m - burn)) : 0, push: alt => lit ? pushAt(main.id, alt) + (boost ? pushAt('booster', alt, 2) : 0) : 0, secs: lit ? fuel / flow(main.id) : 0, dry: weigh(s).m - burn });
    at += s.length; rest = rest.slice(s.length);
  }
  return out;
}

// Straight up at full throttle, fuel, air and gravity as in Rocket.step(). top: how high it is when its last fire stops (m); the
// air ends a little under SPACE. weak: the stage that sinks while it still pushes (alone: once its boosters are empty), with
// its push and weight (N) at that moment. Flown leaning over, as real trips are, such a stage falls back even sooner.
// lost: speed (m/s) that weight and air eat until it is out of the air. A rocket that hangs in the air burns fuel for nothing.
// apex: where it turns round (m).
// slowest: the stage that pushes least for its weight when it lights, with { stage, push, weight }.
const solidFire = x => x < 0.12 ? 0.9 + x * 0.8 : x < 0.55 ? 1 : 1 - (x - 0.55) * 1.15, boostFire = x => x < 0.75 ? 1 : 1 - (x - 0.75) * 1.6;   // x: share burnt
export function climb(stages, cd = 0.2, dt = 0.04) {
  let h = 0, v = 0, lost = 0, slowest = null;
  for (const s of stages) {
    if (!s.lit) continue; const e = PARTS[s.main.id].engine, solid = e.kind === 'solid', b = PARTS.booster.engine, full = s.boost ? s.boost.prop : 0; let m = s.m, fuel = s.fuel, extra = full, start = null;
    while (fuel > 0) {
      const p = pressure(h), g = G0 * (RE / (RE + h)) ** 2, k = solid ? solidFire(1 - fuel / s.fuel) : 1, burn = flow(s.main.id) * k * dt; let F = Math.max(0, e.F * k - p * e.ae); fuel -= burn; m -= burn;
      if (extra > 0) { const kb = boostFire(1 - extra / full), use = Math.min(extra, 2 * flow('booster') * kb * dt); F += 2 * Math.max(0, b.F * kb - p * b.ae); extra -= use; m -= use; if (extra <= 0) m -= weigh([{ ...s.boost, prop: 0 }]).m; }
      else start ||= { push: F, weight: m * g };
      if (fuel > s.fuel * 0.97 && (!slowest || slowest.stage !== stages.indexOf(s)) && (!slowest || F / (m * g) < slowest.push / slowest.weight)) slowest = { stage: stages.indexOf(s), push: F, weight: m * g };
      const drag = cd * Math.PI * density(h) * v * Math.abs(v) / 2 / m; if (h < SPACE) lost += (h <= 0 && F / m < g ? F / m : g + drag) * dt; v += (F / m - drag - g) * dt; if (h <= 0 && v < 0) v = 0; h += v * dt;
      if (v < 0 && h > 0) return { top: h, apex: h, lost, slowest, weak: { stage: stages.indexOf(s), alone: !!s.boost, ...start } };
    }
  }
  const top = h;   // no fire any more: it coasts on, and only the air still takes speed
  while (v > 0 && h < SPACE) { const drag = cd * Math.PI * density(h) * v * v / 2 / weigh(stages[stages.length - 1].parts.map(p => ({ ...p, prop: 0 }))).m; lost += drag * dt; v -= (drag + G0) * dt; h += v * dt; }
  const far = RE + h, apex = v > 0 ? 1 / (1 / far - v * v / (2 * G0 * RE * RE)) - RE : h;
  return { top, apex, lost, slowest, weak: null };
}

// The balance pin (where the weight balances) and the place where the air takes hold. lead: how far the weight is in
// front of it, in metres. Like an arrow, a rocket flies straight only if that is more than nothing.
export function balance(parts) {
  const W = weigh(parts), fins = parts.filter(p => p.id === 'fins').map(p => p.y + AIR.finsY), L = W.top;
  const c = AIR.nose + AIR.fins * fins.length, cp = parts.length ? (AIR.nose * (W.top - AIR.noseY) + AIR.fins * fins.reduce((a, y) => a + y, 0)) / c : 0;
  return { W, cm: W.cm, cp, lead: W.cm - cp, fins, L, stable: W.cm - cp > 0 };
}
// Turning speed gained per second (rad/s²) when the air streams past with push q (Pa) and speed V, the rocket leaning by a.
export function turn(B, a, w, q = 1500, V = 50) {
  const s = Math.sin(a), { W, L, fins } = B; if (!W.It) return 0;
  const M = AIR.nose * (W.top - AIR.noseY - W.cm) + AIR.flank * Math.abs(s) * L * (L / 2 + W.bottom - W.cm) + fins.reduce((t, y) => t + AIR.fins * (y - W.cm), 0);
  return (q * s * M - w * q * AIR.damp[fins.length ? 1 : 0] * W.cm * W.cm / Math.max(V, 8)) / W.It;
}

// ---------- Pencil notes ----------
// Each rule looks at X (see inspect) and says nothing or { title, text, fix, part (its place in ids) or miss (the part that is
// not there) and where: 'top' | 'bottom' }. soft: worth knowing, but it may fly. hold: it can't be rolled out at all.
const kN = f => f >= 9950 ? Math.round(f / 1000) : +(f / 1000).toFixed(1), low = id => PARTS[id].name.toLowerCase(), count = ['no', 'one', 'two', 'three', 'four', 'five'];
const RULES = {
  noengine: X => {
    const s = X.stages[0]; if (s.main) return;
    if (s.boost) return { miss: 'engine_3', where: 'bottom', title: 'Only helpers', text: 'Boosters help a main engine. There is no main engine.', fix: 'Put an engine between them.', hold: 'Boosters are helpers. Somebody has to be the boss!' };
    const up = X.stages.some(q => q.main); return { miss: X.mission === 'm4' ? 'solid' : 'engine_l', where: 'bottom', title: up ? 'No engine down here' : 'No engine', text: up ? 'The bottom half can’t push, so nothing leaves the ground.' : 'Nothing pushes. It would just stand there, like a statue.', fix: 'Put an engine at the very bottom.', hold: 'Three, two, one… nothing. No engine, no push!' };
  },
  nofuel: X => { const s = X.stages[0]; if (!s.main || s.lit) return; return { part: X.at(s.main), title: 'Nothing to burn', text: 'This engine has no tank to drink from.', fix: 'Put a tank right above it.', hold: 'Three, two, one… cough. An engine without fuel is only a heavy bell.' }; },
  loose: X => { const t = X.ids.length - 1; if (!PARTS[X.ids[t]].split) return; return { part: t, title: 'Nothing to let go', text: 'This ring holds two stages together. There is nothing above it.', fix: 'Put the next stage on top of the ring.', hold: 'The ring let go. Of nothing. Put something on top of it first.' }; },
  noring: X => { const i = X.ids.findIndex((id, k) => id === 'fairing' && !X.ids.slice(X.ids.lastIndexOf('decoupler', k) + 1, k).includes('fairing_base')); if (i < 0) return; return { part: i, title: 'Nothing to stand on', text: 'The shells can’t stand without the fairing ring below them.', fix: 'Put the fairing ring under the shells.', hold: 'Clack! The shells fell off: they need the fairing ring to stand on.' }; },
  roast: X => { for (const s of X.stages) { if (!s.main) continue; if (kindOf(s.main.id) !== 'engine') continue; const k = s.parts.slice(0, s.parts.indexOf(s.main)).find(p => !PARTS[p.id].side); if (k) return { part: X.at(s.main), title: 'Hot seat', text: `Its flame would roast the ${low(k.id)} below.`, fix: 'The engine goes to the bottom, under its tank.' }; } },
  vacuum: (X, late) => {   // a wide bell at the ground: with the first notes if it can hardly lift, else further down
    const s = X.stages[0], e = PARTS[s.main.id].engine; if (!e.vac || (X.twr < 1.2) === !!late) return; const up = X.push < X.weight * 1.02;
    return { part: X.at(s.main), title: 'Wrong bell down here', text: `Thick air squeezes its flame: ${kN(pushAt(s.main.id))} kN of push instead of ${kN(e.F)}.${up ? ' Too weak!' : ''}`, fix: 'Use a small bell at the ground. The wide one is for space.' };
  },
  heavy: X => {
    if (X.push >= X.weight * 1.02 || PARTS[X.stages[0].main.id].engine.vac) return; const plan = BUILDS[X.mission]?.stack || [], w = p => PARTS[p.id].dry * p.n + p.prop, odd = X.parts.filter(p => !plan.includes(p.id)), pool = (odd.length ? odd : X.parts).filter(p => p !== X.stages[0].main), big = (pool.length ? pool : X.parts).reduce((a, p) => w(p) > w(a) ? p : a);
    const help = plan.includes('booster') && !X.stages[0].boost, small = plan.includes('engine_3') && X.stages[0].main.id !== 'engine_3'; return { part: X.at(small ? X.stages[0].main : big), title: 'Too heavy', text: X.push < X.weight ? `${pair(X.push, X.weight)[0]} kN of push can’t lift ${pair(X.push, X.weight)[1]} kN of weight.` : 'Push and weight are the same. It would hang there and burn its fuel for nothing.', fix: small ? 'Put the engine with three bells at the bottom.' : help ? hangThem(X) : 'Take something heavy off, or give it more push.' };
  },
  // It lifts off, but later a fire has to carry more than it can: it sinks back with its engine roaring.
  weak: X => {
    const w = X.climb.weak, plan = BUILDS[X.mission]?.stack || []; if (!w || !w.push || X.twr < 1.02 || (X.twr < 1.2 && plan.includes('booster') && !X.stages[0].boost)) return; const s = X.stages[w.stage], big = s.parts.find(p => p.id === 'tank_l'), swap = w.stage > 0 && big && !X.stages.slice(0, w.stage).some(q => q.parts.some(p => p.id === 'tank_l')), [a, b] = pair(w.push, w.weight);
    return { part: X.at(swap ? big : s.main), title: w.alone ? 'Weak on its own' : `Stage ${w.stage + 1} is too weak`, text: w.alone ? `Once the boosters are empty, ${a} kN of push must carry ${b} kN. Down it comes!` : `It pushes with ${a} kN but has to carry ${b}. It sinks back down, engine roaring.`, fix: swap ? 'Swap the tanks: the large one goes to the bottom.' : w.alone && plan.includes('engine_3') && s.main.id !== 'engine_3' ? 'Put the engine with three bells at the bottom.' : 'Take something heavy off, or give it a stronger engine.' };
  },
  crawl: X => {   // it lifts, but only just. A big rocket without its boosters or its big engine never gets out of the thick air like that
    const plan = BUILDS[X.mission]?.stack || [], main = X.stages[0].main, boost = plan.includes('booster') && !X.stages[0].boost, small = plan.includes('engine_3') && main.id !== 'engine_3', sure = boost || small; if (X.twr < 1.02 || X.twr >= (sure ? 1.2 : 1.12) || PARTS[main.id].engine.vac) return;
    return { part: X.at(main), soft: !sure, title: sure ? 'Too slow a start' : 'Slow start', text: `Its push is only ${X.twr.toFixed(2)} times its weight. While it creeps up, it burns fuel just to stay in the air.`, fix: boost ? hangThem(X) : small ? 'Put the engine with three bells at the bottom.' : 'It works. With less weight it would jump up.' };
  },
  // Solid motors can't be stopped: lit high up, they throw the rocket far past the top. No such trip ever reached the Moon.
  strapped: X => { const s = X.stages.slice(1).find(q => q.boost); if (!s) return; return { part: X.at(s.boost), soft: !X.mission, title: 'Boosters too high', text: 'They belong to the start: that is when the rocket is heaviest.', fix: 'Hang them at the bottom.' }; },
  // A solid motor cannot steer: it cartwheels. A small liquid rocket tumbles when its fire stops in the thick air. But if
  // the fire lasts until the air is gone, or the next stage takes over (the fins fall away with the first one anyway), the
  // swivelling engine is enough: so big rockets fly without fins.
  nofins: X => { if (X.has('fins')) return; const g = PARTS[X.stages[0].main.id].engine.gimbal; return { miss: 'fins', where: 'bottom', soft: X.steers, title: 'No fins', text: X.steers ? 'It can fly without: the engine swivels to hold it straight. Fins do that all by themselves.' : g ? 'Only the engine holds it straight. When the fire stops, it tumbles.' : 'An arrow without feathers! One puff of wind and it cartwheels.', fix: 'Hang the fins at the bottom.' }; },
  finstop: X => { if (X.bal.lead > 0) return; let k = -1; X.ids.forEach((id, i) => { if (id === 'fins' && X.parts[i].y > 0.01 && X.parts[i].y + AIR.finsY > X.bal.cm - 0.6) k = i; }); if (k < 0) return; return { part: k, title: 'Fins too high', text: 'Air drags fins to the back. Up here they turn the whole rocket round!', fix: 'Fins go to the bottom, like the feathers of an arrow.' }; },
  tail: X => { if (X.bal.lead > 0 || !X.has('fins')) return; return { pin: true, soft: X.steers, title: 'Heavy tail', text: X.steers ? 'The weight sits behind the fins. Only the swivelling engine holds it straight.' : 'The weight sits behind the fins. Such an arrow turns round.', fix: 'Put more on top, or take weight off the bottom.' }; },
  nocargo: X => {
    const c = CARGO[X.mission]; if (!c || X.has(c)) return; const [title, text, fix] = { glasssat: ['Nothing on board', 'Maya’s glass lantern is still on the tray.', 'Put it on the fairing ring, under the shells.'], capsule: ['Nobody on board', 'The capsule is still on the tray.', 'It goes to the very top.'], lander: ['No lander', 'And what is going to land on the Moon?', 'Put the lander on the fairing ring, under the shells.'] }[c]; return { miss: c, where: 'top', title, text, fix };
  },
  bare: X => {
    for (let i = 0; i < X.ids.length; i++) {
      const id = X.ids[i]; if (!fragile(id) || X.covered(i)) continue; const out = X.has('fairing');
      return { part: i, title: out ? 'Outside the shells' : id === 'lander' ? 'Bare foil' : 'Bare glass', text: id === 'lander' ? 'Rushing air tears its thin gold foil to shreds.' : `Rushing air cracks it: ${GLASS} km/h is enough.`, fix: out ? `Put the ${low(id)} between the ring and the shells.` : 'Close the fairing over it. The shells stand on their ring.' };
    }
  },
  nochute: X => { if (!HOME.includes(X.mission) || X.ids.some(id => PARTS[id].chute)) return; return { miss: 'chutepack', where: 'top', title: 'No parachute', text: 'What goes up comes down. This one comes down hard!', fix: 'Pack the parachute under the nose cone.' }; },
  behind: X => { const n = X.stages.length; if (n < 2) return; const i = X.ids.findIndex((id, k) => (PARTS[id].chute && !X.chuteOnTop && (!X.mission || HOME.includes(X.mission)) || id === CARGO[X.mission]) && k < X.stages[n - 1].at); if (i < 0) return; return { part: i, title: 'Left behind', text: `The ${low(X.ids[i])} falls away with an empty stage.`, fix: 'Move it up, above the last decoupler.' }; },
  flop: X => { const i = X.ids.indexOf('chutepack'); if (X.mission !== 'm12' || i < 0) return; return { part: i, soft: X.speed >= X.need && i < X.ids.lastIndexOf('decoupler'), title: 'Flop!', text: 'No air on the Moon. Parachutes just flop!', fix: 'Leave it on the tray. Up there it is only weight.' }; },
  blunt: X => {   // with a capsule on board, the capsule is the point: see hat
    const t = X.top; if (['nose', 'fairing', 'capsule'].includes(t.id) || (fragile(t.id) && !X.has('fairing')) || (X.mission === 'm11' && X.has('capsule'))) return; const i = X.ids.lastIndexOf('nose');
    const soft = X.speed >= X.need * (X.need < ORBIT ? 1.02 : 1.25);   // speed counts what the air takes: some rockets are strong enough all the same (2% to spare, or it hangs on the length of a picture). Into orbit it takes much more: the air goes on braking on the way to the top
    if (i >= 0) return { part: i, soft, title: 'Point in the wrong place', text: 'The nose cone should meet the air first.', fix: 'Move it to the very top.' };
    return { part: X.at(t), soft, where: 'top', title: 'Flat top', text: 'Air piles up on it like on a wall, and that eats your speed.', fix: 'Put a pointed nose on top.' };
  },
  dead: X => { for (const s of X.stages) if (s.engines.length > 1) return { part: X.at(s.engines[1]), soft: X.speed >= X.need * 1.12, title: 'Dead weight', text: 'This engine can’t light: nothing lets go below it.', fix: (trayOf(X.mission).decoupler || 0) > X.ids.filter(id => id === 'decoupler').length ? 'Put a decoupler under it. Or leave the engine out.' : 'Take this engine off. One fire is enough here.' }; },
  // Above a decoupler, with neither engine nor tank: once the lower stage is gone, nothing pushes. On a rocket of your own that may be the plan.
  idle: X => { const s = X.mission && X.stages.slice(1).find(q => !q.main && !q.parts.some(p => kindOf(p.id) === 'tank')), p = s && s.parts.find(q => !PARTS[q.id].side); if (!p) return; if (PARTS[p.id].split) return { part: X.at(p), soft: true, title: 'One ring too many', text: 'Two decouplers in a row. The first one already lets go.', fix: 'Take one of them off.' }; const can = ['m6', 'm7', 'm11'].includes(X.mission) && X.speed >= X.need; return { part: X.at(p), soft: can, title: 'No engine up here', text: can && X.mission !== 'm11' ? 'After the first stage it only coasts, like a thrown ball.' : can ? 'The stage below must do it all: there, round the Moon and home. Don’t drop it early!' : 'When the lower stage falls away, nothing pushes the rest.', fix: X.mission === 'm11' ? 'Put the service module under the capsule. It has an engine.' : 'Put an engine and a tank above the decoupler. Or leave the decoupler out.' }; },
  thirsty: X => {
    for (const s of X.stages) { const t = s.parts.find(p => kindOf(p.id) === 'tank'); if (!t || (s.main && PARTS[s.main.id].engine.kind === 'liquid')) continue; return { part: X.at(t), soft: X.speed >= X.need * 1.12, title: 'Full but useless', text: s.main ? 'A solid motor brings its own fuel. This tank is only weight.' : 'There is no engine up here to drink from this tank.', fix: s.main ? 'Take the tank off, or use a liquid engine.' : 'Put an engine under it.' }; }
    for (const s of X.stages.slice(1)) if (s.main && !s.lit) return { part: X.at(s.main), title: 'Nothing to burn', text: 'This engine has no tank to drink from.', fix: 'Put a tank right above it.' };
  },
  vacuum2: X => RULES.vacuum(X, true),
  poke: X => { const i = X.ids.lastIndexOf('fairing'); if (i < 0) return; const f = X.parts[i], a = X.ids.lastIndexOf('fairing_base', i), over = X.parts.slice(a + 1, i).find(p => p.y + PARTS[p.id].h > f.y + PARTS.fairing.h + 0.05); if (over) return { part: X.at(over), soft: X.mission !== 'm12' && !X.parts.slice(a + 1, i).some(p => fragile(p.id) && p.y + PARTS[p.id].h > f.y + PARTS.fairing.h + 0.05), title: 'Too tall', text: 'It pokes out of the shells.', fix: 'Put less under the fairing.' }; },
  slow: X => {
    if (!X.need || X.speed >= X.need) return; const w = X.climb.slowest;
    if (X.toll > 20 && X.speed + X.toll >= X.need && w && w.push < w.weight * 1.3) {   // enough fuel, but a stage that hardly carries itself hangs in the air and burns it for nothing
      const s = X.stages[w.stage], big = s.parts.find(p => p.id === 'tank_l'), swap = w.stage > 0 && big && !X.stages.slice(0, w.stage).some(q => q.parts.some(p => p.id === 'tank_l')), [a, b] = pair(w.push, w.weight);
      return { part: X.at(swap ? big : s.main), title: `Stage ${w.stage + 1} hangs in the air`, text: `${a} kN of push for ${b} kN of weight: it burns ${Math.round(X.toll)} m/s only to stay up. ${Math.floor(X.speed)} are left, and the trip needs ${X.need}.`, fix: swap ? 'Swap the tanks: the large one goes to the bottom.' : 'Take something heavy off, or give it a stronger engine.' };
    }
    return { gauge: 'speed', title: 'Not enough speed', text: `It reaches ${Math.floor(X.speed)} m/s. The trip needs ${X.need}.`, fix: X.stages.length < stagesOf(makeStack(BUILDS[X.mission].stack).parts).length ? 'Add a decoupler and one more stage: then the empty half can fall away.' : 'More fuel, or less weight.' };
  },
  // Into orbit it takes two pushes, and the first stage burns until it is empty, in one go.
  single: X => { if (X.need < ORBIT || X.speed < X.need || X.stages.filter(s => s.lit).length > 1) return; return { miss: 'decoupler', where: 'top', title: 'Only one push', text: 'Orbit takes two: up, then sideways at the top. One stage burns it all on the way up.', fix: 'Add a decoupler and a second stage.' }; },
  // A weak engine that has to close the ring round the Earth: the ship sinks while it speeds up. secs: how long that takes. In
  // the test flights (tools/builds.mjs) up to 24 s came through, but only with speed to spare: sinking costs some.
  lazy: X => {
    if (X.need < ORBIT) return; let v = 0; const i = X.stages.findIndex((s, k) => { if (k && s.lit && v < ORBIT && s.push(LOW_ORBIT) < 0.6 * s.m * G0) return true; v += s.dv; return false; }); if (i < 0) return;
    const s = X.stages[i], e = PARTS[s.main.id].engine, secs = s.m / flow(s.main.id) * (1 - Math.exp((v - ORBIT) / e.ve)), hard = secs > 24.5 || X.speed < X.need * 1.03, tank = s.parts.find(p => kindOf(p.id) === 'tank'), own = !X.has('engine_v') && (trayOf(X.mission).engine_v || 0) > 0;
    return { part: X.at(tank || s.main), soft: !hard, title: hard ? `Stage ${i + 1} is too weak` : 'A gentle push', text: hard ? secs > 24.5 ? `At the top it needs ${Math.round(secs)} seconds to get fast enough. It sinks all that time, and half its push only holds it up.` : `While it speeds up at the top, it sinks, and that costs speed. ${Math.floor(X.speed)} m/s are too few for such a gentle push.` : `Stage ${i + 1} pushes with only ${(s.push(LOW_ORBIT) / s.m / G0).toFixed(1)} times its weight. While it speeds up, it sinks.`, fix: own ? 'Give this tank its own stage, with the vacuum engine.' : tank ? 'Move this tank down, to a stronger engine.' : 'Make it lighter.' };
  },
  // Worth knowing, but it flies.
  hat: X => {
    const c = X.mission === 'm11' ? X.ids.indexOf('capsule') : -1, on = c < 0 ? -1 : X.ids.findIndex((id, k) => k > c && !PARTS[id].side), nose = X.ids[on] === 'nose';   // whatever sits on the capsule stays there, and then the shield doesn't work
    if (on > 0) return { part: nose ? on : c, title: nose ? 'No hat, please' : 'Capsule to the top!', text: nose ? 'The capsule must fall home shield first. With a point on its head it burns up.' : `It must fall home alone, shield first. With the ${low(X.ids[on])} on its head it burns up.`, fix: nose ? 'Leave the nose cone on the tray. The capsule is its own nose.' : 'Move the capsule to the very top.' };
    const i = X.ids.lastIndexOf('nose'), k = i < 1 ? null : X.ids.slice(0, i).reverse().find(id => !PARTS[id].side); if (!['fairing', 'capsule'].includes(k)) return;
    return { part: i, soft: true, title: 'Two hats', text: k === 'capsule' ? 'The capsule already parts the air by itself.' : 'The shells already have a point.', fix: 'You can leave the nose cone on the tray.' };
  },
  noease: X => { if (X.mission !== 'm5' || PARTS[X.stages[0].main?.id]?.engine.kind !== 'solid') return; return { part: X.at(X.stages[0].main), soft: true, title: 'No throttle', text: 'A solid motor burns as it likes. You can’t ease off in the thick air.', fix: 'The liquid engine can.' }; },
  spare: X => { const i = X.ids.indexOf('chutepack'); if (i < 0 || !['m7', 'm8'].includes(X.mission)) return; return { part: i, soft: true, title: 'Not needed', text: 'Nobody comes home on this trip. The parachute is only weight.', fix: 'You can leave it on the tray.' }; },
  splat: X => { if (X.mission || X.ids.some(id => PARTS[id].chute)) return; return { miss: 'chutepack', where: 'top', soft: true, title: 'No parachute', text: 'It will come down faster than you like.', fix: 'Pack a parachute under the nose.' }; },
};
export const NOTES = Object.keys(RULES);
const ORBIT = BUILDS.m8.need, hangThem = X => X.has('booster') ? 'Hang the two boosters at the bottom.' : 'Hang the two boosters beside it.';   // ORBIT: the speed that closes the ring round the Earth
// Two forces side by side: one digit more if they would look the same.
const pair = (a, b) => kN(a) === kN(b) ? [(a / 1000).toFixed(1), (b / 1000).toFixed(1)] : [kN(a), kN(b)];
// What one note already says, the others keep quiet about (the soft ones hush nobody). Without a working engine nothing about the flight is known yet.
const NOFIRE = ['vacuum', 'heavy', 'weak', 'crawl', 'nofins', 'tail', 'vacuum2', 'slow', 'single', 'lazy', 'thirsty', 'roast', 'dead', 'idle', 'noease'], HUSH = { noengine: ['nofuel', ...NOFIRE], nofuel: NOFIRE, noring: ['bare', 'blunt', 'poke'], nocargo: ['blunt', 'idle'], vacuum: ['heavy', 'weak', 'crawl', 'vacuum2', 'lazy'], heavy: ['thirsty', 'slow', 'crawl', 'strapped', 'lazy'], weak: ['slow', 'crawl', 'strapped', 'lazy'], crawl: ['strapped', 'lazy'], slow: ['lazy'], strapped: ['lazy'], finstop: ['tail'], roast: ['tail', 'blunt', 'finstop'], loose: ['blunt', 'slow', 'idle'], dead: ['slow'], idle: ['slow'], flop: ['blunt'], blunt: ['hat'] };
// The wind that breaks the glass satellite (rocket.js: 400 Pa on bare glass in the thick air), in km/h near the ground.
export const GLASS = Math.round(Math.sqrt(2 * 400 / 1.225) * 3.6);

// How a mission's own plan climbs, to compare with.
const USUAL = {}, usual = id => { if (!USUAL[id]) { const s = stagesOf(makeStack(BUILDS[id].stack).parts); USUAL[id] = { speed: s.reduce((a, x) => a + x.dv, 0), climb: climb(s) }; } return USUAL[id]; };

// Look a build over. ids: parts bottom first, as in BUILDS. mission: 'm4' ... or null for a rocket of your own.
export function inspect(ids, mission = null) {
  const { parts, h } = makeStack(ids), stages = stagesOf(parts), bal = balance(parts), b = BUILDS[mission], main = parts.filter(p => !PARTS[p.id].side);
  const X = {
    ids, mission, parts, h, stages, bal, m: bal.W.m, weight: bal.W.m * G0, push: stages.length ? stages[0].push(0) : 0, speed: stages.reduce((a, s) => a + s.dv, 0), need: b?.need || 0, trip: mission === 'm12' ? 'a Moon landing' : b?.trip || '',
    has: id => ids.includes(id), at: p => parts.indexOf(p), top: main.reduce((a, p) => !a || p.y + PARTS[p.id].h > a.y + PARTS[a.id].h + 0.01 ? p : a, null),
    covered: i => inShells(parts, i),
  };
  X.twr = X.weight ? X.push / X.weight : 0; X.lifts = X.push > X.weight * 1.02; X.climb = climb(stages, pointed(parts) ? 0.2 : 0.75); X.steers = !!stages[0]?.main && PARTS[stages[0].main.id].engine.gimbal > 0 && (!!stages[1]?.lit || X.climb.top > 0.6 * SPACE) && mission !== 'm5';   // a swivelling engine all the way out of the air (in Mission 5 it is switched off half way)
  // What weight and air eat, more than on the plan's own trip, is missing at the end: it comes off the stage that wastes it. On a
  // trip straight up, how high it gets tells that best (height grows with the square of the speed).
  const P = usual(b ? mission : 'm8'); X.toll = Math.max(0, X.need && X.need < ORBIT ? X.speed - P.speed * Math.sqrt(X.climb.apex / P.climb.apex) : X.climb.lost - P.climb.lost); const waster = X.toll > 0.5 && (stages[X.climb.slowest?.stage] || stages.find(s => s.lit)); if (waster) { let left = X.toll; for (const s of [waster, ...stages]) { const k = Math.min(left, s.dv); s.dv -= k; left -= k; } X.toll -= left; X.speed -= X.toll; }   // more than that stage has: the others pay the rest
  X.chuteOnTop = stages.length > 0 && stages[stages.length - 1].parts.some(p => PARTS[p.id].chute); X.notes = [];
  if (!main.length) X.notes.push({ id: 'empty', title: 'An empty pad', text: 'There is nothing here to fly.', fix: 'Drag a part onto the mat.', hold: 'A lovely, empty launch pad. Put something on the mat first!', miss: null, where: 'bottom' });
  else for (const id of NOTES) { if (X.notes.some(n => !n.soft && HUSH[n.id]?.includes(id))) continue; const n = RULES[id](X); if (n) X.notes.push({ id: id === 'vacuum2' ? 'vacuum' : id, ...n }); }
  X.notes.sort((a, b) => !!a.soft - !!b.soft); X.steered = X.steers && !bal.stable && !X.notes.some(n => n.id === 'finstop');   // steered: only the engine holds it straight
  X.hold = X.notes.find(n => n.hold) || null; X.ready = !!main.length && !X.notes.some(n => !n.soft); return X;
}

// ---------- Fitting a build on the plan ----------
const HANG = { fins: 0, booster: 1 };
// Side parts just before the part they hang on, fins first: the format of BUILDS. Nothing above them: they hang on the top
// part. of: how to read the id, for lists of objects.
export function tidy(list, of = x => x) {
  const out = [], hangs = x => !!PARTS[of(x)].side; let side = []; const put = () => { out.push(...side.sort((a, b) => HANG[of(a)] - HANG[of(b)])); side = []; };
  for (const x of list) if (hangs(x)) side.push(x); else { put(); out.push(x); }
  if (side.length) { let k = out.length - 1; while (k >= 0 && hangs(out[k])) k--; const top = k >= 0 ? out.splice(k) : []; while (out.length && hangs(out[out.length - 1])) side.push(out.pop()); put(); out.push(...top); }
  return out;
}
// Heights of a list of parts as they are drawn: like layout() in parts.js, but shells without a ring stand on what is there.
export function stand(ids) { let y = 0, base = null; const ys = []; for (const id of ids) { const d = PARTS[id]; if (d.side) { ys.push(y); continue; } if (d.cover) { const b = base ?? y; ys.push(b); y = Math.max(y, b + d.h); base = null; continue; } ys.push(y); y += d.h; if (id === 'fairing_base') base = y; } return { ys, h: y }; }
const swaps = (a, b) => a === b || (kindOf(a) === kindOf(b) && ['engine', 'tank'].includes(kindOf(a)));
export { swaps as canStandIn };
// Slots, bottom first: { want (id on the plan or null), has (id on the mat or null) }. A part of the same kind may stand in.
export function align(ids, plan) {
  const n = ids.length, m = plan.length, D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => i && j ? 0 : i + j)), c = (a, b) => a === b ? 0 : swaps(a, b) ? 0.9 : 9;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + c(ids[i - 1], plan[j - 1]));
  const out = []; let i = n, j = m;
  while (i || j) {
    if (j && D[i][j] === D[i][j - 1] + 1) out.push({ want: plan[--j], has: null });
    else if (i && j && Math.abs(D[i][j] - D[i - 1][j - 1] - c(ids[i - 1], plan[j - 1])) < 1e-9) out.push({ want: plan[--j], has: ids[--i] });
    else out.push({ want: null, has: ids[--i] });
  }
  return out.reverse();
}
// Where a tapped part goes when no dashed shape waits for it: its place in ids.
export function spotFor(id, ids) {
  const k = kindOf(id), first = ids.findIndex(x => !PARTS[x].side); if (k === 'side') return id === 'fins' ? 0 : first < 0 ? ids.length : first;
  let a = 0; ids.forEach((x, i) => { if (PARTS[x].split) a = i + 1; }); while (a < ids.length && PARTS[ids[a]].side) a++;
  const up = ids.slice(a), has = up.some(x => kindOf(x) === 'engine'); if (k === 'engine' && !has) return a;
  const r = k === 'engine' || k === 'split' ? RANK.tank : RANK[k]; let at = a; up.forEach((x, i) => { if (!PARTS[x].side && RANK[kindOf(x)] <= r) at = a + i + 1; }); return at;
}

// ---------- When a flight went wrong ----------
// Which part to circle for a joke stamp, looking at the build itself first. Gives a note like those above, or null.
const STAMPS = { TOASTED: ['hat'], 'HOT SEAT': ['roast'], 'TORN FOIL': ['bare'], 'LAWN DART': ['nochute', 'behind'], 'EMPTY HANDED': ['nocargo', 'behind'], CARTWHEEL: ['nofins', 'finstop', 'tail'], WEATHERVANE: ['nofins', 'finstop', 'tail'], 'STILL HERE': ['noengine', 'nofuel', 'vacuum', 'heavy'], SHATTERED: ['bare'], SPLAT: ['nochute', 'behind', 'splat'], CRUMPLED: ['blunt'], 'DEAD WEIGHT': ['dead', 'loose'], 'RAN OUT OF PUSH': ['slow', 'vacuum', 'dead', 'blunt'], 'WHAT GOES UP': ['weak', 'slow', 'single', 'lazy', 'strapped', 'dead', 'crawl'], 'SKIMMED THE SKY': ['lazy', 'slow'], SLINGSHOT: ['lazy'], DRIFTING: ['slow', 'strapped', 'lazy'], 'NEW CRATER': ['flop', 'lazy'], ALMOST: ['weak', 'slow', 'dead', 'crawl', 'blunt', 'vacuum'] };
const POINTS = { 'TORN FOIL': 'fairing', 'LAWN DART': 'chutepack', SHREDDED: 'chutepack', SPLAT: 'chutepack', SHATTERED: 'fairing', CRUMPLED: 'nose', LITTERBUG: 'decoupler', 'DEAD WEIGHT': 'decoupler', CARTWHEEL: 'fins', TOASTED: 'capsule', 'BELLY FLOP': 'lander', 'TIPPED OVER': 'lander' };
export function culprit(stamp, X) {
  const s = String(stamp || '').toUpperCase().replace(/[^A-Z ]/g, '').trim(), want = STAMPS[s] || [], hard = X.notes.filter(n => !n.soft);
  const n = hard.find(q => want.includes(q.id)) || X.notes.find(q => want.includes(q.id)) || hard[0]; if (n) return n;
  const p = POINTS[s], i = p ? X.ids.lastIndexOf(p) : -1; return i >= 0 ? { id: 'pilot', part: i, fix: null } : null;
}
