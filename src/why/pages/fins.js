// What are the fins for? A rocket without fins falls over its own nose and cartwheels into the hay. Then it turns in the stream of a wind machine that blows from the front, as in flight,
// and the child slides a sleeve of fins along the hull until they bring the nose back: far behind the balance point. It may be launched at any time, with fins in the wrong place, too. How the air turns it: _weathercock.js (the same rules on the lawn and in the sky).
// The wind machine blows with 10 m/s. Frame: pad (metres). In a straight flight the stage climbs along (Ride in _lawn.js).
import * as THREE from 'three';
import { Arrow, lathe, matte, mesh, paint } from '../../garage/things.js';
import { Flecks } from '../../garage/air.js';
import { Cotton } from '../../view/cotton.js';
import { metals, toyRocket } from '../props.js';
import { HayCart, WindMachine } from './_fan.js';
import { TURN, TURN_GLSL } from './_air.js';
import { Chute, Ride, Straw, beside, clearSky, near, orSpace, still } from './_lawn.js';
import { BURN, STEP, V0, flight, flyStep, gust, onFins, onNose, start, turning, wrap } from './_weathercock.js';
import { clamp, smooth } from '../../sim/planet.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, D = PI / 180, PIV = 3.45, ARM = 1.05, PARK = 7.2, NOSE = 1.92;   // PIV: how high it hangs, ARM: from the balance point to the fins at the tail
const placeOf = f => f === null ? 'none' : f > 0.35 ? 'nose' : f < -0.3 ? 'tail' : 'middle', WHERE = { none: 'no fins', nose: 'at the nose', middle: 'in the middle', tail: 'at the tail' };

// Four fins on a sleeve that slides along the hull. Origin: where the air pushes on them, on average.
function finSet() {
  const g = new THREE.Group(), y = paint('#ffb81f'), o = paint('#f08a1c'), s = new THREE.Shape([[0.45, -0.2], [1.08, -0.52], [1.08, 0.04], [0.45, 0.5]].map(p => new THREE.Vector2(...p))), f = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 }).translate(0, 0, -0.035);
  mesh(lathe([[0.455, -0.22], [0.5, -0.2], [0.505, 0.4], [0.455, 0.42]], 36), y, g); for (const h of [-0.13, 0.32]) mesh(new THREE.TorusGeometry(0.505, 0.022, 8, 40).rotateX(PI / 2), o, g).position.y = h; for (let i = 0; i < 4; i++) mesh(f, y, g).rotation.y = i * PI / 2 + PI / 4; return g;
}
// The balance point: a round mark in black and white, bent round the hull.
function mark(r = 0.2, R = 0.522) {
  const g = new THREE.Group(), bend = geo => { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) + Math.sqrt(R * R - P.getX(i) ** 2)); geo.computeVertexNormals(); return geo; }, w = matte('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.15 }), k = matte('#20262e'); mesh(bend(new THREE.CircleGeometry(r, 40)), w, g, false);
  for (const i of [0, 2]) { const q = bend(new THREE.CircleGeometry(r, 14, i * PI / 2, PI / 2)); mesh(q.translate(0, 0, 0.006), k, g, false); } mesh(bend(new THREE.RingGeometry(r, r + 0.035, 40)).translate(0, 0, 0.004), k, g, false); return g;
}

export default {
  frame: 'pad', at: [33, 27], hour: 16.6, box: 14, title: 'What are the fins for?', limit: [40, 7, 30],
  view: { at: [2.7, 3.9, 0], w: 13.5, h: 9.4, az: -14, el: 5, fov: 38 },
  take: 'Air rushes past and pushes on the fins, far behind the balance point. That swings the nose back to the front, like <b>the feathers of an arrow</b>.',
  build(L) {
    const G = L.G, tall = () => innerWidth < innerHeight, low = () => innerHeight < 500 && !tall(), land = L.add(new THREE.Group()), p1 = V(), p2 = V(), p3 = V(), { steel, gold } = metals();
    const S = { mode: 'hold', a: 0, w: 0, x: 0, y: 0, f: null, wind: 0, blow: 0, hold: true, grab: null, s: start(), acc: 0, over: 0, lock: true, turns: 0, trips: 0, told: '', most: 0, nudged: 0, side: 1, H0: 0, vH: 0, tag: 0 };
    // ---------- What stands there ----------
    const fan = new WindMachine(land, { h: 6.95, reach: 2.7, r: 1.72 }), cart = new HayCart(land, { x: PARK, z: 0.1 }), arm = new THREE.Group(); arm.position.set(0, PIV, 0); land.add(arm); mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.05, 14).rotateX(PI / 2), steel, arm).position.z = -1.5; mesh(lathe([[0, 0], [0.2, 0], [0.22, 0.05], [0.12, 0.16], [0, 0.18]], 24).rotateX(-PI / 2), gold, arm).position.z = -0.52; mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 24), paint('#ffc22e'), arm).position.z = -2.7;
    const ship = L.add(new THREE.Group()), RK = toyRocket({ fins: false }), fins = finSet(); ship.add(RK, fins, mark()); fins.visible = false; const chute = new Chute(L.set, { r: 1.9, up: 3.2 }), puffs = new Cotton(land, 230, { shadow: true }), straw = new Straw(L.fx, 260), nose = new Arrow(L.set, '#ff4f2e', { r: 0.1 }), tail = new Arrow(L.set, '#3fae3a', { r: 0.12 }), RED = '#ff4f2e', GREEN = '#46b83c';
    const u = TURN(), air = L.fx.add(new Flecks(L.fx, { glsl: TURN_GLSL, uniforms: u, keep: true, size: innerWidth < 900 ? [15, 14] : [19, 16], life: 4, len: 0.028, width: 0.036, alpha: 0.6, px: 1.3, born: 'float a = r.x * 6.2832, q = sqrt(r.y); if (uJet > 0.5) { float y = first ? r.z * uTop : uTop - r.z * 0.35; if (fract(r.z * 7.31) < 0.45) return vec3((r.x - 0.5) * 3.1, y, (r.y - 0.4) * 0.9); return vec3(cos(a) * q * 1.66, y, sin(a) * q * 1.66); } return uC + vec3(cos(a) * q * 2.5, first ? 8.0 - r.z * 15.0 : 7.0 + r.z * 1.5, sin(a) * q * 2.2);', gone: 'uJet > 0.5 ? (p.y < 0.5 || length(p.xz) > 3.4) : p.y < uC.y - 7.0' })); air.mesh.visible = false; u.uTop.value = fan.low;
    // ---------- Controls ----------
    const slide = L.slider('left', { label: 'Fins', min: -100, max: 95, value: 95, fmt: v => WHERE[placeOf(v / 100)], keys: ['ArrowDown', 'ArrowUp', 'KeyS', 'KeyW'], ends: ['tail', 'nose'], onChange: v => put(v / 100) }), nudge = L.button('right', { label: 'Nudge it!', key: 'KeyN', hold: true, onDown: () => poke() }), go = L.button('right', { label: 'Light it!', key: 'Space', kind: 'gold big', hold: true, onDown: () => launch() }); L.show([slide, nudge, go], false);
    function put(f) { if (S.f !== f) { const old = placeOf(S.f); S.f = f; S.most = S.still = 0; if (placeOf(f) !== old || S.told !== 'tail') S.told = ''; if (S.free === false && placeOf(f) !== old && S.mode === 'hold') L.say(`Fins <b>${WHERE[placeOf(f)]}</b>. Nudge it!`); if (S.f !== null && S.mode === 'hold' && !S.hold && Math.abs(S.a) < 0.05) S.a += 0.05 * S.side; } fins.visible = f !== null; u.uHas.value = f === null ? 0 : 1; if (f !== null) u.uFin.value = f * ARM; }
    function poke(dir = 0) { if (S.mode !== 'hold' || S.hold || G.leaving) return; L.untag('pull'); const a = wrap(S.a); S.side = dir || (Math.abs(a) > 0.25 ? -Math.sign(a) : -S.side); S.w += S.side * (placeOf(S.f) === 'tail' ? 3.3 : 1.7); S.nudged++; S.still = 0; L.play('pop', 0.5, 0.8); }
    L.onDrag(RK, { can: () => S.mode === 'hold' && !S.hold && S.wind > 3, start: p => { S.from = Math.atan2(p.x, p.y - PIV) - S.a; S.grab = S.a; }, move: p => { if (S.mode !== 'hold') return; let a = Math.atan2(p.x, p.y - PIV) - S.from; a += Math.round((S.grab - a) / 2 / PI) * 2 * PI; S.grab = a; }, end: (p, tap) => { S.grab = null; if (tap) poke(); else { S.nudged++; S.w = clamp(S.w, -4, 4); S.still = 0; } } });
    L.onDrag(fins, { can: () => S.mode === 'hold' && !S.hold && S.free !== undefined, start: p => { S.slip = S.f * ARM - (p.x * Math.sin(S.a) + (p.y - PIV) * Math.cos(S.a)); }, move: p => slide.set(clamp((S.slip + p.x * Math.sin(S.a) + (p.y - PIV) * Math.cos(S.a)) / ARM * 100, -100, 95), true), end: () => {} });
    const pull = { start: () => { S.grab = S.a; }, move: (dx, dy) => { if (S.grab !== null) S.grab += (dx * Math.cos(S.a) + dy * Math.sin(S.a)) / (innerHeight / 7.6) / 1.75; }, end: () => { S.grab = null; S.nudged++; S.w = clamp(S.w, -4, 4); L.untag('pull'); } };
    /* the sleeve can be pulled along the hull, whichever way that points */ const sleeve = { start: () => { S.pull = true; }, move: (dx, dy) => { const a = L.G.screen(finAt(p1, 0)), b = L.G.screen(finAt(p2, 1)), ux = b.x - a.x, uy = b.y - a.y, d = (dx * ux + dy * uy) / Math.max(1, ux * ux + uy * uy); slide.set(slide.value + d / ARM * 100, true); }, end: () => { S.pull = false; } }, finAt = (out, up) => { const y = (S.f || 0) * ARM + up; return out.set(S.x + y * Math.sin(S.a), S.y - ride.H + y * Math.cos(S.a), 0.55); };
    // ---------- The camera ----------
    const view = { ...L.def.view, at: [...L.def.view.at] }, ride = new Ride(L, land, view), look = {
      lawn: () => ({ at: [tall() ? 1.4 : 2.7, tall() ? 4.2 : 3.9, 0], w: tall() ? 8 : 13.5, h: tall() ? 10.5 : 9.4, az: -14, el: 5, fov: 38 }),
      wind: () => beside(L, 0, 3.9, 6.8, { at: [0, low() ? 3.7 : 3.95, 0], w: tall() ? 5.2 : 7.4, h: low() ? 5.8 : 7, az: -12, el: 3.5, fov: 34 }),
      wild: () => { const y = PIV + S.s.y - ride.H; return near(L, { at: [S.x + 0.8, Math.max(low() ? 4.6 : 5.6, y + 0.4), 0], w: tall() ? 9 : 15, h: 13.5, az: -12, el: 5, fov: 40 }, 46); },
      up: () => { const y = PIV + S.s.y - ride.H, k = smooth(BURN + 0.2, BURN + 1.6, S.s.t); return beside(L, S.x, y, 7, { at: [S.x + 0.3, y - 0.5 - 1.6 * k, 0], w: tall() ? 6 : 9, h: 9 + 6 * k, az: -14, el: 4 + 10 * k, fov: 38 }); },
      down: () => { const y = S.y - ride.H; return beside(L, S.x, y + 1.6, 9, { at: [S.x, y + 0.6, 0], w: tall() ? 7.5 : 12, h: 13, az: -14, el: 13, fov: 38 }); },
      back: () => { const v = look.lawn(); v.at[0] += Math.max(0, cart.x - 4) * 0.62; return v; },
    };
    // ---------- Machine and flight ----------
    const blow = on => { S.blow = on ? V0 : 0; if (on) { air.fresh = true; S.hold = false; S.w = 0; S.a = L.stepId === 'wind' ? 0 : 0.05 * (S.side = -S.side); } }, still = () => { S.hold = true; S.blow = 0; S.grab = null; }, machine = on => { S.machine = on; fan.swing(on ? 0 : 1); if (!on) blow(false); L.play('servo', 0.4, on ? 0.8 : 1); };
    const busy = on => { go.enable(!on); nudge.enable(!on); slide.enable(!on); };
    const words = on => { if (S.free) L.say(on ? L.def.take : ''); };   // playing on after the answer: the words make room
    function launch() { if (S.lock || G.leaving || S.next) return; if (S.mode === 'chute') { home(); S.next = true; return; } if (S.mode !== 'hold') return; still(); fan.swing(1); S.mode = 'aim'; S.over = 0; busy(true); if (S.trips) L.say(''); words(false); nose.show(false); tail.show(false); L.untag('push', 'mid'); if (!fan.clear) L.play('servo', 0.5, 1.1); }
    function ignite() {
      S.mode = 'fly'; S.s = start(); S.b4 = [0, 0, 0]; S.q = flight(S.f); S.acc = S.H0 = S.puff = 0; S.turns = 0; S.a = S.w = 0; S.trips++; S.shown = 0; L.play('ignition', 0.6, 1.2); L.rig.shake = 2; ride.stop();
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, v = 5 + Math.random() * 4; puffs.spawn(Math.cos(a) * 0.5, 0.45, Math.sin(a) * 0.5, Math.cos(a) * v, 0.6 + Math.random(), Math.sin(a) * v, 0.4 + Math.random() * 0.3, 1.5 + Math.random() * 0.8, i % 5 ? '#ffffff' : '#ffe6bd', { grow: 2.6, drag: 2.4 }); }
    }
    const rest = () => { S.mode = 'hold'; S.hold = true; S.a = S.w = S.x = 0; S.y = PIV; S.wind = 0; chute.stow(); busy(false); air.mesh.visible = false; if (S.machine) fan.swing(0); };
    const home = async () => { S.mode = 'ride'; if (!await ride.to(0, clamp(ride.H / 60, 0.7, 1.5), S.machine ? look.wind : look.lawn)) return; rest(); words(true); if (S.next) { S.next = false; S.lock = false; launch(); } };
    // ---------- The script ----------
    const say = { nose: 'The air pushes the fins, and round it goes: it flies <b>backwards</b>. Slide the fins somewhere else!', middle: 'No help. At the <b>balance point</b> a push turns nothing. Slide the fins somewhere else!', tail: 'It <b>comes back</b>, however you turn it. Now launch it!' };
    L.script([
      { id: 'look', view, sec: 0, say: 'A rocket <b>without fins</b>. Light it!', until: () => S.mode === 'hay' && S.over > 0.9, hint: () => S.trips ? still(L) : `Press the yellow button${orSpace}.`, after: 9 },
      { id: 'wind', say: 'It fell over its own nose! This machine blows <b>from the front</b>, as in flight.', enter: () => { S.machine = true; L.show(go, false); S.lock = true; }, until: () => S.nudged > 0 && S.lies > 1, hint: () => S.wind > 8 ? 'Pull its nose to the side, or press <b>Nudge it!</b>' : 'It fell over its own nose! This machine blows <b>from the front</b>, as in flight.', after: 16, leave: () => L.untag('pull') },
      { id: 'why', say: 'The air pushes the nose <b>farther and farther round</b>. Fins must bring it back!', ok: 'Here are the fins' },
      { id: 'try', say: 'Four fins on a sleeve. <b>Slide them along</b>: where do they keep the nose in front?', enter: () => { still(); L.untag(); L.show(nudge, false); S.lock = true; const f = slide.value / 100; fins.visible = true; S.drop = 1; L.play('pop', 0.5, 0.9); L.wait(1.1).then(() => { put(f); return L.tween(1.05, k => { S.drop = 1 - k; }); }).then(() => { S.drop = 0; L.play('decouple', 0.5, 1.4); L.rig.shake = 0.4; for (let i = 0; i < 10; i++) puffs.spawn(Math.cos(i * 0.63) * 0.6, PIV + f * ARM, Math.sin(i * 0.63) * 0.6, Math.cos(i * 0.63) * 2.4, 0.3, Math.sin(i * 0.63) * 2.4, 0.14, 0.6, '#ffffff', { grow: 2, drag: 3 }); S.free = false; go.label('Launch it!'); L.show([slide, nudge, go]); S.lock = false; busy(false); L.grip('sleeve', () => finAt(p3, 0), sleeve, 'v'); return L.wait(1.2); }).then(() => { if (S.mode === 'hold' && S.free === false) blow(true); }); }, update: dt => { if (!S.pull && (S.mode !== 'hold' || slide.value < 75)) L.untag('sleeve'); if (!S.helped && L.st > 50 && S.mode === 'hold' && placeOf(S.f) !== 'tail') { S.helped = true; L.say('Slide them all the way down, to the <b>tail</b>!'); } }, until: () => !!S.done, hint: () => say[S.told] || (S.mode === 'hold' ? 'Nudge it. Or launch it, and see.' : still(L)), after: 11 },
    ]);
    rest(); S.y = PIV; L.wait(0).then(() => { S.lock = false; L.show(go); });
    return {
      S, launch, poke, fan, cart, ride, look, slide, put, air, u, G,
      free() { S.free = true; S.machine = true; L.show([slide, nudge, go]); },
      key(e, down) { if (down && !e.repeat && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !nudge.el.classList.contains('gone')) poke(e.code === 'ArrowLeft' ? -1 : 1); },
      update(dt, t) {
        S.dt = dt; let rate = 1; S.over += dt; const place = placeOf(S.f);
        if (S.mode === 'hold' || S.mode === 'aim') {
          S.wind += (S.blow - S.wind) * (1 - Math.exp(-dt * (S.blow ? 1.7 : 4))); if (S.machine && fan.over && !S.blow && S.mode === 'hold' && (L.stepId === 'wind' || S.free !== undefined && !S.lock)) { blow(true); if (L.stepId === 'wind') { L.show(nudge); L.say('Pull its nose a little to the side, and <b>let go</b>.'); L.grip('pull', () => p3.set(S.x + 1.5 * Math.sin(S.a), S.y - ride.H + 1.5 * Math.cos(S.a), 0), pull, 'h'); } }
          const n = Math.max(1, Math.ceil(dt / 0.004)), s = dt / n; for (let i = 0; i < n; i++) { S.w += (S.grab !== null ? (S.grab - S.a) * 900 - S.w * 55 : S.hold ? -wrap(S.a) * 46 - S.w * 11 : turning(S.a, S.wind, S.w, S.f) - S.w * 0.25) * s; S.a += S.w * s; }
          const a = Math.abs(wrap(S.a)); S.most = Math.max(S.most, a); S.still = Math.abs(S.w) < 0.5 ? S.still + dt : 0; S.lies = S.wind > 8 && a > 55 * D ? (S.lies || 0) + dt : 0; S.x = 0; S.y = PIV;
          // What it shows, told once for every place of the fins.
          if (S.mode === 'hold' && !S.hold && S.free === false && S.wind > 8 && S.told !== place && S.grab === null) { const seen = place === 'nose' ? a > 140 * D : place === 'middle' ? a > 60 * D && S.lies > 0.9 : S.most > 14 * D && a < 5 * D && S.still > 0.25; if (seen) { S.told = place; L.say(say[place]); L.play(place === 'tail' ? 'checkpoint' : 'miss', 0.4); } }
          if (S.mode === 'aim' && fan.clear && a < 0.06 && S.over > 0.25) ignite();
          if (!ride.busy) ride.ease(S.machine ? look.wind() : look.lawn(), 1 - Math.exp(-dt * 3));
        } else if (S.mode === 'fly') {
          const s = S.s, good = S.q.good; rate = !good ? 1 : s.t < 1.3 ? 1 : s.t < 2.55 ? 0.42 : s.t < BURN ? 0.8 : 1.35; S.acc += dt * rate; const was = s.vy;
          while (S.acc >= STEP) { S.acc -= STEP; S.b4 = [s.x, s.y, s.a]; flyStep(s, S.f); if (s.t < BURN) { S.puff += STEP * (good ? 34 : 27); if (S.puff > 1) { S.puff--; const ux = Math.sin(s.a), uy = Math.cos(s.a); puffs.spawn(s.x - ux * 2 + (Math.random() - 0.5) * 0.2, PIV + s.y - uy * 2, (Math.random() - 0.5) * 0.3, s.vx * 0.25 - ux * 5 + (Math.random() - 0.5), s.vy * 0.25 - uy * 5 + (Math.random() - 0.5), (Math.random() - 0.5), 0.34 + Math.random() * 0.18, 2.5 + Math.random() * 1.1, '#ffffff', { grow: 2.1, drag: 2.6 }); } } if (!good && s.vy < 0 && s.y < 0.25) break; }
          const k = S.acc / STEP, [bx, by, ba] = S.b4, high = by + (s.y - by) * k; S.x = bx + (s.x - bx) * k; S.y = PIV + high; S.a = ba + (s.a - ba) * k; S.w = s.w;   /* drawn between the last two steps */ const turns = Math.floor(s.rot / 2 / PI + 0.1); if (!good && turns > S.turns) { S.turns = turns; L.shout(turns === 1 ? 'Cartwheel!' : turns === 2 ? 'And another!' : 'Three!', '', 1.1); L.play('hoop', 0.35, 1 + turns * 0.12); }
          if (good) { const H = high * high / (high + 3.2), v = (H - S.H0) / Math.max(dt, 1e-3); S.H0 = H; S.vH = v; ride.lift(H); if (s.t > 1.36 && S.shown < 1) { S.shown = 1; L.pop('A gust!', p1.set(S.x - (tall() ? 1.5 : 2.4), S.y - H + 1.4, 0)); L.play('wind', 0.5, 1.5); } if (s.t > 1.92 && S.shown < 2) { S.shown = 2; L.pop('And another!', p1.set(S.x + (tall() ? 1.2 : 2.4), S.y - H + 1.4, 0)); L.play('wind', 0.5, 1.7); } }
          ride.ease(good ? look.up() : look.wild(), 1 - Math.exp(-dt * (good ? 5 : 4)));
          if (good && was > 0 && s.vy <= 0) { S.mode = 'chute'; S.over = 0; S.vy = 0; S.y = PIV + s.y; chute.pop(); L.play('chute', 0.6); L.shout('Straight as an arrow!', 'clean', 2); go.enable(true); S.a0 = wrap(S.a); }
          if (!good && s.vy < 0 && s.y < 0.25) { S.mode = 'hay'; S.over = 0; cart.x = S.x = S.q.x; cart.v = 0; S.a0 = wrap(S.a); S.y = PIV + 0.1; cart.hay.plop(9); cart.lv -= 2; L.play('puff', 0.7, 0.7); L.play('splash', 0.2, 0.6); straw.burst(S.x, cart.top - 0.5, 0.1, 130, 8, 5); L.rig.shake = 2; if (S.free === false) L.say(`<b>${['No', 'One', 'Two', 'Three', 'Four', 'Five'][Math.min(5, S.turns)]} cartwheel${S.turns === 1 ? '' : 's'}.</b> The fins sit ${WHERE[place]}: slide them somewhere else!`); }
        } else if (S.mode === 'chute') {
          S.vy += (-5.5 - S.vy) * (1 - Math.exp(-dt * 1.6)); S.y = Math.max(PIV + 1.2, S.y + S.vy * dt); S.a = S.a0 * Math.exp(-S.over * 3) + 0.1 * Math.sin(t * 1.9); ride.lift(Math.max(0, S.y - 5.5)); ride.ease(look.down(), 1 - Math.exp(-dt * 2.6)); if (S.over > 1.7) S.done = true; if (S.over > 2 && S.over - dt <= 2) words(true); if (S.y < PIV + 1.3 && S.over > 3) home();
        } else if (S.mode === 'hay') {   // it sticks in the hay and trembles; which way up, chance decides
          const up = Math.abs(S.a0) < PI / 2 ? 0 : PI * Math.sign(S.a0), k = Math.min(1, S.over / 0.16), e = up + 0.3 * Math.sign(S.a0 || 1) * (up ? -1 : 1); S.a = S.a0 + (e - S.a0) * k + 0.24 * Math.sin(S.over * 24) * Math.exp(-S.over * 4) * k; S.y = PIV + 0.1 + (0.12 - 0.45) * k; ride.ease(look.wild(), 1 - Math.exp(-dt * 4)); if (S.over > 1.25) { S.mode = 'back'; S.over = 0; S.a0 = S.a; L.play('jet', 0.12, 1.7); }
        } else if (S.mode === 'back') { S.x = cart.x; ride.ease(look.back(), 1 - Math.exp(-dt * 3)); if (cart.x < 4.3) { S.mode = 'hop'; S.over = 0; S.x0 = cart.x; S.y0 = S.y; S.a0 = S.a; cart.hay.plop(-5); straw.burst(cart.x, cart.top, 0.1, 50, 6, 3); L.play('servo', 0.25, 1.6); }
        } else if (S.mode === 'hop') { const k = Math.min(1, S.over / 0.66); S.x = S.x0 * (1 - k); S.y = S.y0 + (PIV - S.y0) * k + 7 * k * (1 - k); S.a = S.a0 + (-2 * PI * Math.round(1 + Math.max(0, S.a0) / 2 / PI) - S.a0) * k; ride.ease(S.machine ? look.wind() : look.lawn(), 1 - Math.exp(-dt * 3)); if (k >= 1) { rest(); words(true); L.play('touchdown', 0.35, 1.4); L.rig.shake = 0.5; } }
        // The cart hurries after what flies, to where it will come down.
        let goal = PARK; if (S.mode === 'fly' && !S.q.good) { const k = smooth(0.3, 0.85, S.s.t / S.q.t); goal = Math.max(2.8, S.s.x + S.s.vx * 0.3) * (1 - k) + S.q.x * k; } else if (S.mode === 'hay') goal = cart.x; else if (S.mode === 'back') goal = 3.4; const hurry = cart.drive(goal, dt, S.mode === 'back' ? { fast: 11, pull: 22 } : {}); if (hurry > 0.5 && (S.fume = (S.fume || 0) + dt) > 0.07) { S.fume = 0; p1.copy(cart.pipe).applyMatrix4(cart.b.matrixWorld).applyMatrix4(G.inv); puffs.spawn(p1.x, p1.y + ride.H, p1.z, cart.v * 0.3, 1.6, 0, 0.13, 0.9, '#d9d4cc', { grow: 2.6, drag: 2 }); } cart.update(dt, x => G.ground(x, 0.1) + ride.H); fan.update(dt, S.mode === 'hold' ? S.wind : 0);
        // The rocket, its fins and what the air does to them.
        const Y = S.y - ride.H, sa = Math.sin(S.a), ca = Math.cos(S.a); ship.position.set(S.x, Y, S.mode === 'hay' || S.mode === 'back' ? 0.1 : 0); ship.rotation.z = -S.a; RK.userData.flame.set(S.mode === 'fly' && S.s.t < BURN ? 1 : 0, 1, t); { const k = S.drop || 0, far = tall() ? 1.72 : 2.75, y = (S.f || 0) * ARM, q = k > 0.45 ? (1 - k) / 0.55 : 1, z = k > 0.45 ? 0 : 1 - k / 0.45; fins.position.set(far * (1 - q) ** 2 * (1 + q), k > 0.45 ? 0.1 + 0.12 * Math.sin(t * 2.2) * (1 - q) + 2.95 * Math.sin(q * PI / 2) : 3.05 + (y - 3.05) * z * z, 0); fins.rotation.y = k * (k < 1 ? 5 : 0) + (k === 1 ? t * 0.9 : 0); fins.scale.setScalar(tall() && k > 0.45 ? 0.75 + 0.25 * q : 1); if (k === 1) S.spin = fins.rotation.y; else if (k > 0) fins.rotation.y = (S.spin || 0) * k; }
        chute.g.position.set(S.x + sa * (NOSE - 0.1), Y + ca * (NOSE - 0.1), 0); chute.g.rotation.z = -S.a * 0.7; chute.update(dt);
        const flying = S.mode === 'fly' && S.q.good && S.s.t < BURN + 0.6, W = S.mode === 'hold' ? S.wind : 0, al = flying ? S.s.al : S.a, show = (flying && S.s.t > 1.2 || S.mode === 'hold' && !S.hold && S.wind > 6) && S.drop !== 1, v0 = flying ? V0 * 1.3 : W; let N = show ? onNose(al, v0) / (S.f === null ? 165 : 430) : 0, F = show ? onFins(al, v0, S.f) / (tall() ? 700 : 560) : 0; if (Math.abs(N) < (S.f === null ? 0.12 : 0.3)) N = 0; if (Math.abs(F) < 0.14) F = 0;
        // Arrows press from the side the wind comes from; red ones turn the nose away, green ones bring it back.
        const push = (A, y, r, f) => { if (!f) return A.show(false); const s = Math.sign(f), l = Math.abs(f); p2.set(S.x + sa * y - s * ca * (r + l + 0.06), Y + ca * y + s * sa * (r + l + 0.06), 0.35); A.set(p2, s * ca * l, -s * sa * l, 0); }; push(nose, 1.42, 0.3, N); push(tail, (S.f || 0) * ARM, 0.98, F); const c = (S.f || 0) < -0.05 ? GREEN : RED; if (S.col !== c) { S.col = c; tail.m.color.set(c); tail.m.emissive.set(c); }
        if (show && S.mode === 'hold' && (S.f === null || S.free === false)) { if (Math.abs(S.f === null ? N : F) > 0.3) L.tag('push', S.f === null ? 'push on the nose' : 'push on the fins', () => { const A = S.f === null ? nose : tail; return p3.copy(A.g.position); }, { side: (tall() ? (S.f === null ? nose : tail).g.position.x > S.x : S.a > 0) ? 'l' : 'r', col: S.f === null || c === RED ? '#ffb09c' : '#b9f2a8', gap: 10 }).fit = true; else if (Math.abs(S.f === null ? N : F) < 0.16) L.untag('push'); } else L.untag('push');
        // The air: in the stream of the machine, or streaming past in the sky.
        u.uT.value = t; u.uC.value.set(S.x, Y, 0); u.uA.value = al === S.a ? S.a : S.a; const jet = !flying; if (jet !== !!u.uJet.value) { u.uJet.value = jet ? 1 : 0; air.fresh = true; } u.uV.value = jet ? W : S.vH; u.uSide.value = flying ? gust(S.s.t) * rate * 1.3 : 0; air.d.uShare.value = jet ? 1 : 0.45; air.mesh.visible = jet ? W > 1.2 : S.vH > 2; air.d.uAlpha.value = (jet ? 0.6 : 0.42) * smooth(1.2, 5, u.uV.value);
        L.loop('rocket', S.mode === 'fly' && S.s.t < BURN ? 0.5 : 0, 1.05 + 0.12 * Math.sin(S.a)); L.loop('fan', W > 0.5 ? 0.35 * W / V0 : 0, 0.6 + 0.4 * W / V0); L.loop('wind', S.mode === 'fly' ? clamp(S.s.V / 40, 0, 1) * 0.35 : 0.1 * W / V0, 1);
        const m = S.mode === 'fly' && S.q.good || S.mode === 'chute' ? Math.round(S.y - PIV) : -1; if (m !== S.chip) { S.chip = m; L.score(m < 0 ? null : `<span>${m}&nbsp;m</span>`); } if (W > 6 && (S.bit = (S.bit || 0) + dt) > 0.11) { S.bit = 0; straw.burst(0, 0.12, 0, 1, 1.6, 7); } straw.update(dt); puffs.step(dt);
      },
      arrive() { clearSky(L); },
      dispose() { puffs.end(); },
    };
  },
};
