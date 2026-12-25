// The globe: why the old racer cannot fly to San Francisco and the jet can, but only high up. Beto's globe stands on the stage, and a thread on it shows how far one tank takes a plane. Beside it a slice of the sky
// in a box: the player pulls the plane up and down in it, and the thread grows and shrinks. First the racer: just over the clouds she runs out of breath. She stays there, small, while the jet climbs past her and on, until the clouds lie
// far below (low down: into the sea; high up: there!). Then the zoom glass:
// how much air is in her way down here and up there, and how many drops one kilometre costs. At last the player takes her there, over the thunderstorms and below the height where the fire goes out.
// No stamps, no way to lose. How far, how fast and how thirsty: sim/reach.js, the pushes and the drag of the real flights. Things: toyGlobe.js, airTank.js, noseGlass.js.
import * as THREE from 'three';
import { Hop, reach, left, cruise, glide, way, airAt, OUT, LIGHT } from '../../sim/reach.js';
import { STARVE } from '../../sim/physics3d.js';
import { progress } from '../../game/progress.js';
import { paintOf } from '../../game/paints.js';
import { paintPlane } from '../../view/paint.js';
import { Flame } from '../../view/flame.js';
import { Grains } from '../air.js';
import { Confetti } from '../fair.js';
import { Globe } from '../toyGlobe.js';
import { AirTank, ROOF } from '../airTank.js';
import { NoseGlass } from '../noseGlass.js';
import { BreathGlass } from '../breathGlass.js';
import { mesh, matte } from '../things.js';
import { narrator } from '../../story/narrator.js';
import * as W from '../../ui/widgets.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const HOME = [-34.75, -59.4], BAY = [36.43, -123.8], FAR = way(HOME, BAY) / 1000, FAST = 9;   // the two strips · FAST: how much faster than in the flight the time runs on the way there
const NOTES = [523.25, 587.33, 659.26, 783.99, 880, 1046.5, 1174.7], DROP = 0.005, LOW = 60, HIGH = OUT - 150, WIDE = 65;   // DROP: one drop in the tray, as a share of the tank · the two rings in the box, and how near is in
const GOOD = OUT - 300, STORMS = [[0.24, 1500, 0.46], [0.46, 1700, 0.68], [0.66, 1500, 0.55], [0.85, 1700, 0.75]].map(([k, w, top]) => ({ s: k * FAR * 1000, w, top: top * OUT }));   // GOOD: a height that takes her there with something to spare · storms: where on the way, how wide, how high
const SIZE = { racer: 0.088, jet: 0.060 }, MINI = 0.42;

// A toy of one of the planes: the wheels are up, the propeller or the fire works.
function toy(model, kind) {
  const g = new THREE.Group(), o = model.root.clone(true); g.add(o); paintPlane(o, paintOf(progress.get('paint', 'red'))); const n = {}; o.traverse(q => { if (q.name) n[q.name] = q; if (q.isMesh) q.castShadow = true; }); for (const k in n) if (/^gear_/.test(k)) n[k].visible = false; const flame = kind === 'jet' ? new Flame('jet', 0.42) : null;
  if (flame) { flame.group.rotation.z = -Math.PI / 2; flame.group.position.x = -4.97; g.add(flame.group); } g.scale.setScalar(SIZE[kind]); g.visible = false; g.userData.run = (t, dt, power, air) => { if (n.prop) n.prop.rotation.x += dt * (power > 0.02 ? 9 + 16 * power : 1.5); flame?.set(power, air, t); }; g.userData.flame = flame; return g;
}
// Smoke of the cough, spray of the splash.
class Puffs {
  constructor(fx) { this.g = fx.add(new Grains(fx, { max: 90, stretch: 0, px: 1.2, order: 5, shine: 0.2, soft: 0.6 })); this.p = []; }
  puff(at, n, c, { v = 0.3, r = 0.05, up = 0.1, life = 1, x = 0 } = {}) { for (let i = 0; i < n && this.p.length < 90; i++) { const a = Math.random() * 6.3, q = v * (0.4 + 0.6 * Math.random()); this.p.push({ x: at.x, y: at.y, z: at.z + 0.05, vx: Math.cos(a) * q + x, vy: Math.sin(a) * q * 0.6 + up, vz: 0.1 * Math.random(), r: r * (0.6 + 0.8 * Math.random()), t: 0, life: life * (0.7 + 0.6 * Math.random()), c }); } }
  update(dt) { let n = 0; for (const p of this.p) { p.t += dt; const k = p.t / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= Math.exp(-dt * 2); p.vy *= Math.exp(-dt * 1.4); if (k < 1) this.g.set(n++, p.x, p.y, p.z, p.r * (0.6 + 1.3 * k), 0, 0, 0, ...p.c, (1 - k) * 0.9, 0); } this.p = this.p.filter(p => p.t < p.life); this.g.count = n; this.g.sync(); }
}

export default {
  title: 'One tank of fuel', models: ['racer', 'jet'], clear: true, view: { at: [-0.72, 1.86, 4.6], w: 4.5, h: 2.9, az: 0, el: 4, fov: 32 },
  build(L) {
    const G = L.G, touch = matchMedia('(pointer: coarse)').matches, tell = (id, html) => { const t = narrator.say(id); L.say(html || t); }, said = (sec = 1.2) => (narrator.over && L.st > sec) || (S.hurry && L.st > 0.8);
    L.root.classList.add('paper'); const skip = W.el('<button data-t="skip">Skip</button>'); W.tap(skip, () => G.globed()); L.root.querySelector('.gl-tools').prepend(skip); L.root.querySelector('[data-t=slow]').remove(); const limit = L.rig.limit; L.rig.limit = [0, 0, 0];
    G.box = 5.5; G.focus.set(0, 1.4, 4.6).applyMatrix4(G.M); L.dim(1); G.curtain.draw(true, 0.01);
    const globe = new Globe(L.set, { at: [-1.75, 1.86, 4.5], r: 1.08 }), tank = new AirTank(L.set, { at: [0.78, 0.58, 4.6], w: 1.30, h: 2.50 }), glass = new NoseGlass(L.set, { at: [2.62, 2.12, 4.6], r: 0.74 }), breath = new BreathGlass(L.set, { at: [-0.45, 1.98, 6.05], r: innerHeight < 520 ? 0.60 : 0.64, apart: 0.80 }), puffs = new Puffs(L.fx), party = new Confetti(L.fx, 260); globe.pin(...HOME, '#e8483a'); const star = globe.pin(...BAY, '#ffd24a', true); globe.route(HOME, BAY, FAR);
    const big = {}, small = {}; for (const k of ['racer', 'jet']) { if (!L.models[k]) continue; big[k] = L.add(toy(L.models[k], k)); big[k].rotation.y = -0.28; small[k] = toy(L.models[k], k); small[k].scale.setScalar(SIZE[k] * MINI); globe.ball.add(small[k]); }
    // The old lady stays where she had to give up, small and at the side, and the jet climbs past her: S.stay 0 … 1 on her way there, above 1 she leaves.
    const old = L.models.racer ? L.add(toy(L.models.racer, 'racer')) : null; if (old) old.rotation.y = -0.28;
    const ring = mesh(new THREE.TorusGeometry(0.30, 0.018, 10, 48), matte('#ffd24a', { emissive: '#ffd24a', emissiveIntensity: 0.7 }), L.set, false); ring.visible = false;
    // S.want: where the player wants her · S.h: where she is · S.km: how far the thread goes now · mode: 'try' (the box only) or 'trip' (S.hop flies)
    const S = { kind: 'racer', mode: 'try', want: LOW, h: LOW, km: 0, lit: true, vh: 0, beads: 0, slide: 0, roll: 0, nose: 0, tries: 0, hop: null, px: 0, cough: 0 }, at = V3(0, 0, 0), tmp = V3(0, 0, 0), ceil = reach('racer', ROOF).top;

    // ---------- Pulling: anywhere on the picture, on the grip, or with the keys ----------
    const perPx = () => { const a = G.screen(tmp.set(tank.x, tank.y(0), tank.z)).y, b = G.screen(tmp.set(tank.x, tank.y(500), tank.z)).y; return 500 / Math.max(40, a - b); };
    const pull = m => { if (!S.game) return; S.want = clamp(m, 10, ROOF - 60); S.touched = true; S.used = (S.used || 0) + 1; }, move = dy => pull(S.want - dy * perPx()); let ptr = null;
    const onDown = e => { if (e.target !== G.canvas || ptr) return; ptr = { id: e.pointerId, y: e.clientY }; S.hurry = !S.game; }, onMove = e => { if (ptr?.id !== e.pointerId) return; move(e.clientY - ptr.y); ptr.y = e.clientY; }, onUp = e => { if (ptr?.id === e.pointerId) ptr = null; }; addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    const grip = on => { S.used = 0; if (!on) return L.untag('grip'); const g = L.grip('grip', () => at, { move: (dx, dy) => move(dy) }, 'v'); return g; };
    const reached = () => S.km >= FAR - 0.02 && S.lit, score = () => L.score(`<b>One tank</b> <em>${S.km.toFixed(1)}<small> of ${FAR.toFixed(1)} km</small></em>`), signs = on => { if (!on) return L.untag('home', 'bay'); L.tag('home', 'Buenos Aires', () => globe.spot(globe.place(...HOME, 0.17)), { side: innerHeight < 520 ? 'b' : 'r', gap: 12 }); L.tag('bay', 'San Francisco', () => globe.spot(globe.place(...BAY, 0.20)), { side: 't' }); };
    const views = { breath: { at: [-0.45, innerHeight < 520 ? 1.96 : 1.88, 6.05], w: 3.3, h: innerHeight < 520 ? 1.9 : 2.1, az: 0, el: 2, fov: 32 }, both: { at: [-0.72, 1.86, 4.6], w: 4.5, h: 2.9, az: 0, el: 4, fov: 32 }, glass: { at: [1.62, 1.72, 4.6], w: 3.5, h: innerHeight < 520 ? 3.15 : 2.85, az: 3, el: 3, fov: 32 }, end: { at: [-1.55, 1.95, 4.6], w: 2.7, h: 2.4, az: -8, el: 8, fov: 32 } };
    // The other plane slides in from the right, the old one leaves to the left.
    const swap = kind => { const was = S.kind, stays = was === 'racer' && old; S.game = false; L.play('puff', 0.4, 1.2); if (stays) S.stay = 0; return L.tween(0.55, k => { if (stays) S.stay = k; else S.slide = k; }).then(() => { big[was] && (big[was].visible = false); small[was] && (small[was].visible = false); S.kind = kind; S.slide = -1; S.want = S.h = LOW; S.lit = true; S.vh = 0; S.game = true; return L.tween(0.6, k => { S.slide = k - 1; }); }); };
    const tag = (id, m) => { const n = Math.round(18 * airAt(m)), d = Math.round(cruise('jet', m).km / DROP); L.tag(id, `<b>${n}</b> balls of air<br><b>${d}</b> drops for 1 km`, () => tmp.set(tank.x - 0.62, tank.y(m), tank.z + 0.2).clone(), { side: 'l', gap: 10, col: m > OUT / 2 ? '#a8f07a' : '#ffb08a' }); return [n, d]; };

    // ---------- What happens in the air ----------
    const out = () => { S.lit = false; S.vh = 0; tank.edge.visible = true; L.play('miss', 0.4); L.play('puff', 0.6, 0.7); L.pop('Pfff!', at, 'bad'); puffs.puff(tmp.copy(at).add(V3(-0.3, 0, 0)), 14, [0.86, 0.90, 0.96], { v: 0.25, x: -0.3 }); if (!S.toldOut && S.mode === 'try') { S.toldOut = true; tell('glout', '<u>Too high!</u> No air, no fire. Let her fall a little, and it <b>lights again</b>.'); } };
    const lit = () => { S.lit = true; S.want = Math.min(S.want, LIGHT - 20); L.play('whoomph', 0.4, 1.3); L.pop('Whoomph!', at, 'good'); };
    const hit = c => { if (S.hurt > 0) return; S.hurt = 1.1; const p = S.hop; p.h = Math.max(20, p.h - 0.2 * OUT); p.v *= 0.72; p.fuel = Math.max(0.001, p.fuel - 0.05); L.rig.shake = 1.4; L.play('crash', 0.22, 1.7); L.play('spark', 0.6, 0.7); L.pop('Krrach!', at, 'bad'); c.t = 0; S.hits = (S.hits || 0) + 1; };
    const splash = () => { S.wet = 0; S.tries++; L.play('splash', 0.55, 1.1); const k = S.hop.s / 1000 / FAR; globe.spot(globe.along(Math.max(0, k), 0.03), tmp); puffs.puff(tmp, 26, [0.80, 0.93, 1], { v: 0.35, up: 0.35, r: 0.035, life: 1.1 }); L.shout('Splash!', 'bad', 1.4); tell('glwet', 'The tank was <u>empty</u>. Once more, and <b>a little higher!</b>'); };
    const start = () => { S.mode = 'trip'; S.hop = new Hop('jet'); S.wet = null; S.h = 0; S.hurt = 0; S.hits = 0; S.lit = true; S.want = Math.max(LOW, S.tries > 1 ? GOOD : 0); S.px = -0.30; tank.storms(STORMS); L.play('takeoff', 0.3, 1.2); };

    // ---------- Every frame ----------
    const take = what => { if (L.stepId !== (what === 'sip' ? 'breath' : 'gulp') || S.asked === what) return; S.asked = what; L.untag(what); L.play('click', 0.5); if (what === 'sip') { breath.sip(); L.play('puff', 0.35, 0.8); } else { breath.gulp(); L.play('whoomph', 0.4, 0.9); } };
    breath.onBall = () => L.play('tick', 0.2, 1.4); breath.onBang = k => { L.play('backfire', 0.25 + 0.4 * k, 1.25); L.pop('Pff!', breath.left, 'bad'); };
    const M = {
      S, breath, take, pull, skip, glass, tank, globe, FAR, LOW, HIGH, GOOD, OUT, STORMS, SHIFT: LIGHT, swap, reached,
      key(e, on) { if (on && !e.repeat && (e.code === 'Space' || e.code === 'Enter') && !S.game) { const w = L.tags.has('sip') ? 'sip' : L.tags.has('gulp') ? 'gulp' : null; if (w) take(w); else S.hurry = true; } if (on && /^Arrow(Up|Down)$/.test(e.code)) e.preventDefault(); },
      update(dt, t, real) {
        const up = (L.ks.has('ArrowUp') || L.ks.has('KeyW') ? 1 : 0) - (L.ks.has('ArrowDown') || L.ks.has('KeyS') ? 1 : 0); if (up) pull(S.want + up * 0.42 * ROOF * real); const jet = S.kind === 'jet', was = S.h; let speed = 0, power = 0.8;
        if (S.mode === 'trip') {
          const p = S.hop; S.hurt = Math.max(0, S.hurt - real);
          if (S.wet !== null) { S.wet += real; S.h = Math.max(0, S.h - 0.36 * ROOF * real); power = 0; if (S.wet > 2.2 && narrator.over || S.wet > 5) start(); }
          else if (!S.done) { const n = 4; for (let i = 0; i < n; i++) { p.step(real * FAST / n, S.want); if (p.event === 'out') out(); if (p.event === 'lit') lit(); if (p.event === 'empty') { splash(); break; } } S.h = p.h; S.lit = p.lit; speed = p.v; power = p.lit ? 0.9 : 0; const c = tank.hit(p.s, p.h); if (c) hit(c); if (S.wet === null) { S.far = (S.far || 0) - real; if (S.far <= 0) { S.far = 0.12; S.to = (p.s + left(p, clamp(S.want, 30, OUT - 10))) / 1000; } if (p.s / 1000 >= FAR) S.done = true; } }
          tank.scroll = p.s; S.km = mix(S.km, S.to || 0, Math.min(1, real * 5));
        } else {
          if (!S.lit) { S.vh = Math.min(0.26 * ROOF, S.vh + 0.42 * ROOF * real); S.h -= S.vh * real; if (S.h < LIGHT) lit(); } else { const to = jet ? S.want : Math.min(S.want, ceil + 6 * Math.sin(t * 5)); S.h += clamp((to - S.h) * 9, -0.9 * ROOF, jet ? 0.7 * ROOF : 420 * Math.max(0.2, airAt(S.h))) * real; if (jet && S.h > OUT) out(); }
          const f = cruise(S.kind, Math.max(5, S.h)); speed = f ? f.v : 45; power = !S.lit ? 0 : jet ? 0.8 : airAt(S.h); const to = S.show ? (S.lit ? reach(S.kind, S.h).s : glide(S.kind, S.h)) / 1000 : 0; S.km += clamp((to - S.km) * 6, -26, 13) * real;
          if (!jet && S.game && airAt(S.h) * 1.225 < STARVE * 1.1) { S.high = (S.high || 0) + real; if ((S.cough -= real) <= 0) { S.cough = 0.22 + 0.5 * Math.random(); L.play('backfire', 0.35, 0.9 + 0.4 * Math.random()); puffs.puff(tmp.copy(at).add(V3(0.12, -0.03, 0)), 5, [0.16, 0.15, 0.17], { v: 0.12, x: -0.5, r: 0.04 }); S.jerk = 1; if (Math.random() < 0.5) L.pop('Cough!', at, 'bad'); } }
        }
        S.calm = Math.abs(S.h - was) < 0.08 * ROOF * real; if (S.used > 25 && !L.tags.get('grip')?.e.classList.contains('held')) grip(false);   // found out how: the grip need not cover her any more
        const n = globe.pull(S.km, reached()); if (n > S.beads) L.chime(NOTES[Math.min(6, n - 1)], 0.16, 0.9); else if (n < S.beads) L.play('tick', 0.25, 0.7 + n * 0.08); S.beads = n; if (reached() !== S.there) { S.there = reached(); if (S.there) { L.play('hoop', 0.4, 1.2); S.jump = 1; } } S.jump = Math.max(0, (S.jump || 0) - real * 1.4); const head = star.userData.head; head.rotation.y = t * (S.there ? 3.2 : 0.7); head.scale.setScalar((S.there ? 1.5 : 1.15) + 0.7 * Math.sin(Math.PI * S.jump)); head.material.emissiveIntensity = S.there ? 0.9 : 0.3;
        // The toy in the box, and the small one on the globe: it hangs at the end of the thread, or flies along it.
        S.jerk = (S.jerk || 0) * Math.exp(-real * 9); const vh = (S.h - was) / Math.max(real, 1e-3); S.nose = mix(S.nose, clamp(vh / (0.7 * ROOF), -0.55, 0.5), Math.min(1, real * 7)); at.set(tank.x + S.px + S.slide * 1.5 - S.jerk * 0.04, tank.y(S.h) + Math.sin(t * 2.1) * 0.006, tank.z + 0.02); const b = big[S.kind], s = small[S.kind]; tank.update(real, S.h, S.game || S.mode === 'trip' ? Math.max(30, speed) : 60, 0.3, S.px);
        if (old) {
          old.visible = S.stay != null && S.stay < 1.99; if (old.visible) { const k = Math.min(1, S.stay), away = Math.max(0, S.stay - 1); old.scale.setScalar(SIZE.racer * (1 - 0.48 * k) * (1 - away)); old.position.set(tank.x - 0.44 * k - 0.3 * away, tank.y(ceil) + 0.012 * Math.sin(t * 5) - 0.05 * (S.oldJerk || 0), tank.z + 0.02 - 0.05 * k); old.rotation.z = 0.10 * Math.sin(t * 1.7) - 0.12 * (S.oldJerk || 0); S.oldJerk = (S.oldJerk || 0) * Math.exp(-real * 5); old.userData.run(t, real, 0.4, 1);
            const past = jet && S.h > ceil && was <= ceil && S.game; S.oldCough = (S.oldCough ?? 1) - real; if (S.stay === 1 && (S.oldCough <= 0 || past)) { S.oldCough = 1.4 + 1.6 * Math.random(); S.oldJerk = 1; puffs.puff(tmp.copy(old.position).add(V3(0.08, -0.01, 0)), 4, [0.16, 0.15, 0.17], { v: 0.08, x: -0.3, r: 0.028 }); if (past) { L.play('backfire', 0.3, 1.1); L.play('hoop', 0.35, 1.4); } } }
        }
        if (b) { b.visible = Math.abs(S.slide) < 0.98 && !(S.kind === 'racer' && S.stay != null); b.position.copy(at); b.rotation.z = S.nose + S.jerk * 0.06; b.rotation.x = Math.sin(t * 1.3) * 0.05 + (S.hurt > 0 ? Math.sin(t * 34) * 0.2 * S.hurt : 0); b.userData.run(t, real, power, airAt(S.h)); }
        if (s) { s.visible = S.show && Math.abs(S.slide) < 0.5; s.userData.run(t, real, power, 1); const lift = 0.03 + 0.12 * S.h / OUT; if (S.mode === 'trip') { const q = S.hop.s, k = Math.max(0, q / 1000 / FAR); if (q < 0) { const a = (1 + q / 2400) * Math.PI * 2; globe.ride(s, 0, lift); const f = V3(1, 0, 0).applyQuaternion(s.quaternion), r = V3(0, 0, 1).applyQuaternion(s.quaternion); s.position.addScaledVector(f, Math.sin(a) * 0.10).addScaledVector(r, (1 - Math.cos(a)) * 0.10); s.rotateY(-a); } else globe.ride(s, Math.min(k, 1), S.wet !== null ? Math.max(-0.06, 0.05 - S.wet * 0.15) : S.done ? mix(lift, 0.03, Math.min(1, L.st)) : lift); } else globe.ride(s, S.km / FAR, 0.04, Math.sin(t * 1.7) * 0.06); }
        if (ring.visible) { const near = Math.abs(S.h - S.ringAt) < WIDE; ring.position.set(tank.x, tank.y(S.ringAt), tank.z + 0.04); ring.rotation.set(0, 0.55, 0); const p = 1 + 0.05 * Math.sin(t * 5); ring.scale.set(1.35 * p, 0.50 * p, 1); ring.material.emissiveIntensity = near ? 1 : 0.5 + 0.2 * Math.sin(t * 5); }
        globe.ball.rotation.y = (S.turn ?? 0) + Math.sin(t * 0.35) * 0.02; const f = S.kind === 'jet' && cruise('jet', S.h); glass.set({ air: airAt(S.h), drops: f ? Math.round(f.km / DROP) : 0, lit: S.lit }); glass.update(real); if (glass.count !== S.count && glass.to) { S.count = glass.count; L.tag('count', `<b>${glass.count}</b> balls of air`, tmp.set(2.62, 2.92, 4.7).clone(), { side: 't', col: '#8fd3fb' }); L.tag('fuel', `<b>${f ? Math.round(f.km / DROP) : 0}</b> drops for 1 km`, tmp.set(2.62, 0.98, 4.7).clone(), { side: 'b', col: '#ffc04a', gap: 8 }); }
        breath.update(real); puffs.update(real); party.update(real); if (L.scoreEl && !L.scoreEl.hidden) score();
        L.loop('engine', jet || S.slide ? 0 : 0.10 + 0.05 * power, 0.75 + 0.35 * airAt(S.h), 0.15); L.loop('jet', jet && S.lit && !S.slide ? 0.10 + 0.05 * airAt(S.h) : 0, 0.7 + 0.3 * airAt(S.h), 0.12); L.loop('wind', 0.05 + 0.05 * airAt(S.h), 0.8, 0.3);
      },
      dispose() { L.rig.limit = limit; removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); globe.dispose(); tank.dispose(); glass.dispose(); breath.dispose(); for (const o of [...Object.values(big), ...Object.values(small)]) o.userData.flame?.group.removeFromParent(); },
    };
    glass.onHit = () => { if (glass.to && !(S.tock > L.t)) { S.tock = L.t + 0.09; L.play('tick', 0.12, 1.5); } };
    const keys = touch ? 'Drag her <b>up and down</b>.' : 'Drag her, or press <b>↑</b> and <b>↓</b>.';
    // The rings in the zoom step: hold her inside for a moment, and the numbers stay on the ruler.
    const hold = (m, id, dt) => { S.ringAt = m; ring.visible = true; const inside = Math.abs(S.h - m) < WIDE && S.lit; S.in = clamp((S.in || 0) + (inside ? dt / 1.3 : -dt * 0.8), 0, 1); L.hold(S.in > 0.02 ? S.in : -1); if (S.in < 1) return false; S.in = 0; L.hold(-1); tag(id, m); L.play('checkpoint', 0.45, m > OUT / 2 ? 1.2 : 1); return true; };
    L.script([
      { id: 'racer', enter: () => { S.turn = -3.6; L.tween(2.0, k => { S.turn = -3.6 * (1 - k) ** 3; }).then(() => { signs(true); }); L.wait(0.5).then(() => { S.show = S.game = true; grip(true); }); S.km = 0; score(); tell('glold', `Our little planet! And this thread shows <b>how far one tank takes</b> the old lady. <b>Pull her up!</b>`); },
        update: () => { if (S.high > 0.9 && !S.gasp && (narrator.over || S.high > 2.4)) { S.gasp = L.st; grip(false); tell('glgasp', 'Hear her cough? Up there she gets <u>too little air</u>. San Francisco is <b>too far for her</b>.'); } }, hint: () => `${keys} How long can you make the thread?`, after: 9, until: () => S.gasp && narrator.over && L.st > S.gasp + 2 },
      // Why the jet can still breathe up here: one sip of the old engine, and one gulp of the jet in the same moment.
      { id: 'breath', enter: () => { S.game = false; S.hurry = false; S.asked = null; S.want = S.h = ceil; breath.air = airAt(S.h); L.untag('grip'); signs(false); L.score(null); L.rig.go(views.breath, 1.4); breath.open(true); L.play('servo', 0.25, 1.4); tell('glsip', 'And the jet? Shall we see how the two of them <b>breathe up here?</b> First the old lady: <b>one sip!</b>');
          L.wait(1.3).then(() => { L.tag('sip', 'One sip!', () => tmp.copy(breath.left).setY(breath.left.y - 0.40).clone(), { side: 'b', gap: 26, tap: () => take('sip') }); L.tags.get('sip').e.classList.add('spot'); }); },
        update: () => { if (breath.sipT >= 0) L.tag('sipped', `<b>${breath.sipped}</b> balls of air`, tmp.copy(breath.left).setY(breath.left.y + 0.66).clone(), { side: 't', col: '#ffb08a', gap: 6 }); if (S.asked === 'sip' && breath.sipT > 2.3 && !S.said2) { S.said2 = L.st; tell('glstraw', 'So few! She <b>sips</b> her air through a pipe, one little gulp at a time. And up here each gulp is <u>nearly empty</u>.'); } }, hint: () => touch ? 'Tap <b>One sip!</b>' : 'Click <b>One sip!</b> or press the space bar.', after: 8, until: () => S.said2 && (narrator.over || S.hurry) && L.st > S.said2 + 1.2 },
      { id: 'gulp', enter: () => { S.hurry = false; S.said2 = 0; tell('glgulp', 'And now the jet. She flies so fast, with her <b>mouth wide open!</b> The air rushes in by itself.'); L.tag('gulp', 'One gulp!', () => tmp.copy(breath.right).setY(breath.right.y - 0.40).clone(), { side: 'b', gap: 26, tap: () => take('gulp') }); L.tags.get('gulp').e.classList.add('spot'); },
        update: () => { if (breath.gulpT >= 0) L.tag('gulped', `<b>${breath.gulped.toLocaleString('en-US')}</b> balls of air`, tmp.copy(breath.right).setY(breath.right.y + 0.66).clone(), { side: 't', col: '#a8f07a', gap: 6 }); if (breath.gulpDone && !S.said2 && (narrator.over || L.st > 9)) { S.said2 = L.st; L.play('checkpoint', 0.45); tell('glmore', 'The <b>same thin air</b>, and still so much of it. That is why we climb on <b>with the jet</b>, and not with the old lady!'); } }, hint: () => touch ? 'Tap <b>One gulp!</b>' : 'Click <b>One gulp!</b> or press the space bar.', after: 8, until: () => S.said2 && (narrator.over || S.hurry) && L.st > S.said2 + 1.6, leave: () => { breath.open(false); L.untag('sip', 'sipped', 'gulp', 'gulped'); L.rig.go(views.both, 1.3); signs(true); score(); S.game = true; } },
      { id: 'jet', enter: () => { L.untag('grip'); swap('jet').then(() => grip(true)); tell('gljet', 'So here comes the <b>jet!</b> How high must she fly to get there? <b>Try it!</b>'); }, update: dt => { S.held = S.game && !S.slide && reached() ? (S.held || 0) + (S.calm ? dt : 0) : 0; }, hint: () => `${keys} The thread must reach <b>the star</b>.`, after: 11, until: () => S.held > 0.9 && L.st > 3 },
      { id: 'there', enter: () => { L.shout('Yes!', 'good', 1.6); L.play('win', 0.4); party.burst(globe.spot(globe.place(...BAY, 0.2), tmp), 60, { up: 1.5, wide: 1.1, size: 0.022, floor: 0 }); tell('glthere', 'The thread is there! All the way to San Francisco, on <b>one single tank</b>.'); }, until: () => said(2.4) },
      { id: 'why', enter: () => { S.hurry = false; signs(false); if (S.stay != null) L.tween(0.6, k => { S.stay = 1 + k; }); grip(false); L.score(null); L.rig.go(views.glass, 1.5); glass.open(true); S.count = -1; L.play('servo', 0.25, 1.4); tell('glwhy', 'But why does she get so far up there? Look at the air! <b>Every ball is in her way.</b>'); L.wait(1.5).then(() => grip(true)); },
        update: dt => { if (L.st < 1.6 || S.got) return; if (hold(LOW, 'low', dt)) S.got = L.st; }, hint: () => `${keys} Hold her in the <b>golden ring</b> near the ground, and count.`, after: 7, until: () => S.got && narrator.over && L.st > S.got + 0.8 },
      { id: 'thin', enter: () => { S.got = 0; S.ringAt = HIGH; L.say(`And now up into the <b>upper ring</b>. How many are left there?`); },
        update: dt => { if (S.got) return; if (hold(HIGH, 'high', dt)) { S.got = L.st; ring.visible = false; tell('glthin', '<b>Few balls</b> in her way, so she needs <b>only a few drops</b>. But the fire must breathe, too!'); } }, hint: () => `${keys} Slowly! Just <b>below the dashed line</b> the fire still burns.`, after: 9, until: () => S.got && said(S.got + 2) && L.st > S.got + 2 },
      { id: 'trip', enter: () => { S.hurry = false; ring.visible = false; L.untag('low', 'high', 'count', 'fuel'); glass.open(false); L.rig.go(views.both, 1.4); signs(true); tank.edge.visible = true; start(); S.game = true; S.km = 0; score(); L.wait(0.8).then(() => grip(true)); tell('glgo', 'Now <b>take her there!</b> Over the storms, but <b>never higher than the fire can breathe</b>.'); },
        update: () => { if (narrator.over && L.st > 6 && S.wet === null && !S.quietNow) { S.quietNow = true; L.say(''); } if (S.wet !== null) S.quietNow = false; }, until: () => S.done },
      { id: 'end', enter: () => { S.game = false; S.hurry = false; grip(false); L.untag('home'); L.score(null); L.rig.go(views.end, 1.6); L.shout('Landed!', 'ace', 2.0); L.play('win', 0.5); party.burst(globe.spot(globe.place(...BAY, 0.25), tmp), 110, { up: 1.8, wide: 1.4, size: 0.024, floor: 0 }); tell('glend', 'San Francisco! You see, we don’t need a <i>bigger tank</i>. We only need <b>thinner air</b>.'); }, until: () => said(3), leave: () => { G.globed(); } },
      { id: 'over' },
    ]); return M;
  },
};
