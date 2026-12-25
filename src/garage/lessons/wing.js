// The wing: the racer's own wing on a rail in front of the home-made wind tunnel. Give it wind, tilt it, put a flag on one of two puffs and see
// them race, find the angle where the air lets go, double the wind, load it with crates, count the air that did it, then play the bells: a song you can only play by flying the wing up and down.
// The smoke, the arrows, the lift and the way the wing climbs all come from the same flow (sim/panels.js, garage/wingflow.js).
import * as THREE from 'three';
import { PanelWing, section, WINGS, liftAt, letGo, onsetFor } from '../../sim/panels.js';
import { Flecks, Smoke, Grains } from '../air.js';
import { WingFlow } from '../wingflow.js';
import { wingModel, racerWing, Arrow, bell, mesh, paint, matte } from '../things.js';
import { pullKeys } from '../../platform/input.js';
import { keyName } from '../../ui/widgets.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, V3 = (x, y, z = ROOT + 0.16) => new THREE.Vector3(x, y, z);
const SC = 0.9, S0 = 0.95, S1 = 4.6, ROOT = 5.95, PIVOT = [0.75, racerWing(S0).y + 0.03], LOW = 1.42, HIGH = 4.0, STOP = 2.75;   // the wing: scale, where it is cut, where the cut stands (z), the rail; STOP: the red collars on it that hold the wing in the picture, arrows and all, while the arrows show
const RHO = 1.225, G = 9.81, KG = 6.5, GRIP = 3, SAFE = 12;   // KG: the wing with its slider · GRIP: air that has let go takes hold again only at a tilt so many degrees smaller, as on a real wing. Without it the wing
// rose, stalled at the top, fell, was caught again and rose, for ever · SAFE: as far as the tilt goes in the first steps, where the air still holds on. The stall belongs to the step 'edge'
let area = 0; for (let i = 0; i < 60; i++) area += racerWing(S0 + (S1 - S0) * (i + 0.5) / 60).chord * (S1 - S0) / 60 * SC * SC;
// The song: “Twinkle, Twinkle, Little Star”, an old French tune, and the top bell for the end. [bell, strokes]
const TUNE = [[1, 2], [5, 2], [6, 2], [5, 1], [4, 2], [3, 2], [2, 2], [1, 1], [5, 2], [4, 2], [3, 2], [2, 1], [1, 2], [5, 2], [6, 2], [5, 1], [4, 2], [3, 2], [2, 2], [1, 1], [8, 1]], LINE2 = 8, LINE3 = 12, TOPBELL = 20,
  SCALE = [523.25, 587.33, 659.26, 698.46, 783.99, 880, 987.77, 1046.5], BELL = i => 1.62 + (i - 1) * 0.305;

export default {
  title: 'The wing', models: ['tunnel'],
  view: { at: [-2.1, 2.15, 4.6], w: 10.4, h: 4.7, az: 25, el: 7, fov: 40 },
  build(L) {
    const T = L.models.tunnel, W = WINGS.racer, cRef = racerWing(S0).chord * SC;
    // ---------- What stands there ----------
    if (T) { L.add(T.root); T.root.visible = true; }
    const fan = T?.nodes.fan, rake = T?.nodes.rake, dial = T?.nodes.dial, carriage = T?.nodes.carriage;
    if (rake) rake.position.z = ROOT + 0.06;
    const P = new PanelWing(section(W.shape, 24)), wing = wingModel({ plan: racerWing, shape: W.shape, s0: S0, s1: S1, pivot: PIVOT, scale: SC }); L.add(wing); wing.scale.z = -1;
    const pin = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 18).rotateX(Math.PI / 2), paint('#d9a441', { metalness: 0.7, roughness: 0.3 }), L.set);
    const flow = new WingFlow([{ panels: P, plan: racerWing, s0: S0, s1: S1, scale: SC, pivot: PIVOT, frame: new THREE.Matrix4(), mirror: true }], 6), frame = flow.wings[0].frame;
    const phone = Math.min(innerWidth, innerHeight) < 520, low = innerHeight < 520;   // low: a phone on its side, where the signs stand beside the arrows, or they would need more room than the wing
    const air = L.fx.add(new Flecks(L.fx, { glsl: flow.glsl, uniforms: flow.u, keep: true, size: phone ? [32, 32] : [48, 44], life: 14, len: 0.018, width: 0.009, alpha: 0.62,
      born: 'float a = r.y * 6.2832, q = sqrt(r.z) * 1.68; return vec3(first ? mix(-5.0, 7.5, r.x) : -5.0 + r.x * 0.2, 2.4 + sin(a) * q, 4.6 + cos(a) * q);', gone: 'p.x > 7.6 || p.y < 0.06' }));
    const N = 15, smoke = L.fx.add(new Smoke(L.fx, { glsl: flow.glsl, uniforms: flow.u, keep: true, from: Array.from({ length: N }, (_, i) => new THREE.Vector3(-4.5, 0.95 + i * 0.205, ROOT + 0.05)), points: 240, every: 1 / 75, width: 0.017, grow: 0.016, alpha: 0.95 })); smoke.on = false;
    const puffs = L.fx.add(new Grains(L.fx, { max: 300, stretch: 0.02, order: 5, shine: 0.25, soft: 0.6 })), pq = [];
    const up = new Arrow(L.set, '#35b26b', { r: 0.06, k: 0.115 }), down = new Arrow(L.set, '#7a4fd0', { r: 0.06, k: 0.115 }), push = new Push(L.set, P);
    // Bells on the rail.
    const bells = SCALE.map((f, i) => { const b = bell(0.15 - i * 0.006); b.position.set(1.02, BELL(i + 1), ROOT + 0.62); b.userData = { swing: 0, i }; b.visible = false; L.add(b); return b; }), rail = mesh(new THREE.CylinderGeometry(0.018, 0.018, 3.1, 10), paint('#6d747d', { metalness: 0.6 }), L.set); rail.position.set(1.02, 2.75, ROOT + 0.82); rail.visible = false;
    const lit = mesh(new THREE.TorusGeometry(0.24, 0.026, 10, 40), matte('#ffd35c', { emissive: '#ffb81f', emissiveIntensity: 1 }), L.set, false); lit.visible = false;
    const arm = mesh(new THREE.BoxGeometry(1.0, 0.035, 0.035).translate(0.5, 0, 0), paint('#c9cdd2', { metalness: 0.6, roughness: 0.35 }), L.set); arm.visible = false;
    const crates = [0, 1, 2, 3].map(i => crate(L.set, i)), stop = [-0.385, 0.385].map(x => { const c = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 16), paint('#d93a2b'), L.set); c.position.set(x, 0, 6.9); return c; });
    let one = 4; for (let a = 0, b = 12, i = 0; i < 30; i++) { one = (a + b) / 2; if (0.5 * RHO * 36 * area * liftAt(W, one) > KG * G) b = one; else a = one; }   // the tilt at which a wind of 6 m/s just carries the wing

    // ---------- What happens ----------
    const S = { low: LOW, top: STOP, hold: 0, ak: 0.055, off: 0, h: LOW, vh: 0, angle: 0, cmd: 0, wind: 0, set: 0, free: false, lift: 0, kg: KG, lift_s: 0, aeff: 0, sep: 0, push: false, arrows: false, spin: 0, best: 0, stalls: 0, stalled: false, dead: 0 };
    const pull = pullKeys(), push2 = pull[0] === 'ArrowUp' ? ['ArrowDown', 'KeyS'] : ['ArrowUp', 'KeyW'];   // the keys that lift the nose and those that lower it, as in flight
    const tilt = L.slider('right', { label: 'Tilt', min: -6, max: SAFE, value: 0, unit: '°', keys: [push2[0], pull[0], push2[1], pull[1]], ends: ['nose down', 'nose up'], onChange: v => { S.cmd = v; } }); L.show(tilt, false); tilt.pace = 0.5;
    const start = L.button('right', { label: 'Start the fan', key: 'Space', kind: 'gold big', onClick: () => { S.set = 6; L.play('starter', 0.35, 1.5); L.show(start, false); } }); L.show(start, false);
    const at = new THREE.Vector3(), nose = () => { const a = racerWing(S0), x = -(a.le - PIVOT[0]) * SC, c = Math.cos(S.angle * D), s = Math.sin(S.angle * D); return at.set(x * c - 0.28, S.h - x * s, ROOT + 0.05); };
    let grip = null; const gripOn = v => { if (v && !grip) grip = L.grip('tilt', nose, { start: () => { L.rig.limit[0] = 38; }, move: (dx, dy) => tilt.set(tilt.value - dy * 0.14, true) }); else if (!v && grip) { L.untag('tilt'); grip = null; } };
    L.onDrag(wing, { can: () => S.tiltable, move: (p, dx, dy) => tilt.set(tilt.value - dy * 0.14, true) });
    const tiltable = v => { S.tiltable = v; L.show(tilt, v); gripOn(v); }, urge = dir => L.urge('tilt', dir, (dir === 'up' ? pull : push2)[0]);   // the sign on the grip: which way to pull it now

    const step = dt => {   // the wing on its rail
      S.wind += clamp(S.set - S.wind, -5 * dt, 3.2 * dt); S.angle += clamp(S.cmd - S.angle, -46 * dt, 46 * dt);
      const V = Math.max(S.wind, 0.01), slip = Math.atan2(S.vh, Math.max(V, 1)) / D, a = clamp(S.angle - slip, -25, 32), g = letGo(W, a), full = W.stall + 2.6; S.off = clamp(S.off, g, letGo(W, Math.abs(a) + GRIP)); S.sep += (S.off - S.sep) * Math.min(1, dt * (S.off > S.sep ? 12 : 5));
      // off: how much of the top has let go and not yet taken hold again. That part lifts no more than a wing stalled right through.
      const c0 = liftAt(W, a), cl = Math.abs(a) < full && S.off > g ? c0 + (liftAt(W, Math.sign(a) * full) * Math.min(1, Math.abs(a) / SAFE) - c0) * (S.off - g) / (1 - g) : c0, q = 0.5 * RHO * V * V * area; S.aeff = a; S.cl = cl; S.lift = q * cl; S.lift_s += (S.lift - S.lift_s) * Math.min(1, dt * 14);
      const buffet = S.sep * q * 0.12 * Math.sin(L.t * 41) + S.sep * q * 0.09 * Math.sin(L.t * 23.3);
      if (S.free) { const m = S.kg, near1 = S.hold && Math.abs(S.lift / (m * G) - 1) < 0.1, F = S.lift + buffet - m * G - (near1 ? m * (2.6 * (S.h - S.hold) + 2.2 * S.vh) : 0); S.vh += F / m * dt; S.vh *= Math.exp(-dt * 0.7); S.h += S.vh * dt; if (S.h < S.low) { if (S.vh < -0.5) { L.play('touchdown', clamp(-S.vh * 0.2, 0.1, 0.5), 1.5); L.rig.shake = 0.6; } S.h = S.low; S.vh = S.sep > 0.3 ? 0 : Math.max(0, -S.vh * 0.18); } if (S.h > S.top) { S.h = S.top; if (S.vh > 0.4) L.play('click', 0.3, 0.8); S.vh = Math.min(0, -S.vh * 0.2); } } else S.vh = 0;
      const now = S.sep > 0.45 && V > 3; if (now && !S.stalled) { S.stalls++; S.onStall?.(); } if (now) S.stalled = true; else if (S.sep < 0.12) S.stalled = false;
      frame.makeTranslation(0, S.h, ROOT + S0 * SC).multiply(new THREE.Matrix4().makeScale(1, 1, -1));
      const on = onsetFor(P, W, a, cl); P.place(S.angle * D); if (V > 0.6) P.step(Math.min(dt, 0.05) * V / cRef, { sep: S.sep, nose: W.nose, onset: [1, on[1] - S.vh / V], cl }); else { P.vort = []; P.solve(1, on[1]); } flow.wind = V; flow.sync();
    };
    const draw = (dt, real) => {
      wing.position.set(0, S.h, ROOT); wing.rotation.z = -S.angle * D; pin.position.set(0, S.h, ROOT + 0.36); if (carriage) carriage.position.y = S.h; S.spin += S.wind * dt * 2.6; if (fan) fan.rotation.x = S.spin;
      if (dial) dial.position.y = S.h; smoke.on = S.wind > 1.2; air.d.uAlpha.value = 0.62 * clamp((S.wind - 0.3) / 2, 0, 1); L.loop('fan', clamp(S.wind / 12, 0, 1) * 0.4, 0.6 + S.wind * 0.07); L.loop('wind', S.sep * clamp(S.wind / 8, 0, 1) * 0.35, 0.75);
      S.k_ = S.k_ ? S.k_ + (S.ak - S.k_) * Math.min(1, real * 4) : S.ak; up.k = down.k = S.k_; const o = new THREE.Vector3(-0.02, S.h + 0.1, ROOT + 0.12), kgl = S.lift_s / G; up.set(o, 0, S.arrows && S.wind > 0.8 ? kgl : 0); down.set(new THREE.Vector3(0.02, S.h - 0.1, ROOT + 0.12), 0, S.arrows ? -S.kg : 0);
      if (S.arrows && S.wind > 0.8 && kgl > 0.8) L.tag('lift', `Lift <small>${kgl.toFixed(1)} kg</small>`, () => up.tip, { side: !low ? 't' : S.hold ? 'l' : 'r', col: '#9ff0bd' }); else L.untag('lift'); if (S.arrows) L.tag('weight', `Weight <small>${S.kg.toFixed(1)} kg</small>`, () => down.tip, { side: low ? 'l' : 'b', col: '#d3c0ff' }); else L.untag('weight');
      push.set(S.push && S.wind > 2 ? 1 : 0, S.h, ROOT + 0.03, cRef, real, S.sep); if (S.sep > 0.4 && S.wind > 3) L.rig.shake = Math.max(L.rig.shake, 0.25 * S.sep);
      for (const b of bells) { b.userData.swing *= Math.exp(-dt * 1.6); b.rotation.z = Math.sin(L.t * 13 + b.userData.i) * b.userData.swing; } arm.position.set(0, S.h, ROOT + 0.62);
      for (const c of stop) { c.visible = S.top < HIGH; c.position.y = S.top + 0.22; } for (const c of crates) c.move(S, L.t, real);
    };

    // ---------- The race of the two puffs ----------
    let race = null; const o2 = [0, 0];
    const release = (from = -1.35) => {
      const c = cRef; pq.length = 0; P.solve(P.ux, P.uy); let k = 0, best = 9; for (let i = 0; i < P.n; i++) { const p = P.cp(i); if (P.cx[i] < 0 && 1 - p < best) { best = 1 - p; k = i; } }   // where the wind splits: follow it back upwind
      let x = P.cx[k] - P.ty[k] * 0.02, y = P.cy[k] + P.tx[k] * 0.02; for (let i = 0; i < 900 && x > from; i++) { P.vel(x, y, o2); const s = 0.006 / Math.max(0.2, Math.hypot(...o2)); x -= o2[0] * s; y -= o2[1] * s; }
      for (let i = 0; i < 260; i++) { const top = i % 2, a = i * 2.39996, r = Math.sqrt((i + 0.5) / 260) * 0.055; pq.push({ x: x + Math.cos(a) * r, y: y + (top ? 0.075 : -0.075) + Math.sin(a) * r, top, r: Math.sin(i * 12.9) * 0.5 + 0.5 }); } race = { t: 0, on: true, done: null, x0: x };
    };
    const runPuffs = dt => {
      const V = S.wind, c = cRef; if (race?.on) { const n = Math.max(1, Math.ceil(dt * V / c / 0.02)), h = dt * V / c / n; race.t += dt; for (let s = 0; s < n; s++) for (const p of pq) { P.vel(p.x, p.y, o2); P.vel(p.x + o2[0] * h / 2, p.y + o2[1] * h / 2, o2); p.x += o2[0] * h; p.y += o2[1] * h; if (Math.abs(p.y) < 0.4 && p.x > -0.3 && p.x < 0.85) { const e = P.near(p.x, p.y); if (e.d < 0.006) { p.x = e.x + e.nx * 0.006; p.y = e.y + e.ny * 0.006; } } }
        const mean = t => { let s = 0, n = 0; for (const p of pq) if (p.top === t) { s += p.x; n++; } return s / n; }; race.top = mean(1); race.low = mean(0); if (race.top > 0.8 && !race.done) race.done = 'top'; }
      puffs.count = race ? pq.length : 0; pq.forEach((p, i) => { const top = p.top; puffs.set(i, p.x * c, S.h + p.y * c, ROOT + 0.1, 0.036 + 0.02 * p.r, 0, 0, 0, ...(top ? [1, 0.80, 0.16] : [1, 0.33, 0.62]), 1); }); puffs.sync();
    };

    // ---------- One blink of wind, in balls of air ----------
    // Equal balls of air come along one behind the other. In a wind of 6 m/s just one of them gets past the wing in one blink; twice the wind brings two. They ride the real flow, and the green blocks
    // under a ball show how fast it was thrown down: one block is what the wind of 6 m/s does. Balls that are past fly to their places beside the wing, to be counted.
    const X0 = -0.95, X1 = 1.95, balls = [0, 1, 2, 3].map(() => airBall(L.set)); let blink = null; const parked = [];
    const flowAt = (x, y, h) => { P.vel(x, y, o2); P.vel(x + o2[0] * h / 2, y + o2[1] * h / 2, o2); return o2; };
    const lane = () => {   // the way of a ball that just clears the top of the wing: [x, y, time] all along it, and how hard it is thrown down at most (in winds)
      const c = cRef; let y = 0.5; while (y > 0 && P.near(0.05, y).d > 0.11) y -= 0.005; const y0 = y, w = []; let x = 0.05, t = 0; for (let i = 0; i < 1200 && x > -7 / c; i++) { const v = flowAt(x, y, -0.012); x -= v[0] * 0.012; y -= v[1] * 0.012; t -= 0.012; w.push([x, y, t]); } w.reverse(); x = 0.05; y = y0; t = 0; let hard = 0;
      for (let i = 0; i < 400 && x < X1 / c; i++) { w.push([x, y, t]); const v = flowAt(x, y, 0.012); x += v[0] * 0.012; y += v[1] * 0.012; t += 0.012; if (x > 0.3) hard = Math.max(hard, -v[1]); } const start = w.find(q => q[0] * c >= X0); return { w, start, sec: t - start[2], hard };
    };
    const look = (places, free) => new Promise(done => {   // places: where the balls go that got past, free: the balls to use
      const l = lane(), b = free.map((g, j) => { const t = l.start[2] - j * l.sec, q = l.w.find(q => q[2] >= t); return { g, x: q[0], y: q[1], k: 0, u: -1 }; }); blink = { t: 0, sec: l.sec * cRef / 6, one: l.hard * 6, b, places, n: 0, want: Math.round(S.wind / 6), on: true, done }; L.timeScale = 0.12; L.play('puff', 0.4, 0.8);
    });
    const runBlink = (dt, real) => {
      S.pale = (S.pale || 0) + ((blink ? 1 : 0) - (S.pale || 0)) * Math.min(1, real * 5); smoke.d.uAlpha.value = 0.95 - 0.72 * S.pale; const c = cRef, B = blink; if (B) {
        if (B.on) { B.t += dt; const n = Math.max(1, Math.ceil(dt * S.wind / c / 0.02)), h = dt * S.wind / c / n; for (const q of B.b) { if (q.u >= 0) continue; for (let i = 0; i < n; i++) { const v = flowAt(q.x, q.y, h); q.x += v[0] * h; q.y += v[1] * h; } P.vel(q.x, q.y, o2); if (q.x > 0.3) q.k = Math.max(q.k, -o2[1] * S.wind / B.one); if (q.x * c > X1) { q.u = 0; q.from = [q.x * c, S.h + q.y * c]; q.to = B.places[B.n++] || q.from; L.chime(523 * 1.26 ** (B.n - 1), 0.2); } }
          L.hold(B.t / B.sec); if (B.t > B.sec && B.n >= B.want || B.t > B.sec * 1.4) { B.on = false; B.end = 0; L.play('tick', 0.5, 1.4); } }
        else if ((B.end += real) > 1.3) { for (const q of B.b) if (q.u >= 0) parked.push(q); else q.g.show(false); blink = null; L.timeScale = 1; L.hold(-1); B.done(B.n); }
        for (const q of B.b) if (q.u < 0) q.g.set(q.x * c, S.h + q.y * c, clamp((q.x * c + 4.5) * 3, 0, 1) * (B.on ? 1 : Math.max(0, 1 - B.end * 2)), q.k); }
      for (const q of [...B?.b || [], ...parked]) if (q.u >= 0) { q.u = Math.min(1, q.u + real / 0.9); const e = q.u * q.u * (3 - 2 * q.u); q.g.set(q.from[0] + (q.to[0] - q.from[0]) * e, q.from[1] + (q.to[1] - q.from[1]) * e + 0.2 * Math.sin(Math.PI * e), S.clear ? Math.max(0, 1 - (S.clear += real * 3)) : 1, q.k); }
    };

    // ---------- The tune ----------
    let tune = null; const ring = i => { const b = bells[i - 1]; b.userData.swing = 0.6; L.chime(SCALE[i - 1], 0.26); };
    const startTune = () => { tune = { n: 0, t: 0, stalls: S.stalls }; S.stalls = 0; L.regain('clean'); L.regain('ace'); };
    const runTune = (dt, real) => {
      if (!tune || tune.over) return; tune.t += real; const [want, strokes] = TUNE[tune.n]; lit.visible = true; lit.position.set(1.02, BELL(want) + 0.08, ROOT + 0.62); const s = 1 + Math.sin(L.t * 7) * 0.08; lit.scale.set(s, s, 1);
      const wind = (n, v, say) => { if (tune.n === n && tune.wind !== n) { tune.wind = n; S.set = v; L.say(say); L.play('starter', 0.25, v > 6 ? 1.6 : 1.0); } };
      wind(LINE2, 9, 'The fan speeds up! <b>More wind, more lift.</b> You need less tilt now.'); wind(LINE3, 5, 'Now the wind drops. <b>Less wind, less lift:</b> tilt more, but don’t let the air go!'); wind(TOPBELL, 9, 'Full wind! <b>Up to the top bell!</b>');
      if (Math.abs(S.h - BELL(want)) < 0.11) { ring(want); if (strokes > 1) setTimeout(() => !L.dead && ring(want), 210); L.pop('♪', new THREE.Vector3(1.35, BELL(want), ROOT + 0.62)); tune.n++; if (tune.n === TUNE.length) { tune.over = true; lit.visible = false; } }
      L.score(`<span>♪ ${tune.n}<small> of ${TUNE.length}</small></span><em>${tune.t.toFixed(0)} s</em>`);
    };
    const showBells = v => { for (const b of bells) b.visible = v; rail.visible = arm.visible = v; };

    // ---------- One wing-weight more ----------
    const hung = () => crates.filter(c => c.on).length, hang = c => { if (L.stepId !== 'load' || c.on || S.over) return; c.on = true; L.play('click', 0.6, 0.8); c.then = () => { S.kg = KG * (1 + hung()); S.vh -= 0.9; L.play('touchdown', 0.35, 1.7); const n = hung(); S.said = ['', 'Two wing-weights, and it still pulls up. <b>Another one!</b>', 'Three, and it still climbs! <b>One more?</b>', 'Four! Now lift and weight are <b>just as big</b>: it hovers. Can it carry five?', 'Five …'][n]; L.say(S.said); if (n === 4) { S.over = true; } }; };
    for (const c of crates) L.onTap(c.g, () => hang(c));
    const twice = L.button('right', { label: 'Twice the wind!', key: 'Space', kind: 'gold big', onClick: () => { if (S.asked) return; S.asked = true; S.set = 12; L.show(twice, false); L.play('starter', 0.4, 1.7); L.say('Twice as fast! How many wings can it carry <b>now?</b>'); crates.forEach((c, i) => L.wait(0.2 + i * 0.15).then(() => { if (!L.dead) { c.show(tall); L.play('pop', 0.35, 1 + i * 0.12); } })); } }); L.show(twice, false);
    const tall = innerWidth < innerHeight, spots = tall ? [[-1.25, 4.95], [0.95, 4.95], [1.6, 4.95]] : innerHeight < 520 ? [[2.45, 4.05], [4.2, 4.05], [4.8, 4.05]] : [[2.65, 4.05], [3.65, 4.05], [4.25, 4.05]], back = racerWing(S0), endX = -(back.le - back.chord - PIVOT[0]) * SC, scale = { at: tall ? [0.25, 2.05, 5.8] : [0.75, 2.25, 5.8], w: tall ? 4.4 : 7.6, h: tall ? 4.9 : 5.1, az: -3, el: 4, fov: tall ? 42 : 36, whole: true };
    const near = { at: [low ? -0.1 : 0.35, low ? 1.95 : 2.2, 5.7], w: tall ? 4.5 : 6.4, h: low ? 3.6 : 4.2, az: -4, el: 5, fov: 34, whole: true }, close = { at: [0.35, 2.55, ROOT], w: tall ? 3.3 : 4.3, h: 2.5, az: -2, el: 3, fov: 30 }, wide = innerWidth < innerHeight ? { at: [0.6, 2.6, 5.4], w: 4.7, h: 4.1, az: 4, el: 5, fov: 44 } : { at: [-0.95, 2.6, 5.2], w: 9.6, h: 4.3, az: 13, el: 7, fov: 38, whole: true }, race1 = tall ? { ...close, at: [0.12, 2.55, ROOT], w: 3.9 } : { ...close, at: [-0.05, 2.55, ROOT], w: 4.9, h: 3.0 }, barrel = { at: [-2.4, 2.25, 4.9], w: innerWidth < innerHeight ? 7 : 8.6, h: 4.4, az: 20, el: 5, fov: 42 };
    L.script([
      { id: 'hello', view: { at: [-2.1, 2.15, 4.6], w: innerWidth < innerHeight ? 7.6 : 10.4, h: 4.7, az: 25, el: 7, fov: 40 }, say: 'The wing of the old racer, cut open so you can look inside. The same rules as for your paper plane, only much bigger. <b>So what holds it up?</b>', ok: 'Let’s see' },
      { id: 'wind', view: barrel, say: 'First it needs wind. In flight the plane rushes through the air. Here the <b>air rushes past the wing</b>: it comes to the same thing.', enter: () => { L.show(start, true); L.cloth(); }, until: () => S.wind > 5.5 },
      { id: 'tilt', view: near, say: 'The smoke shows where the air goes. Now <b>tilt the wing</b>: pull its nose up a little.', enter: () => { S.free = true; S.arrows = true; tiltable(true); }, update: () => urge(S.h < LOW + 0.15 && 'up'), hint: matchMedia('(pointer: coarse)').matches ? 'Drag the yellow grip on the nose up.' : `Drag the yellow grip on the nose up, or hold <b>${keyName(pull[0])}</b>: like pulling a stick.`, after: 9, until: () => S.h > LOW + 0.5, leave: () => urge() },
      { id: 'flies', say: 'It flies! The wing <b>bends the wind down</b>, and the wind pushes the wing up. The green arrow is the lift. When it beats the weight, up you go.', ok: true },
      { id: 'bet', view: race1, enter: async () => { tiltable(false); S.free = false; S.cmd = 7; S.push = false; const from = S.h; L.tween(1.2, k => { S.h = from + (2.5 - from) * k * k * (3 - 2 * k); }); S.arrows = false; await L.wait(1.3); if (L.dead || L.stepId !== 'bet') return; release(tall ? -0.74 : -0.94); race.on = false; const by = (i, dy) => () => new THREE.Vector3(pq[i].x * cRef, S.h + pq[i].y * cRef + dy, ROOT + 0.1);
          await L.point('Two puffs of air start together. Which one gets to the <b>back of the wing</b> first? Put your flag on it.', [{ id: 'top', label: tall ? 'Top' : 'Over the top', at: by(1, 0.1), side: 't' }, { id: 'low', label: tall ? 'Below' : 'Underneath', at: by(0, -0.1), side: 'b' }, { id: 'same', label: tall ? 'Both' : 'Both together', at: () => new THREE.Vector3(endX * Math.cos(S.angle * D), S.h - endX * Math.sin(S.angle * D), ROOT + 0.1), side: 't' }]);
          if (L.dead) return; L.say(''); await L.wait(0.5); L.timeScale = 0.32; race.on = true; L.play('puff', 0.5); while (!race.done && !L.dead) await L.wait(0.05); if (L.dead) return; L.timeScale = 0.02; L.shout('The top one!', L.judge('top') ? 'good' : 'small'); await L.wait(2.2); S.raced = true; }, until: () => S.raced },
      { id: 'why', say: 'The top one wins, and they never meet again. Air that <b>hurries</b> presses <i>less (blue)</i>, slow air underneath presses <u>more (red)</u>: so up it goes.', enter: () => { S.push = true; L.timeScale = 0.1; }, ok: true, leave: () => { L.timeScale = 1; race = null; } },
      { id: 'edge', view: near, say: 'More tilt, more lift? Try it. Pull the nose up <b>slowly, further and further</b>, and watch the green arrow.', enter: () => { S.free = true; S.arrows = true; tilt.range(-6, 24); tiltable(true); S.kg = 11; }, update: () => urge(tilt.value < 12 && 'up'), until: () => S.sep > 0.6, hint: 'Keep going: past 15 degrees.', after: 14, leave: () => urge() },
      { id: 'stall', say: 'The air has <b>let go</b> of the top! It can’t follow such a steep wing, it tumbles, and the lift breaks down: a <b>stall</b>.', enter: () => { L.shout('Stall!', 'bad'); L.play('miss', 0.6); L.G.sound.play('crash', 0.12, 1.6); }, ok: 'How do I stop it?' },
      { id: 'save', say: 'Don’t pull harder. <b>Push the nose down</b>, and the air takes hold again.', update: () => urge(tilt.value > 11 && 'down'), until: () => S.sep < 0.05 && S.aeff < 11 && L.st > 0.6, hint: 'Nose down: below 12 degrees.', after: 8, leave: () => { urge(); L.shout('Saved!', 'good'); L.play('checkpoint', 0.6); } },
      { id: 'double', view: scale, enter: async () => { tiltable(false); S.free = true; S.push = false; S.kg = KG; S.cmd = one; S.hold = 2.35; S.ak = 0.045; S.low = 1.62; S.top = 2.95; await L.wait(2.4); if (L.dead) return; await look([spots[0]], balls.slice(0, 3)); if (L.dead) return;
          L.tag('t1', 'Slow wind <small>1 × 1 = 1</small>', () => V3(spots[0][0], spots[0][1] - 0.45), { side: 'b', col: '#9ff0bd' }); L.say('In one blink <b>one ball</b> of air came by, and the wing threw it down: one green block. Now make the wind <b>twice as fast!</b>'); L.show(twice, true); }, say: 'This wind can just carry <b>one</b> wing. Watch one blink of it, very slowly.', hint: () => S.asked || twice.el.classList.contains('gone') ? '' : 'Press <b>Twice the wind!</b>', after: 16, until: () => S.asked && S.wind > 11.4 },
      { id: 'load', say: 'Each crate weighs as much as the wing. <b>Tap a crate</b> to hang it on.', enter: () => { S.over = false; L.tag('crate', 'As heavy as the wing', () => crates[0].top, { side: tall ? 't' : 'l' }); }, update: () => { if (hung()) L.untag('crate'); }, hint: () => S.said || 'Tap the crates on the floor, one after the other.', after: 9, until: () => S.over && S.h < S.low + 0.004 },
      { id: 'four', enter: async () => { L.shout('Too much!', 'bad', 1.2); L.play('touchdown', 0.5, 1.3); L.rig.shake = 0.5; await L.wait(1.3); if (L.dead || L.stepId !== 'four') return; crates[3].on = false; S.kg = KG * 4; L.play('click', 0.5, 1.2); L.shout('Four!', 'good'); L.play('checkpoint', 0.6); await L.wait(2.6); if (L.dead) return; await look(spots.slice(1), balls.slice(1)); if (L.dead) return; L.tag('t2', 'Fast wind <small>2 × 2 = 4</small>', () => V3((spots[1][0] + spots[2][0]) / 2, spots[1][1] - 0.72), { side: 'b', col: '#9ff0bd' }); S.counted = true; }, say: 'Twice the wind, and it carries <b>four</b>, not two! Watch the same blink again.', until: () => S.counted },
      { id: 'twice', say: 'Twice as many balls, each thrown down <b>twice as hard</b>: two times two is four. That is why a plane must run before it can fly.', ok: true, leave: () => { L.untag('t1', 't2'); S.clear = 0.01; for (const c of crates) { c.on = false; c.gone = true; } S.hold = 0; S.low = LOW; S.top = HIGH; S.ak = 0.055; S.kg = KG; S.set = 7; S.cmd = 0; } },
      { id: 'bells', view: wide, sec: 2.2, enter: () => { S.arrows = false; showBells(true); for (let i = 1; i <= 8; i++) setTimeout(() => !L.dead && ring(i), 500 + i * 130); }, say: 'Now play. The bells hang on the rail, and the wing’s arm rings them. <b>Fly the wing to the bell that glows.</b> Tilt to climb, nose down to sink. And don’t stall!', ok: 'Play!' },
      { id: 'tune', enter: () => { S.arrows = false; S.free = true; tiltable(true); startTune(); S.onStall = () => { L.lose('clean'); L.oops('Stall!', 'Too steep: the air let go. <b>Nose down</b>, then try again.'); }; }, say: 'Fly to the glowing bell. <b>Do you know the song?</b>', update: () => urge(S.stalled ? 'down' : tune && tune.n < 2 && BELL(TUNE[tune.n][0]) - S.h > 0.3 ? 'up' : ''), until: () => tune?.over, leave: () => { S.onStall = null; tiltable(false); S.cmd = 2; } },
      { id: 'end', enter: async () => { S.tuneTime = tune.t; let beat = 0; for (const [b, n] of TUNE.slice(0, LINE2)) for (let i = 0; i < n; i++) { setTimeout(() => !L.dead && ring(b), 500 + beat * 215); beat += n === 1 ? 2 : 1; } await L.wait(4.1); if (L.dead) return; L.goal('done'); if (S.stalls === 0) { await L.wait(1.3); L.goal('clean'); } else L.lose('clean'); if (tune.t < 30) { await L.wait(1.3); L.goal('ace'); } else L.lose('ace'); await L.wait(1.6); if (!L.dead) L.finish(); }, say: 'That was you, playing <b>Twinkle, Twinkle, Little Star</b> with nothing but a wing and the wind.' },
    ]);
    L.result = () => S.tuneTime ? `The whole song in ${S.tuneTime.toFixed(0)} seconds${S.stalls ? '' : ', without a stall'}.` : '';
    step(0.001);
    return { S, P, flow, smoke, air, tilt, hang: () => { const c = crates.find(c => !c.on); if (c) hang(c); }, crates, get tune() { return tune; }, get race() { return race; }, bells, BELL, TUNE,
      update(dt, t, real) { const n = Math.max(1, Math.ceil(dt / 0.017)); for (let i = 0; i < n; i++) step(dt / n); runPuffs(dt); runBlink(dt, real); draw(dt, real); runTune(dt, real); },
      dispose() { flow.dispose(); if (T) T.root.removeFromParent(); } };
  },
};

// Arrows all round the skin: into the wing where the air presses harder than calm air, away from it where it presses less.
class Push {
  constructor(parent, P) {
    this.P = P; const ids = this.ids = []; for (let k = 2; k < P.n - 1; k += 2) ids.push(k); const shaft = new THREE.CylinderGeometry(0.016, 0.016, 1, 8).translate(0, 0.5, 0), head = new THREE.ConeGeometry(0.05, 0.1, 10); this.a = new THREE.InstancedMesh(shaft, matte('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.12 }), ids.length); this.b = new THREE.InstancedMesh(head, this.a.material, ids.length);
    this.g = new THREE.Group(); this.g.add(this.a, this.b); parent.add(this.g); this.v = new Float32Array(ids.length); this.k = 0; this.o = new THREE.Object3D(); this.col = new THREE.Color(); this.a.frustumCulled = this.b.frustumCulled = false; for (let i = 0; i < ids.length; i++) { this.a.setColorAt(i, this.col); this.b.setColorAt(i, this.col); }
  }
  set(on, h, z, c, dt, sep = 0) {   // sep: how far the air has let go; there the skin feels next to nothing
    this.k += (on - this.k) * Math.min(1, dt * 5); this.g.visible = this.k > 0.02; if (!this.g.visible) return; const P = this.P, o = this.o;
    this.ids.forEach((i, j) => { this.v[j] += (clamp(P.cp(i), -3, 1) - this.v[j]) * Math.min(1, dt * 7); const cp = this.v[j] * (1 - 0.45 * sep) * (1 - sep * clamp((P.cx[i] - 0.02) / 0.25, 0, 1)), len = Math.min(0.75, Math.abs(cp) * 0.3) * this.k * (Math.abs(cp) > 0.07 ? 1 : 0) + 1e-4, nx = -P.ty[i], ny = P.tx[i], x = P.cx[i] * c + nx * 0.04, y = P.cy[i] * c + ny * 0.04 + h, s = cp > 0 ? -1 : 1; o.rotation.set(0, 0, Math.atan2(ny, nx) - Math.PI / 2); o.position.set(x, y, z); o.scale.set(len > 0.01 ? 1 : 0, len, len > 0.01 ? 1 : 0); o.updateMatrix(); this.a.setMatrixAt(j, o.matrix);
      const hx = x + nx * (cp > 0 ? 0.05 : len), hy = y + ny * (cp > 0 ? 0.05 : len); o.position.set(hx, hy, z); if (s < 0) o.rotation.z += Math.PI; o.scale.setScalar(clamp(len * 9, 0, 1)); o.updateMatrix(); this.b.setMatrixAt(j, o.matrix); this.col.set(cp > 0.02 ? '#ff6a45' : '#2f8fff').lerp(new THREE.Color('#ffffff'), 0.5 * (1 - clamp(Math.abs(cp) * 2, 0, 1))); this.a.setColorAt(j, this.col); this.b.setColorAt(j, this.col); });
    this.a.instanceMatrix.needsUpdate = this.b.instanceMatrix.needsUpdate = this.a.instanceColor.needsUpdate = this.b.instanceColor.needsUpdate = true;
  }
}
// A ball of air with green blocks under it, as many as it was thrown down hard. set(x, y, size, blocks)
function airBall(parent) {
  const g = new THREE.Group(), H = 0.2, green = matte('#35b26b', { emissive: '#35b26b', emissiveIntensity: 0.3 }); parent.add(g); g.visible = false; mesh(new THREE.SphereGeometry(0.15, 24, 16), matte('#a9dcff', { emissive: '#6fc0ff', emissiveIntensity: 0.4 }), g, false);
  const box = [0, 1, 2].map(() => mesh(new THREE.BoxGeometry(0.17, H - 0.035, 0.17).translate(0, -(H - 0.035) / 2, 0), green, g, false)), tip = mesh(new THREE.ConeGeometry(0.17, 0.16, 20).rotateX(Math.PI).translate(0, -0.08, 0), green, g, false);
  return { g, show(v) { g.visible = v; }, set(x, y, size, k) { g.visible = size > 0.02; g.position.set(x, y, ROOT + 0.16); g.scale.setScalar(Math.max(size, 0.02)); k = clamp(k, 0, 3); box.forEach((b, i) => { const f = clamp(k - i, 0, 1); b.visible = f > 0.12; b.scale.y = Math.max(f, 0.01); b.position.y = -0.17 - i * H; }); tip.visible = k > 0.12; tip.position.y = -0.17 - k * H; } };
}
// A crate that weighs as much as the wing: it stands on the floor until it is hung on a rope below the wing.
function crate(parent, i) {
  const g = new THREE.Group(), wood = matte('#cf9a5b'), edge = matte('#8f6238'), rope = matte('#e6d6ae'), s = 0.42; parent.add(g); g.visible = false; mesh(new THREE.BoxGeometry(s, s, s), wood, g).position.y = s / 2; for (const y of [0.035, s - 0.035]) mesh(new THREE.BoxGeometry(s + 0.045, 0.07, s + 0.045), edge, g).position.y = y; for (const x of [-1, 1]) mesh(new THREE.BoxGeometry(0.06, s, s + 0.045), edge, g).position.set(x * (s / 2 - 0.01), s / 2, 0); mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), rope, g).position.y = s + 0.045;
  const line = mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8).translate(0, 0.5, 0), rope, parent); line.visible = false; const home = new THREE.Vector3(), to = new THREE.Vector3(), hook = [[-0.52, 0.5], [0.5, 0.5], [1.02, 0.5], [0.5, 1.04]][i];
  const c = { g, on: false, k: 0, pop: 0, gone: false, top: new THREE.Vector3(), show(tall) { home.set(tall ? -1.05 + i * 0.7 : 2.3 + i * 0.62, 0, tall ? 7.1 : 6.2); c.gone = false; g.visible = true; },
    move(S, t, dt) {
      if (!g.visible) return; c.pop += ((c.gone ? 0 : 1) - c.pop) * Math.min(1, dt * 7); if (c.gone && c.pop < 0.03) { g.visible = line.visible = false; c.k = 0; return; } const was = c.k; c.k = c.on ? Math.min(1, c.k + dt / 0.75) : Math.max(0, c.k - dt / 0.6); if (was < 1 && c.k === 1) { c.then?.(); c.then = null; }
      const e = c.k * c.k * (3 - 2 * c.k), sway = 0.05 * Math.sin(t * 2.1 + i * 1.7) + 0.006 * S.wind; to.set(hook[0] + sway * hook[1], S.h - hook[1] - s - 0.05, ROOT - 0.36); g.position.lerpVectors(home, to, e); g.position.y += Math.sin(e * Math.PI) * 0.7; g.rotation.set(0, (1 - e) * (0.35 - i * 0.22), e * sway); g.scale.setScalar(c.pop); c.top.copy(g.position); c.top.y += s + 0.12;
      line.visible = c.k > 0.96; if (line.visible) { line.position.set(g.position.x, g.position.y + s + 0.05, g.position.z); line.scale.y = hook[1] - (i === 3 ? 0.55 : 0.02); }
    } }; return c;
}
