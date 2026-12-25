// Burnt out, and still climbing? A toy rocket burns for a second or two and flies on like a thrown ball. Beside it stands its speed, an arrow cut into blocks:
// one block is what gravity takes away in one second (G0, 35 km/h). No blocks left: that is the top. Twice the speed lasts twice as long, so it gets four times as high.
// Left out: the air (a real toy rocket loses speed to it, too) and that gravity is 13 % weaker 440 m up. Falling is shown a third faster than real time.
// Frame: pad (metres). The stage climbs along with the rocket (L.G.lift), so all that stands still in the world hangs in `land`, which sinks by the same height.
import * as THREE from 'three';
import { mesh, matte } from '../../garage/things.js';
import { balloon, Confetti } from '../../garage/fair.js';
import { Cotton } from '../../view/cotton.js';
import { toyRocket } from '../props.js';
import { Chute, Hay, Rope, STANDS, Straw, beside, clearSky, near, stand, still } from './_lawn.js';
import { G0, clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, KMH = 3.6, NOSE = 1.92, HAY = 6.3, SUNK = 2.95;   // HAY: where the haystack stands, SUNK: how high the rocket's middle is when it sticks in it
const BURN = 39.4, T1 = 110, T2 = 440, T3 = 990, K = 0.115;   // how fast it speeds up while the fire burns (m/s²) · the balloons (m) · metres of arrow for 1 m/s
const COL = { a: '#4fb53f', b: '#93df66', bite: '#ff8a2a', fire: '#ffb43a' }, glow = c => matte(c, { emissive: c, emissiveIntensity: 0.28 });
// The whole flight of a rocket that is v0 fast when its fire goes out: the same push for a longer or shorter time, then only gravity. marks: how high it is after every second.
const flight = v0 => {
  const tb = v0 / BURN, yb = v0 * tb / 2, tt = tb + v0 / G0, top = yb + v0 * v0 / 2 / G0, nb = Math.max(1, Math.round(tb)), nc = Math.max(1, Math.floor(v0 / G0)), marks = [0], at = t => t < tb ? [BURN * t * t / 2, BURN * t] : [yb + v0 * (t - tb) - G0 * (t - tb) ** 2 / 2, v0 - G0 * (t - tb)];
  for (let i = 1; i <= nb; i++) marks.push(at(tb * i / nb)[0]); for (let i = 1; i <= nc; i++) marks.push(i === nc ? top : at(tb + i)[0]); return { v0, tb, yb, tt, top, nb, nc, marks, at, end: tt + Math.sqrt(2 * (top + STANDS - SUNK) / G0) };
};
const when = (f, y) => y < f.yb ? Math.sqrt(2 * y / BURN) : f.tb + (f.v0 - Math.sqrt(Math.max(0, f.v0 ** 2 - 2 * G0 * (y - f.yb)))) / G0;   // at what time it passes y on the way up

// The speed as an arrow of blocks. set(speed now, speed when the fire goes out, burning, how fast it is going to be: pale): the topmost block is the one that is just being eaten.
class Blocks {
  constructor(parent) {
    this.g = new THREE.Group(); parent.add(this.g); this.max = 36; const geo = new THREE.CylinderGeometry(0.36, 0.36, 1, 26).translate(0, 0.5, 0), pale = matte('#f4ffe6', { transparent: true, opacity: 0.55, depthWrite: false }), mk = m => { const I = new THREE.InstancedMesh(geo, m, this.max); I.frustumCulled = false; I.castShadow = false; I.count = 0; this.g.add(I); return I; };
    this.m = [mk(glow(COL.a)), mk(glow(COL.b)), mk(glow(COL.bite)), mk(pale)]; const cone = new THREE.ConeGeometry(0.8, 1.15, 30).translate(0, 0.575, 0); this.head = mesh(cone, glow(COL.a), this.g, false); this.tip = mesh(cone, pale, this.g, false); this.M = new THREE.Matrix4(); this.n = [0, 0, 0, 0];
  }
  put(i, lo, hi) { if (hi - lo > 0.02 && this.n[i] < this.max) this.m[i].setMatrixAt(this.n[i]++, this.M.makeScale(1, Math.max(0.01, (hi - lo) * K - 0.08), 1).setPosition(0, lo * K, 0)); }
  set(v, v0, burning, ghost = 0) {
    this.n.fill(0); const u = Math.abs(v), most = Math.max(v0, ghost);
    if (v >= 0) for (let j = 0; j * G0 < most; j++) { const hi = most - j * G0, lo = Math.max(0, hi - G0); if (lo < v) this.put(!burning && v < hi - 0.01 && v > lo ? 2 : j % 2, lo, Math.min(hi, v)); if (ghost && hi > v) this.put(3, Math.max(lo, v), hi); } else for (let j = 0; j * G0 < u; j++) this.put(2, j * G0, Math.min(u, (j + 1) * G0));
    for (let i = 0; i < 4; i++) { this.m[i].count = this.n[i]; this.m[i].instanceMatrix.needsUpdate = true; } const s = Math.min(1, u * K / 0.9); this.head.visible = s > 0.04; this.head.scale.setScalar(Math.max(0.01, s)); this.head.position.y = u * K; this.tip.visible = ghost > 0; this.tip.position.y = ghost * K; this.g.rotation.z = v < 0 ? PI : 0; this.g.visible = u > 0.3 || ghost > 0;
  }
}
// Rings that stay in the sky, one for every second of the way up.
class Rungs {
  constructor(parent) { this.m = new THREE.InstancedMesh(new THREE.TorusGeometry(1.5, 0.09, 10, 44).rotateX(PI / 2), matte('#ffc22e', { emissive: '#ffb21e', emissiveIntensity: 0.4 }), 40); this.m.frustumCulled = false; this.m.castShadow = false; this.m.count = 0; parent.add(this.m); this.p = []; this.M = new THREE.Matrix4(); this.size = 1; }
  add(x, y) { if (this.p.length < 40) this.p.push([x, y, 0]); } clear() { this.p.length = 0; this.size = 1; }
  update(dt) { this.p.forEach((q, i) => { q[2] = Math.min(1, q[2] + dt * 2.6); const e = 1 + Math.sin(q[2] * 3.6) * (1 - q[2]) * 1.3, s = this.size * Math.max(0.02, q[2] < 0.3 ? q[2] / 0.3 * e : e); this.m.setMatrixAt(i, this.M.makeScale(s, s, s).setPosition(q[0], q[1], 0)); }); this.m.count = this.p.length; this.m.instanceMatrix.needsUpdate = true; }
}
// How far it got in every second, arrow on arrow (orange: while the fire burnt). s: scale, x(y): where it stands. grow(k): the first k of them are there; gives the height of the top.
class Stack {
  constructor(parent, f, { s = 1, r = 1, gap = 0.1, x = () => 0 } = {}) {
    this.g = new THREE.Group(); parent.add(this.g); this.f = f; this.s = s; this.r = r; this.gap = gap; const shaft = new THREE.CylinderGeometry(1, 1, 1, 22).translate(0, 0.5, 0), head = new THREE.ConeGeometry(1, 1, 26).translate(0, 0.5, 0), m = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, glow(c)]));
    this.a = f.marks.slice(1).map((y, i) => { const g = new THREE.Group(), c = i < f.nb ? m.fire : (i - f.nb) % 2 ? m.b : m.a, y0 = f.marks[i]; this.g.add(g); g.position.set(x((y + y0) / 2), y0 * s, 0); return { g, a: mesh(shaft, c, g, s < 1), b: mesh(head, c, g, s < 1), h: (y - y0) * s }; }); this.n = this.a.length; this.grow(0);
  }
  grow(k) { const M = this.f.marks, i = Math.min(this.n - 1, Math.floor(k)), q = clamp(k - i, 0, 1); this.a.forEach((p, j) => { const h = p.h * clamp(k - j, 0, 1) - this.gap, l = Math.min(h * 0.5, this.r * 1.7); p.g.visible = h > 0.02 * this.r; if (!p.g.visible) return; p.a.scale.set(this.r * 0.58, Math.max(0.001, h - l), this.r * 0.58); p.b.scale.set(this.r, l, this.r); p.b.position.y = h - l; }); return (M[i] + (M[i + 1] - M[i]) * q) * this.s; }
}

export default {
  frame: 'pad', at: [34, 27], hour: 16.6, box: 16, title: 'Burnt out, and still climbing?', limit: [40, 8, 30],
  view: { at: [2.9, 3.2, 0], w: 11, h: 12, az: -16, el: 9, fov: 40 },
  take: 'Speed does not vanish when the fire goes out. Gravity takes <b>a little every second</b>. When nothing is left, that is the top.',
  build(L) {
    const G = L.G, tall = () => innerWidth < innerHeight, land = L.add(new THREE.Group()), high = [], km = v => Math.round(v * KMH / 5) * 5, p1 = V(), p2 = V();
    const S = { H: 0, go: null, t: 0, f: null, y: STANDS, v: 0, x: 0, turn: 0, wt: 0, mode: 'ready', cam: 'still', pop: 0, tries: 0, over: 0, sec: 0, gone: 0, msg: '', miss: 0, lock: true, chip: -1 };
    land.add(stand()); const hay = new Hay(land, { x: HAY, r: 2.2, h: 2.75, z: 0.3 }), RK = toyRocket(), ship = L.add(new THREE.Group()); ship.add(RK); const chute = new Chute(L.set, { r: 1.9, up: 3.2 }), arrow = new Blocks(L.set), rungs = new Rungs(land), bite = glow(COL.bite), crumbs = [0, 1, 2].map(() => { const m = mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 20), bite, L.set, false); m.visible = false; return { m, t: 9, vx: 0, vy: 0 }; });
    const puffs = new Cotton(land, 190, { shadow: true }), straw = new Straw(L.fx), conf = new Confetti(L.fx, 330), rope = new Rope(L.fx, land, { y0: STANDS + NOSE }); high.push(straw.g.mesh, conf.g.mesh);
    const ball = (y, color, r, x) => { const b = balloon(color, { r, up: r * 1.25 }); b.position.set(x, y + STANDS + NOSE, 0); land.add(b); b.visible = false; return { g: b, y, r, x, on: false, t: 9 }; }, B1 = ball(T1, '#e8382c', 1.75, 2.9), B2 = ball(T2, '#ffb81f', 2.3, 3), B3 = ball(T3, '#7cc4ff', 2.7, 3), balls = [B1, B2, B3], setBall = (b, on) => { b.on = on; b.g.visible = on; b.t = 0; };
    const tens = v => Math.round(v / 10) * 10, slider = (max, value) => L.slider('left', { label: 'Speed', min: 60, max, value, fmt: v => String(tens(v)), unit: ' km/h', keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'], ends: ['slow', 'very fast'] }), one = slider(200, 100), two = slider(600, 150); L.show([one, two], false); let speed = one;
    const go = L.button('right', { label: 'Launch!', key: 'Space', kind: 'gold big', hold: true, onDown: () => launch() }); L.show(go, false); const tell = html => { S.msg = html; L.say(html); };
    // ---------- The camera ----------
    const view = { ...L.def.view, at: [...L.def.view.at] }, cone = v => v * K + 1.15, look = {
      sky: () => ({ at: [2.9, 3.2, 0], w: tall() ? 7.5 : 11, h: 12, az: -16, el: 9, fov: 40 }),
      lawn: () => { const v = near(L, { at: [tall() ? 1.5 : 2.3, 0, 0], w: tall() ? 9.2 : 14.5, h: Math.max(9.8, cone(speed.value / KMH) + 4.4), az: -16, el: 7, fov: 40 }); v.at[1] = v.h * 0.44; return beside(L, 0, 2.3, 5.4, v); },
      fly: () => { const v = near(L, { at: [S.x + 0.8, 0, 0], w: tall() ? 7.6 : 12, h: clamp(cone(S.f.v0) + 7.5, 13.5, 20), az: -16, el: 5, fov: 42 }, 40); v.at[1] = v.h / 2 - 1.7; return beside(L, S.x, 5.4, 10, v); },
      ladder: () => { const h = S.f.top * 1.16 + 14; return { at: [3, S.f.top * 0.11, 0], w: tall() ? h * 0.42 : h * 0.8, h, az: -16, el: 8, fov: 40 }; },
      two: () => tall() ? { at: [-2.7, 6.3, 0], w: 8.4, h: 16.6, az: -14, el: 6, fov: 40 } : { at: [-0.6, 5.7, 0], w: 15, h: 13.4, az: -14, el: 6, fov: 40 },
    };
    const ease = (v, k) => { for (const n of ['w', 'h', 'az', 'el', 'fov']) view[n] += (v[n] - view[n]) * k; for (let i = 0; i < 3; i++) view.at[i] += (v.at[i] - view.at[i]) * k; }, lift = h => { S.H = Math.max(0, h); G.lift(S.H); G.heaven(smooth(520 * AIR, 1000 * AIR, S.H)); land.position.y = -S.H; for (const m of high) m.position.y = -S.H; rope.sink(S.H); };
    // The camera (and the stage) goes to height h and view v; a newer ride takes over from an older one.
    function ride(h, sec, v, then = 'still') { const my = S.go = {}, a = S.H, from = { ...view, at: [...view.at] }; S.cam = 'ride'; return L.tween(sec, k => { if (S.go !== my) return; const e = k * k * k * (k * (k * 6 - 15) + 10); lift(a + (h - a) * e); for (const n of ['w', 'h', 'az', 'el', 'fov']) view[n] = from[n] + (v[n] - from[n]) * e; for (let i = 0; i < 3; i++) view.at[i] = from.at[i] + (v.at[i] - from.at[i]) * e; }).then(() => { if (S.go !== my) return false; S.go = null; S.cam = then; if (S.next && then === 'lawn') { S.next = false; launch(); } return true; }); }
    const home = (sec = clamp(S.H / 130, 0.6, 1.5)) => ride(0, sec, look.lawn(), 'lawn');
    // ---------- The flight ----------
    function ready() { S.mode = 'ready'; S.t = S.v = S.turn = S.wt = S.x = 0; S.y = STANDS; chute.stow(); go.enable(true); }
    const words = on => { if (S.free) L.say(on ? L.def.take : ''); };   // playing on after the answer: the words make room for the flight
    function balloons() { for (const b of [B2, B3]) if (!b.on) setBall(b, true); rope.set(T3, -3.1, B3.x); }   // for playing on
    function launch() {
      if (G.leaving || S.lock || S.mode === 'burn' || S.mode === 'coast' && S.v > 0) return; if (S.cam === 'ride') { S.next = true; return; }
      if (S.mode === 'coast' || S.mode === 'chute' || S.H > 0.5) { ready(); S.next = true; home(); return; } if (S.mode === 'hay') { S.mode = 'hop'; S.over = 0; } if (S.mode === 'hop') { S.next = true; return; }
      if (S.free && !(B2.on && B3.on)) balloons(); S.f = flight(tens(speed.value) / KMH); S.mode = 'burn'; S.cam = 'rocket'; S.sec = 0; S.tries++; S.hit = null; S.gone = 0; S.py = STANDS - 2; rungs.clear(); go.enable(false); S.msg = ''; if (S.tries > 1) L.say(''); words(false); L.play('ignition', 0.6, 1.2); L.rig.shake = 2;
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, u = 5 + Math.random() * 4; puffs.spawn(Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9, Math.cos(a) * u, 0.7 + Math.random(), Math.sin(a) * u, 0.42 + Math.random() * 0.3, 1.5 + Math.random() * 0.9, i % 5 ? '#ffffff' : '#ffe6bd', { grow: 2.6, drag: 2.4 }); }
    }
    function burst(b) {
      setBall(b, false); S.pop = Math.max(S.pop, balls.indexOf(b) + 1); S.hit = b; if (!balls.some(q => q.on && q.y > b.y)) rope.drop(); L.play('pop', 0.9, 0.8); L.play('checkpoint', 0.5); L.shout(b === B3 ? 'Nine times as high!' : 'Pop!', b === B3 ? 'ace' : '', b === B3 ? 2.4 : 1.2);
      p1.set(b.x, b.g.position.y + b.r, 0); for (let i = 0; i < 3; i++) conf.burst(p1, b === B1 ? 70 : 100, { up: 9, wide: 9, size: 0.09, floor: -1e4 });
    }
    function top() {   // no speed left
      const f = S.f, m = Math.round(f.top), want = S.pop ? T2 : T1; S.over = 0; go.enable(true); if (S.hit) { S.mode = 'chute'; S.vy = 0; chute.pop(); L.play('chute', 0.6); return; }
      L.play('miss', 0.3); L.pop(`${m} m`, p1.set(S.x, S.y - S.H + 3.2, 0)); if (S.free) return; S.miss++; tell(S.miss > 2 ? `<b>${m} metres.</b> Try ${want === T1 ? 150 : 300} km/h!` : `Nothing left at <b>${m} metres</b>. The balloon hangs at ${want}: faster!`);
    }
    // ---------- The picture of the whole flight: how far it got in every second ----------
    let strobe = null;
    async function ladder() {
      if (!S.f) return; const f = S.f, n = f.nb + f.nc, px = innerHeight / (f.top * 1.16 + 14), r = f.top / 42, X = y => HAY * when(f, y) / f.end; let was = -1; if (!await ride(f.top * 0.38, 1.9, look.ladder()) || L.stepId !== 'top') return; strobe = new Stack(land, f, { r, gap: r * 0.4, x: X }); strobe.g.position.y = STANDS;
      const mark = i => { const y = f.marks[f.nb + i], x = X(y); L.chime(330 * 2 ** ((f.nc - i) / 7), 0.12); if (i < f.nc && (f.top - y) * px < 40) return; L.tag(`v${i}`, i < f.nc ? `${km(f.v0 - i * G0)} km/h` : '0: the top', () => p2.set(x + r * 1.45, y + STANDS - S.H, 0), { side: 'r', col: i < f.nc ? '' : '#ffd35c', gap: 8 }); }, sec = 0.3 + n * 0.42;
      await L.tween(sec, k => { if (L.stepId !== 'top') return; const q = Math.max(0, (k * sec - 0.3) / 0.42), i = Math.min(f.nc, Math.floor(q + 0.01) - f.nb); strobe.grow(q); rungs.size = 1 + (r - 1) * Math.min(1, k * 4); while (was < i) mark(++was); });
    }
    // Both flights side by side on the lawn, 42 times smaller, one arrow for every second. Then the small one is piled up beside the big one, four times.
    async function towers() {
      const f = [flight(150 / KMH), flight(300 / KMH)], X = [-5.75, -3.2]; if (!await ride(0, 2.6, look.two())) return; ready(); const T = f.map((q, i) => { const t = new Stack(land, q, { s: 1 / 42, r: 0.36, gap: 0.035 }), m = toyRocket({ color: i ? '#ffb81f' : '#d93a2b' }); t.g.position.set(X[i], 0.12, 0.8); m.scale.setScalar(0.3); t.g.add(m); t.m = m; mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.16, 32), matte('#f6f1e4'), t.g).position.y = -0.06; return t; }), n = T[1].n; let was = 0;
      await L.tween(n * 0.5, k => { const q = k * n; T.forEach((t, i) => { t.m.position.y = t.grow(Math.min(q, t.n)) + 0.52; t.m.userData.flame.set(q < f[i].nb ? 1 : 0, 1, q * 5); }); const i = Math.floor(q + 0.02); if (i > was) { was = i; L.play('tick', 0.4, 1.1); if (i === T[0].n) L.tag('t0', '110 m<small>150 km/h, 5 s up</small>', () => p1.set(X[0], (tall() ? 0 : 1.5) - S.H, 0.8), { side: tall() ? 'b' : 'l', gap: 14 }); } }); L.tag('t1', '440 m<small>300 km/h, 10 s up</small>', () => p2.set(X[1], (tall() ? 11.9 : 11.1) - S.H, 0.8), { side: tall() ? 't' : 'r', gap: tall() ? 8 : 16 }); L.play('checkpoint', 0.5);
      for (let i = 0; i < 4; i++) { const t = new Stack(land, f[0], { s: 1 / 42, r: 0.24, gap: 0.035 }), y = 0.12 + i * f[0].top / 42; t.g.position.set(-4.3, y, 0.8); t.grow(t.n); L.chime(392 * 2 ** (i / 4), 0.16); await L.tween(0.42, k => { t.g.position.y = y + 1.6 * (1 - k) ** 3; t.g.scale.setScalar(Math.min(1, 0.2 + k * 2)); }); }
    }
    // ---------- The script ----------
    const here = () => !L.root.classList.contains('soon');
    L.script([
      { id: 'look', view, sec: 0, say: 'A balloon, <b>110 metres</b> up.', update: dt => { S.seen = here() ? (S.seen || 0) + dt : 0; }, until: () => S.seen > 1.6 },
      { id: 'aim', say: 'The fire burns only for a moment, then the rocket flies on <b>like a thrown ball</b>. Pop the balloon!', enter: () => { home(1.9).then(() => { S.lock = false; L.show([one, go]); }); }, until: () => S.pop === 1 && S.mode === 'chute' && S.over > 0.7, hint: () => S.msg || (S.mode === 'ready' ? 'Choose a speed, then press <b>Launch!</b>' : still(L)), after: 14 },
      { id: 'top', say: 'Gravity takes <b>35 km/h every second</b>. Nothing left: that is the top.', enter: () => { S.lock = true; L.show([one, go], false); ladder(); }, ok: 'A higher one!' },
      { id: 'try', say: 'This one hangs <b>four times as high</b>. How fast must the rocket be? Try it out!', enter: () => { L.untag(); if (strobe) land.remove(strobe.g); rungs.clear(); setBall(B2, true); rope.set(T2, -3.1, B2.x); L.play('puff', 0.4, 0.8); speed = two; two.set(one.value); S.msg = ''; S.miss = 0; ready(); ride(T2 + 3, 2.6, look.sky()).then(() => L.wait(1)).then(() => { if (L.stepId === 'try') home(2).then(() => { S.lock = false; L.show([two, go]); }); }); }, until: () => !!S.done, hint: () => S.msg || (S.mode === 'ready' ? 'Choose a speed, then press <b>Launch!</b>' : still(L)), after: 16 },
      { id: 'tower', say: 'Twice the speed lasts <b>twice as long</b>. And it is faster all the way: <b>four times</b> as high!', enter: () => { S.lock = true; L.show([two, go], false); towers(); }, ok: 'I see!' },
    ]);
    lift(T1 - 1); ready(); setBall(B1, true); B1.t = 9; rope.set(T1, -2.6, B1.x);
    return {
      S, launch, one, two, ride, look, rope, balls, G,
      free() { if (tall() || innerHeight < 500) L.untag('t0', 't1'); S.free = true; S.lock = false; speed = two; balloons(); ready(); home(1.2); L.show([two, go]); },
      update(dt, t) {
        const f = S.f; let dv = 0;
        if (S.mode === 'burn' || S.mode === 'coast') {
          const was = S.v; S.t += dt * (S.v < -1 ? 1.35 : 1); const [y, v] = f.at(S.t); dv = y + STANDS - S.y; S.y = y + STANDS; S.v = v; S.x = HAY * clamp(S.t / f.end, 0, 1);
          if (S.mode === 'burn') { for (; S.py < S.y - 2; S.py += 0.55) puffs.spawn(S.x + (Math.random() - 0.5) * 0.35, S.py, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 1.5, -2 - Math.random() * 3, (Math.random() - 0.5) * 1.5, 0.36 + Math.random() * 0.22, 1.9 + Math.random() * 1.2, '#ffffff', { grow: 2.3, drag: 1.8 }); if (S.t >= f.tb) { S.mode = 'coast'; rungs.add(S.x, S.y); L.play('puff', 0.45, 1.3); if (!S.pop && !S.free && S.tries < 3) L.say('Fire out, and <b>still climbing!</b>'); } }
          const n = Math.floor(S.t - f.tb); if (S.mode === 'coast' && n > S.sec && S.v > -0.5) { S.sec = n; rungs.add(S.x, S.y); L.chime(330 * 2 ** ((f.nc - n) / 7), 0.16); const c = crumbs[n % 3], h = S.y - S.H - 0.5 + (S.v + G0 / 2) * K; c.t = 0; c.m.position.set(S.x + 1.7, h, 0); c.vx = 2.2; c.vy = 2.4; L.pop('−35 km/h', p1.set(S.x + 3.3, h + 0.6, 0)); }
          for (const b of balls) if (b.on && S.v > -1 && S.y + NOSE > b.g.position.y - 0.1 && S.y < b.g.position.y + 12) burst(b);
          if (was > 0 && S.v <= 0) top(); else if (S.hit === B2 && f.v0 > 100 && !S.free) { S.gone += dt; if (S.gone > 0.9 && S.gone - dt <= 0.9) tell(`Straight through, with <b>${Math.ceil(S.v / G0)} blocks left!</b> Far too fast: try less.`); if (S.gone > 2.6) { S.hit = null; S.pop = 1; ready(); setBall(B2, true); rope.set(T2, -3.1, B2.x); home(1.8); } }
          if (S.v < 0 && S.y <= SUNK) { S.mode = 'hay'; S.y = SUNK; S.over = 0; S.v = 0; hay.plop(9); L.play('puff', 0.7, 0.7); L.play('splash', 0.2, 0.6); straw.burst(HAY, 1.8, 0.4, 130, 9, 5); L.rig.shake = 2; }
        } else if (S.mode === 'chute') { S.over += dt; S.vy += (-6 - S.vy) * (1 - Math.exp(-dt * 1.6)); S.y = Math.max(STANDS, S.y + S.vy * dt); if (S.over > 1.5 && S.over - dt <= 1.5) { if (S.hit === B2 && !S.free) S.done = true; words(true); } }
        else if (S.mode === 'hay') { S.over += dt; if (S.over > 1.3 && S.cam !== 'ride') { S.mode = 'hop'; S.over = 0; } }
        else if (S.mode === 'hop') { if (!S.over) { hay.plop(-5); straw.burst(HAY, 2.2, 0.4, 50, 6, 3); L.play('servo', 0.25, 1.6); } S.over += dt; const k = Math.min(1, S.over / 0.7); S.x = HAY * (1 - k); S.y = SUNK + (STANDS - SUNK) * k + 11 * k * (1 - k); S.turn = PI * (1 - 3 * k); if (k >= 1) { ready(); words(true); L.play('touchdown', 0.3, 1.5); for (let i = 0; i < 10; i++) puffs.spawn(0, 0.4, 0, Math.cos(i * 0.63) * 3, 0.4, Math.sin(i * 0.63) * 3, 0.25, 0.9, '#ffffff', { grow: 1.8, drag: 3 }); if (S.next) { S.next = false; launch(); } } }
        // The nose follows the way it flies, a bit lazily; in the hay it still trembles for a moment.
        if (S.mode !== 'hop') { const want = S.mode === 'chute' ? 0.12 * Math.sin(t * 1.9) : S.mode === 'hay' ? PI : S.mode === 'coast' && S.v < 0 ? PI * smooth(0, 9, -S.v) : 0, s = Math.min(dt, 0.03); S.wt += ((want - S.turn) * 40 - S.wt * 9) * s; S.turn += S.wt * s; }
        if (S.cam === 'rocket') { const down = S.v < -1, off = down ? 8.6 : 3.2; lift(Math.max(S.H + (S.mode === 'burn' ? 0.75 : 1) * dv + (S.y - off - S.H) * (1 - Math.exp(-dt * (S.mode === 'burn' ? 1.8 : 3))), S.y - 8.2 - (down ? 2 : 0))); ease(S.H < 3 && down || S.mode === 'hay' || S.mode === 'hop' || S.mode === 'ready' ? look.lawn() : look.fly(), 1 - Math.exp(-dt * 2.4)); if (S.mode === 'ready' && S.H < 0.05) S.cam = 'lawn'; } else if (S.cam === 'lawn') ease(look.lawn(), 1 - Math.exp(-dt * 5));
        const Y = S.y - S.H, tilt = S.mode === 'chute' ? S.turn : -S.turn + (S.mode === 'hay' ? 0.22 * Math.sin(S.over * 26) * Math.exp(-S.over * 4) : 0); ship.position.set(S.x, Y, S.mode === 'hay' || S.mode === 'hop' ? 0.3 * S.x / HAY : 0); ship.rotation.z = tilt; if (S.mode === 'coast') RK.rotation.y += dt * 0.7; RK.userData.flame.set(S.mode === 'burn' ? 1 : 0, 1, t); chute.g.position.set(S.x - Math.sin(tilt) * (NOSE - 0.1), Y + Math.cos(tilt) * (NOSE - 0.1), 0); chute.g.rotation.z = tilt * 0.7; chute.update(dt);
        const fly = S.mode === 'burn' || S.mode === 'coast'; arrow.g.position.set(S.x + 1.7, Y + (S.v < 0 ? 0.6 : -0.5), 0); arrow.set(fly ? S.v : 0, fly ? f.v0 : 0, S.mode === 'burn', S.mode === 'burn' ? f.v0 : S.mode === 'ready' && !S.lock ? speed.value / KMH : 0);
        for (const c of crumbs) { c.t += dt; c.m.visible = c.t < 0.8; if (c.m.visible) { c.vy -= 22 * dt; c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.rotation.z -= 5 * dt; c.m.scale.setScalar(1 - (c.t / 0.8) ** 2); } }
        for (const b of balls) { b.t += dt; if (!b.on) continue; b.g.rotation.z = Math.sin(t * 0.9 + b.y) * 0.05; b.g.scale.setScalar(b.t < 0.25 ? Math.max(0.05, b.t * 4) : 1 + 0.25 * Math.exp(-b.t * 5) * Math.sin(b.t * 14)); }
        L.loop('rocket', S.mode === 'burn' ? 0.5 : 0, 1.1); L.loop('wind', S.mode === 'coast' ? clamp(Math.abs(S.v) / 60, 0, 1) * 0.35 : 0, 0.8 + Math.abs(S.v) / 90);
        const m = S.cam === 'rocket' && (fly || S.mode === 'chute' || S.mode === 'hay') ? Math.max(0, Math.round(S.y - STANDS)) : -1; if (m !== S.chip) { S.chip = m; const aim = balls.find(b => b.on && b.y > m - 8); L.score(m < 0 ? null : `<span>${m}&nbsp;m</span>${aim ? `<small>balloon:&nbsp;${aim.y}&nbsp;m</small>` : ''}`); }
        rope.update(dt, t); hay.update(dt); straw.update(dt); conf.update(dt); rungs.update(dt); puffs.step(dt);
      },
      arrive() { clearSky(L); },
      dispose() { puffs.end(); },
    };
  },
};
