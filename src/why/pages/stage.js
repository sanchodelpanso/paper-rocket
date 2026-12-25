// Why throw half of the rocket away? Two rockets of Mission 6 race into the sky: the same engines, the same fuel, 1860 kg each. The striped one is tied together and drinks its upper tank through a pipe, so its lower
// engine burns on and lifts the empty half as well. Yours lets the lower half go when that is empty, and the upper engine, just as strong, has only half the weight to lift. A flag on the one that will fly higher, the race, a look at both from far away
// beside a fairground striker as high as the sky, then find the right moment oneself: too early throws good fuel away, too late flies without any push.
// The grey block under a weight arrow is the empty half: once that is gone, the two arrows differ by nothing else.
// Masses, thrust, fuel flow, air drag and gravity are those of the flights (sim/parts.js, sim/rocket.js), straight up. How much air the skin bears is left out here (page maxq): the race is about weight.
// Shown otherwise than it is: time nearly stands still until the empty half is dropped in the first race, coasting runs up to ten times faster, and seen from afar rockets and tower are drawn in the size of a map.
// Frame: pad (metres). The stage climbs along with your rocket (Ride in _lawn.js); what stands still in the world hangs in `land`.
import * as THREE from 'three';
import { Arrow, matte, mesh } from '../../garage/things.js';
import { Cotton } from '../../view/cotton.js';
import { metals } from '../props.js';
import { Ship } from '../ship.js';
import { Trail } from '../lines.js';
import { Bits } from './_tin.js';
import { Level, Springs, Striker, bow, stripes } from './_halves.js';
import { Chute, Hay, Ride, beside, clearSky, covered, near, orSpace, stand, still } from './_lawn.js';
import { PARTS } from '../../sim/parts.js';
import { AIR_P, density } from '../../sim/rocket.js';
import { G0, R, clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k, D = Math.PI / 180, LOW = ['fins', 'engine_l', 'tank_s', 'decoupler'], UP = ['engine_l', 'tank_s', 'chutepack', 'nose'];
const E = PARTS.engine_l.engine, FLOW = E.F / E.ve, FULL = PARTS.tank_s.prop, dry = ids => ids.reduce((m, id) => m + PARTS[id].dry, 0), M1 = dry(LOW), M2 = dry(UP), DRAG = Math.PI * 0.2;   // fuel, kg a second · kg in a tank · the empty halves, kg · m², as in sim/rocket.js for a pointed nose
const JOINT = 4.85, TALL = 12.35, BASE = 1, BELL = 5000, AZ = -10, KG = 5.6 / E.F;   // where the upper half begins, the whole height, the engine over the grass · how high the bells hang · metres of arrow for a newton
const grav = h => G0 * (R / (R + h)) ** 2, num = x => String(Math.round(x)).replace(/(\d)(\d{3})$/, '$1,$2'), ease = k => k * k * k * (k * (k * 6 - 15) + 10);

// One of the two, as numbers. tied: it keeps its lower half, and the pipe brings the fuel of the upper tank down to the lower engine.
class Racer {
  constructor(tied) { this.tied = tied; this.reset(); }
  reset() { this.h = this.v = this.top = 0; this.a = this.b = FULL; this.off = false; this.f = 0; this.wait = 0; this.quiet = 0; this.m = M1 + M2 + 2 * FULL; this.push = 0; }
  drop() { const left = this.a; this.off = true; this.a = 0; this.wait = 0.12; this.v += 0.8; return left; }
  step(dt) {
    const air = density(this.h); let f = 0; if (this.off) { if (this.wait > 0) this.wait -= dt; else if (this.b > 0) { f = 1; this.b -= FLOW * dt; } } else if (this.a > 0) { f = 1; this.a -= FLOW * dt; } else if (this.tied && this.b > 0) { f = 1; this.b -= FLOW * dt; } this.a = Math.max(0, this.a); this.b = Math.max(0, this.b);
    if (!f && this.b > 0 && !this.off) this.quiet += dt; this.f = f; this.m = M2 + this.b + (this.off ? 0 : M1 + this.a); this.push = f * (E.F - AIR_P * air / 1.225 * E.ae); this.v += ((this.push - DRAG * 0.5 * air * this.v * Math.abs(this.v)) / this.m - grav(this.h)) * dt; this.h += this.v * dt; if (this.h < 0) { this.h = 0; this.v = Math.max(0, this.v); } this.top = Math.max(this.top, this.h);
  }
}

export default {
  frame: 'pad', at: [33, 21], hour: 16.6, box: 20, title: 'Why throw half of the rocket away?', limit: [40, 7, 30],
  view: { at: [0, 6.6, 0], w: 15, h: 15.5, az: AZ, el: 3, fov: 38 },
  take: 'An empty tank gives no push, but it still weighs. <b>Drop it</b>, and the same push has much less to lift: <b>twice the kick!</b>',
  build(L) {
    const G = L.G, tall = () => innerWidth < innerHeight, low = () => innerHeight < 500 && !tall(), GAP = low() ? 4.7 : 3.1 /* half the way between the two */, land = L.add(new THREE.Group()), p1 = V(), p2 = V(), p3 = V(), p4 = V(), p5 = V(), p6 = V(), { gold } = metals();
    const S = { mode: 'stand', over: 0, since: 99, first: true, lock: true, far: 0, tries: 0, clock: 0, gap: 0, best: 0, told: '', show: 0, chip: '' }, me = new Racer(false), it = new Racer(true);
    // ---------- What stands there ----------
    const rocket = (r, x) => {
      const g = r.g = L.add(new THREE.Group()), lo = r.low = new Ship(G.game.view, LOW), up = r.up = new Ship(G.game.view, UP); r.x = x; r.side = Math.sign(x); r.py = 0; r.flame = 0; g.add(lo.g, up.g); lo.g.position.y = lo.W.cm; up.g.position.y = JOINT + up.W.cm;
      r.w1 = new Level(lo.body); r.w1.g.position.set(0, 1.7 + 1.4 - lo.W.cm, 1.06); r.w2 = new Level(up.body); r.w2.g.position.set(0, 1.7 + 1.4 - up.W.cm, 1.06); r.chute = new Chute(g, { r: 4.6, up: 7.6 }); r.chute.g.position.y = TALL - 0.6; const s = stand({ r: 2.15, post: 1.42, top: BASE + 1.62 }); s.position.x = x; land.add(s);
      r.line = L.fx.add(new Trail(L.fx, { color: x > 0 ? '#ffe27a' : '#a9d8ff', w: 21, px: 2.6, max: 64, alpha: 0 })); return r;
    }; rocket(it, -GAP); rocket(me, GAP); const springs = new Springs(me.low.g, 4.82 - me.low.W.cm);
    stripes(it.low.body, 1.86 - it.low.W.cm, 4.36 - it.low.W.cm); stripes(it.up.body, 1.86 - it.up.W.cm, 4.36 - it.up.W.cm); bow(it.g, 4.72); mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.9, 7.0], [-1.22, 6.96], [-1.32, 6.7], [-1.32, 4.4], [-1.32, 2.1], [-1.22, 1.72], [-0.7, 1.6]].map(p => V(p[0], p[1], 0.25))), 60, 0.085, 10), gold, it.g);
    const hay = new Hay(land, { r: 2.7, h: 2.5, x: tall() ? 0 : 9.4, z: tall() ? -8 : -4 }), puffs = new Cotton(land, 250, { shadow: true }), bits = new Bits(L.fx, 150), tower = new Striker(land, { high: BELL }); tower.g.position.z = -80;
    const arrows = [it, me].map(r => ({ up: new Arrow(L.set, '#ff8a2a', { r: 0.17 }), down: new Arrow(L.set, '#3f8fe0', { r: 0.17 }), dead: mesh(new THREE.CylinderGeometry(0.34, 0.34, 1, 24).translate(0, -0.5, 0), matte('#59616d'), L.set, false), k: 0, l: 0, r })), junk = { on: false, x: 0, y: 0, z: 0, v: 0, a: 0, w: 0 };
    // ---------- Controls ----------
    const go = L.button('right', { label: 'Launch!', key: 'Space', kind: 'gold big', onClick: () => press() }); L.show(go, false); const name = t => { if (S.name !== t) { S.name = t; go.label(t); } };
    // ---------- The camera ----------
    const view = { ...L.def.view, at: [...L.def.view.at] }, ride = new Ride(L, land, view), lift = h => h * h / (h + 6), down = h => Math.max(3, Math.acos(R / (R + h)) / D - 7), foot = r => BASE + r.h - ride.H;
    const lawn = () => near(L, beside(L, GAP, 6.6, 13.5, { at: [0, 6.5, 0], w: tall() ? 10.6 : 15, h: 15.2, az: AZ, el: 3, fov: 38 })), close = () => { const y = foot(me), k = smooth(7, 19, Math.abs(me.h - it.h)); return beside(L, GAP, y + 6, 15, { at: [GAP * k * (tall() ? 0.95 : 0.75), y + 4.6 + 2.6 * k, 0], w: tall() ? 10.6 : 15, h: 18, az: AZ, el: down(me.h), fov: 38 }); }, afar = () => beside(L, 1060, 3150 - ride.H, 6250, { at: [0, 2725 - ride.H, 0], w: 1875, h: low() ? 6900 : 7100, az: AZ, el: 9, fov: 38 });
    const blend = (a, b, e, over = 0) => { if (e <= 0) return a; const h = Math.exp(lerp(Math.log(a.h), Math.log(b.h), e)), u = (h - a.h) / (b.h - a.h); return { at: [lerp(a.at[0], b.at[0], u), lerp(a.at[1], b.at[1], u), lerp(a.at[2], b.at[2], u)], w: lerp(a.w, b.w, u), h, az: lerp(a.az, b.az, e), el: lerp(a.el, b.el, e) + over * smooth(0, 0.1, e) * smooth(0.8, 0.35, e), fov: 38 }; };   // over: on the way down to the lawn it looks from higher up, or it would fly through the trees
    const carry = H => { const d = H - ride.H; ride.lift(H); if (L.rig.view !== view) view.at[1] -= d; L.rig.shift(0, -d); };   // the stage goes elsewhere, the camera stays where it is
    // ---------- The race ----------
    const words = on => { if (S.free) L.say(on ? L.def.take : ''); };
    function press() { if (S.lock || G.leaving) return; if (S.mode === 'stand') launch(); else if (S.mode === 'fly' && !me.off) drop(); else if (S.mode === 'far' && S.peak) home(); }
    function launch() {
      S.mode = 'fly'; S.clock = S.over = 0; S.since = 99; S.told = ''; S.tries++; S.left = S.late = 0; S.peak = 0; words(false); for (const r of [me, it]) { r.reset(); r.py = 0; } L.play('ignition', 0.7, 1.05); L.play('whoomph', 0.5, 0.8); L.rig.shake = 3; name('Drop it!'); go.enable(!S.first); L.untag('me');
      for (const x of [-GAP, GAP]) for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, w = 5.5 + Math.random() * 5; puffs.spawn(x + Math.cos(a) * 1.3, 0.6, Math.sin(a) * 1.3, Math.cos(a) * w, 0.8 + Math.random() * 1.2, Math.sin(a) * w, 0.62 + Math.random() * 0.45, 1.8 + Math.random() * 1.2, i % 5 ? '#ffffff' : '#ffe6bd', { grow: 2.7, drag: 2.2 }); }
    }
    function drop() {
      S.left = me.a; S.late = me.quiet; me.drop(); if (!S.first && !S.free) L.say(''); S.since = 0; S.over = 0; Object.assign(junk, { on: true, x: 0, y: me.h, v: me.v - 4, a: 0, w: 0.25 }); springs.set(0.75); L.play('decouple', 0.9); L.play('ignition', 0.6, 1.3); L.rig.shake = 2; go.enable(false);
      const y = BASE + me.h + JOINT; bits.burst(GAP, y, 0.4, 34, { v: 7, up: 1, r: 0.06, life: 1.3, glow: 0.5, colors: [[1, 0.86, 0.4], [0.89, 0.67, 0.25], [1, 0.97, 0.85]] }); if (S.left > 25) bits.burst(GAP, y - 1.6, 0.8, 20 + Math.round(S.left / 6), { v: 7, up: -1, r: 0.17, life: 2, colors: [[1, 0.54, 0.12], [1, 0.68, 0.25]] });
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; puffs.spawn(GAP + Math.cos(a) * 1.1, y - 0.3, Math.sin(a) * 1.1, Math.cos(a) * 7.5, me.v - 3, Math.sin(a) * 7.5, 0.16 + Math.random() * 0.12, 0.6 + Math.random() * 0.4, i % 3 ? '#ffffff' : '#ffd79a', { grow: 2.4, drag: 2.2 }); }
    }
    function leave() { S.mode = 'far'; S.over = 0; S.peak = 0; S.shown = false; tower.clear(); L.show(go, false); L.untag('kgA', 'kgB', 'push', 'rival'); }
    function home() { S.mode = 'home'; S.over = 0; S.away = S.far > 0; S.told = ''; for (const r of [me, it]) { r.h0 = r.h; r.v = 0; r.f = 0; if (!r.chute.on) r.chute.pop(); } if (S.away) carry(0); tower.grow(0); L.untag('hA', 'hB'); L.play('chute', 0.5); S.out = junk.on; hay.k = 0; name('Launch!'); go.enable(false); L.show(go); S.clonk = false; }
    function ready() { S.mode = 'stand'; S.over = 0; for (const r of [me, it]) { r.reset(); r.chute.stow(); } junk.on = false; go.enable(true); words(true); }
    /* on small screens the flag stands on the shoulder, or it would cover the title */ const noseOf = r => () => { const k = r.g.scale.y, q = low() || tall(); return p6.set(r.g.position.x + (q ? r.side * 0.95 * k : 0), r.g.position.y + TALL * (q ? 0.8 : 1) * k, 0); };
    // ---------- The script ----------
    L.script([
      { id: 'look', view, sec: 0, say: 'Two rockets, the same engines, the same fuel. Yours can <b>drop its lower half</b>, the striped one is <b>tied together</b>.', enter: () => L.tag('me', 'yours', () => p5.set(GAP - 0.8, foot(me) + 10.6, 0.5), { side: 'l', col: '#ffd24a', gap: 10 }), until: () => S.clock > 4.6 },
      { id: 'bet', enter: () => { L.untag('me'); L.point('Which one will fly <b>higher?</b> Put your flag on it!', [{ id: 'tied', label: 'The striped one', at: noseOf(it), side: 'b' }, { id: 'same', label: 'Both the same', at: () => p6.copy(it.g.position).lerp(me.g.position, 0.5).setY((it.g.position.y + me.g.position.y) / 2 + 7.4 * me.g.scale.y), side: 'b' }, { id: 'mine', label: 'Yours', at: noseOf(me), side: 'b' }]).then(id => { S.bet = id; }); }, until: () => !!S.bet },
      { id: 'race', say: 'Your flag is set. <b>Launch them both!</b>', enter: () => { S.lock = false; go.enable(true); L.show(go); }, until: () => me.off, hint: () => S.mode === 'stand' ? `Press the yellow button${orSpace}.` : still(L), after: 9 },
      { id: 'kick', say: 'The same push, but less to carry: <b>twice the kick!</b> The striped one still lifts its <b>empty half</b>, the grey block.', until: () => S.mode === 'far' },
      { id: 'far', say: 'Burnt out. Now both fly on <b>as far as their speed takes them</b>.', until: () => S.peak > 1.4 },
      { id: 'why', say: '<b>More than twice as high!</b> The striped one had to lift its empty half all the way.', enter: () => L.judge('mine', 3.5), ok: 'Now I drop it!' },
      { id: 'own', say: `Ring the bell at <b>${BELL / 1000} km</b>! When is the right moment to drop the lower half?`, enter: () => { S.first = S.lock = false; S.tries = 0; L.unflag(); const b = tower.bells[1]; b.v = 4; L.chime(660, 0.3, 1.6); L.wait(1.5).then(() => home()); }, until: () => !!S.done, hint: () => S.mode === 'stand' && !S.tries ? `Press the yellow button${orSpace}.` : still(L), after: 12 },
    ]);
    const kgAt = (a, out) => out.set(a.r.x - a.r.side * 1.82, foot(a.r) + 5.2 - a.down.len - a.l - 0.25, 0.7), xAt = (r, h, K) => r.side * lerp(GAP, Math.max(GAP, 7.2 * K), smooth(0, 900, h) * smooth(1, 6, K));
    return {
      S, go, press, launch, drop, home, me, it, ride, tower, G, view, junk,
      free() { S.free = true; S.lock = false; L.show(go); },
      update(dt, t) {
        S.over += dt; S.clock += dt; S.since += dt; let rate = 1; const was = me.v;
        if (S.mode === 'fly') {
          if (S.first) rate = me.off ? 0.3 + 0.7 * smooth(1.5, 3.2, S.since) : 1.15 - 0.85 * smooth(80, 20, me.a) - 0.28 * smooth(20, 0, me.a); else if (me.off) rate = 0.45 + 0.55 * smooth(0.3, 1, S.since); const n = Math.max(1, Math.ceil(dt * rate / 0.004)), s = dt * rate / n; for (let i = 0; i < n; i++) { me.step(s); it.step(s); }
          if (S.first && !me.off) { if (me.a <= 0) S.dry = (S.dry || 0) + dt; const m = S.dry > 7 ? `<b>Drop it!</b> Press the yellow button${orSpace}.` : me.a <= 0 ? 'Empty! Now its lower half is only <b>dead weight</b>. Drop it!' : S.over > 1.3 ? 'Watch the windows: the lower tanks <b>run dry</b>.' : ''; if (m && m !== S.told) { S.told = m; L.say(m); if (me.a <= 0) { go.enable(true); L.play('backfire', 0.4, 0.8); } } }
          if (!S.first && !me.off && me.quiet > 0.7) { const m = me.v > 0 ? 'Silence. Nothing pushes any more: <b>drop it!</b>' : 'It is falling! <b>Drop it, quick!</b>'; if (m !== S.told) { S.told = m; L.say(m); } }
          if (!me.off && me.v < 0 && me.h < 45 && me.quiet > 1) { home(); if (!S.free) L.say('Back on the ground! Drop the lower half <b>when its window is empty</b>.'); if (S.tries > 2) S.done = true; } else if (me.off && me.b <= 0) { S.out2 = (S.out2 || 0) + dt; if (S.out2 > 0.45) { S.out2 = 0; leave(); } }
        } else if (S.mode === 'far') {
          rate = 1 + 9 * smooth(0.4, 2.4, S.over); const n = Math.max(1, Math.ceil(dt * rate / 0.01)), s = dt * rate / n; for (let i = 0; i < n; i++) { if (!S.peak) { me.step(s); if (me.v <= 0) S.peak = 0.001; } if (it.v > -20) it.step(s); else it.h = Math.max(0, it.h - 24 * s); } if (it.v < 0 && !it.chute.on && it.b <= 0) { it.chute.pop(); L.play('chute', 0.4); }
          if (S.peak) { if (!me.chute.on && S.peak > 0.5) { me.chute.pop(); L.play('chute', 0.4); } S.peak += dt; if (S.peak > 1.2) me.h = Math.max(0, me.h - 55 * dt); if (S.peak >= 0.9 && !S.shown) { S.shown = true; result(); } }
        } else if (S.mode === 'home') {
          const k = Math.min(1, S.over / 2.35); for (const r of [me, it]) r.h = r.h0 * (1 - k) ** 3 * (1 + 3 * k); if (S.over > 2.35 && !S.clonk) { S.clonk = true; L.play('touchdown', 0.5, 1.2); L.rig.shake = 1; springs.set(0); for (const x of [-GAP, GAP]) for (let i = 0; i < 9; i++) puffs.spawn(x, 0.5, 0, Math.cos(i * 0.7) * 4, 0.5, Math.sin(i * 0.7) * 4, 0.3, 0.9, '#ffffff', { grow: 1.8, drag: 3 }); } if (S.over > 2.8) ready();
        }
        // The stage and the camera: beside the rockets, and out to where one sees the whole planet.
        S.far = clamp(S.far + (S.mode === 'far' ? dt / 2.3 : -dt / 1.7), 0, 1); const fe = ease(S.far); if (S.mode !== 'far' && !(S.mode === 'home' && S.away)) ride.lift(lift(me.h)); G.heaven(Math.max(smooth(520 * AIR, 1000 * AIR, ride.H), smooth(0.25, 0.9, fe))); const H = ride.H; bits.off = H;
        const N = S.mode === 'stand' || S.mode === 'home' && (S.away || S.over > 1) ? lawn() : close(); ride.ease(blend(N, afar(), fe, S.mode === 'home' ? 24 : 0), S.far > 0 ? 1 : 1 - Math.exp(-dt * (S.mode === 'fly' ? 5 : 2.6))); const K = Math.max(1, view.h * 0.13 / TALL);
        // The rockets.
        S.gap = S.mode === 'stand' && L.stepId === 'look' ? 0.55 * smooth(1.2, 1.5, S.clock) * (1 - smooth(2.1, 2.3, S.clock)) + 0.55 * smooth(2.6, 2.9, S.clock) * (1 - smooth(3.4, 3.6, S.clock)) : 0; if (S.mode === 'stand') springs.set(S.gap);
        for (const r of [it, me]) {
          const nose = foot(r) + TALL, x = xAt(r, r.h, K); r.g.scale.setScalar(K); r.g.position.set(x, nose - TALL * K, 0); r.flame += (r.f - r.flame) * (1 - Math.exp(-dt * 22)); const left = r.off ? r.b : r.a > 0 || !r.tied ? r.a : r.b, sput = left < 45 && r.f ? 0.55 + 0.45 * Math.sin(t * 57) * Math.sin(t * 23) : 1, pow = r.flame * sput, air = clamp(density(r.h) / 1.225, 0, 1); r.low.fire(r.off ? 0 : pow, air, t, 1); r.up.fire(r.off ? pow * (junk.on && S.mode === 'fly' ? clamp((me.h - junk.y) / 9, 0.16, 1) : 1) : 0, air, t, 0);
          const wild = r.f && S.mode === 'fly' ? 1 : 0.12; r.w1.set(r.a / FULL); r.w2.set(r.b / FULL); r.w1.update(dt, wild); r.w2.update(dt, wild); r.chute.update(dt); r.up.g.position.y = JOINT + r.up.W.cm + (r === me ? S.gap : 0); r.g.rotation.z = r.chute.on ? 0.06 * Math.sin(t * 1.4 + r.side) : 0;
          if (r.f && S.mode === 'fly') for (const y = r.h + (r.off ? JOINT : 0) - 2; r.py < y; r.py += 1.5 + r.v * 0.013) puffs.spawn(r.x + (Math.random() - 0.5) * 0.8, BASE + r.py, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.6, -2 - Math.random() * 3, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 0.35, (1.5 + Math.random() * 0.9) / (1 + r.v / 170), '#ffffff', { grow: 2.7, drag: 1.8 });
          const T = r.line, a = smooth(80, 420, view.h) * (S.mode === 'far' ? 1 : fe); T.alpha = 0.9 * a; if (a > 0.004) { const top = Math.max(1, r.top + TALL - 5 * K); T.n = 60; for (let i = 0; i < 60; i++) { const y = top * i / 59; T.put(i, xAt(r, y, K), BASE + y - H, 0); } for (let i = 0; i < 60; i++) T.aim(i); T.sync(); }
        }
        // The half that is dropped: it falls away turning over, and later it sticks in the hay, from where it hops back.
        { const o = me.low.g, cm = me.low.W.cm; if (!junk.on) { o.position.set(0, cm, 0); o.rotation.z = 0; o.visible = true; } else {
          if (S.mode === 'fly') { const s = dt * rate; junk.v -= (G0 + (S.since < 1.6 ? 26 * me.f * Math.exp(-S.since * 1.5) : 0)) * s; junk.w += (1.5 - junk.w) * (1 - Math.exp(-s * 1.2)); junk.a += junk.w * s; junk.x += 1.1 * s; junk.y = Math.max(0, junk.y + junk.v * s); if (junk.y <= 0) { junk.w = 0; junk.a *= Math.exp(-dt * 9); } o.position.set(junk.x, junk.y - me.h + cm, 0); o.rotation.z = -junk.a; o.visible = true; }
          else if (S.mode === 'home') { const k = smooth(1.7, 2.3, S.over), hx = hay.g.position.x - GAP, hz = hay.g.position.z, y0 = 3.7 - BASE; if (S.over > 1.65 && !S.hop) { S.hop = true; L.play('pop', 0.7, 0.7); hay.plop(-7); } o.visible = S.over > 0.35; o.position.set(lerp(hx, 0, k), lerp(y0, cm, k) + 7 * k * (1 - k) * 2.2 - me.h, lerp(hz, 0, k)); o.rotation.z = lerp(2.75, 0, k); }
          else o.visible = S.far < 0.35 && S.mode !== 'far'; } if (S.mode !== 'home') S.hop = false; }
        // Push and weight on both, side by side.
        S.show += ((S.mode === 'fly' && S.over > (me.off ? 0 : 0.9) && S.since > 0.05 && (!me.off || S.since < 6) ? 1 : 0) - S.show) * (1 - Math.exp(-dt * 7)); for (const a of arrows) { const r = a.r; p1.set(r.x - r.side * 1.82, foot(r) + 5.2, 0.7); const k = S.show; a.up.set(p1, 0, k * r.push * KG, 0); a.k += ((!r.off && r.a <= 0 ? 1 : 0) - a.k) * (1 - Math.exp(-dt * 9)); const G1 = k * grav(r.h) * KG, d = r.off ? 0 : M1 * a.k; a.down.set(p1, 0, -G1 * (r.m - d), 0); a.l = G1 * d; a.dead.visible = a.l > 0.04; a.dead.position.set(p1.x, p1.y - G1 * (r.m - d), 0.7); a.dead.scale.set(1, Math.max(0.01, a.l), 1); if (k < 0.02) { a.up.show(false); a.down.show(false); a.dead.visible = false; } }
        if (S.first && S.mode === 'fly' && S.show > 0.6 && (me.a < 60 || me.off)) { L.tag('kgA', `${num(Math.round(it.m / 10) * 10)} kg${it.a <= 0 ? `<small>${M1} empty</small>` : ''}`, () => kgAt(arrows[0], p2), { side: 'b', col: '#9fd0ff', gap: 4 }); L.tag('kgB', `${num(Math.round(me.m / 10) * 10)} kg`, () => kgAt(arrows[1], p3), { side: 'b', col: '#9fd0ff', gap: 4 }); L.tag('push', me.off ? 'the same push' : 'push', () => { const a = arrows[0], b = arrows[1], y = foot(it) + 5.2 + a.up.len + 0.2; return me.off ? p5.set(0, Math.max(y, foot(me) + 5.2 + b.up.len + 0.2), 0.7) : p5.set(it.x + 1.82, y, 0.7); }, { side: 't', col: '#ffb46b', gap: 4 }); } else L.untag('kgA', 'kgB', 'push');
        { const d = Math.round(Math.abs(me.h - it.h) / 5) * 5, up = it.h > me.h; if (S.mode === 'fly' && d >= 15) L.tag('rival', `${up ? '▲' : '▼'} the striped one<small>${d} m ${up ? 'ahead' : 'behind'}</small>`, () => p4.set(GAP - 1.5, foot(me) + (me.off ? JOINT - 1.4 : -0.8), 0.6), { side: 'l', col: '#a9d8ff', gap: 6 }); else L.untag('rival'); }
        // The striker, its lamps and bells.
        if (S.mode === 'far' && S.far > 0.62) { tower.grow(1); const ding = [tower.light(0, it.top + TALL), tower.light(1, me.top + TALL, i => L.chime(330 * 2 ** (i / 12), 0.16, 0.35))]; if (ding[1]) { S.rung = true; L.play('win', 0.5); for (const f of [880, 1320, 1760]) L.chime(f, 0.3, 2.2); bits.burst(270, BELL, 60, 60, { v: 420, up: 120, drag: 0.9, r: 13, life: 2.2, glow: 0.6, colors: [[1, 0.86, 0.4], [1, 0.97, 0.85], [1, 0.62, 0.3]] }); L.pop(`<span style="font-size:min(76px, 13vw)">Ding!</span>`, p1.set(tall() ? 1060 : 1350, BASE + BELL * 1.14 - H, 0), 'ace'); } }
        tower.update(dt); if (S.mode === 'far' && S.far > 0.66) { const c = covered(L) ? 1 : -1; L.tag('hA', `${num(it.top)} m`, () => p2.set((c > 0 ? xAt(me, it.top, K) : xAt(it, it.top, K)) + 5 * c * K, BASE + it.top + TALL - H - 3 * K, 0), { side: c > 0 ? 'r' : 'l', col: '#a9d8ff', gap: 6 }); L.tag('hB', `${num(me.top)} m`, () => p3.set(xAt(me, me.top, K) + 5 * K, BASE + me.top + TALL - H - 3 * K, 0), { side: 'r', col: '#ffe27a', gap: 6 }); }
        L.loop('rocket', S.mode === 'fly' ? 0.55 * Math.max(me.flame, 0.5 * it.flame) * (0.35 + 0.65 * clamp(density(me.h) / 1.225, 0, 1)) : 0, (S.first && rate < 0.5 ? 0.7 : 1) * 0.95); L.loop('wind', S.mode === 'fly' && me.v > 20 ? clamp(me.v / 420, 0, 0.4) : 0, 0.8 + me.v / 400);
        const c = S.mode === 'fly' && !S.first ? `${num(me.h)}&nbsp;m|${low() ? '' : `${num(Math.max(0, me.v) * 3.6)}&nbsp;km/h`}` : S.mode === 'stand' && S.best && !low() ? `★&nbsp;${num(S.best)}&nbsp;m` : ''; if (c !== S.chip) { S.chip = c; const [x, y] = c.split('|'); L.score(c ? `<span>${x}</span>${y ? `<small>${y}</small>` : ''}` : null); }
        hay.update(dt); springs.update(dt); bits.update(dt * (S.first && S.mode === 'fly' ? Math.max(0.25, rate) : 1)); puffs.step(dt * (S.mode === 'fly' ? rate : 1));
      },
      arrive() { clearSky(L); S.clock = 0; },
      dispose() { puffs.end(); for (const r of [me, it]) { r.low.dispose(); r.up.dispose(); } },
    };
    function result() {
      const h = me.top; S.best = Math.max(S.best, S.first ? 0 : h); if (S.first) return; name('Once more!'); go.enable(true); L.show(go); const n = num(h); if (S.rung) { S.rung = false; L.wait(1.4).then(() => { S.done = true; }); if (S.free) L.say(`<b>${n} metres!</b>`); else L.say(S.left > 25 || S.late > 0.3 ? `<b>${n} metres</b>, and the bell has rung!` : `<b>${n} metres.</b> Dropped right on time!`); return; }
      L.say(S.left > 25 ? `<b>${n} metres.</b> You threw away <b>${Math.round(S.left / 10) * 10} kg of good fuel</b>: drop it later.` : `<b>${n} metres.</b> It flew <b>${S.late.toFixed(1)} seconds without a push</b>: drop it sooner.`); if (S.tries > 2) L.wait(3.5).then(() => { S.done = true; });
    }
  },
};
