// Steering: the plane rolls out of the garage into a wind that blows as fast as it can fly, so it floats on the spot, held by its own wings and propeller. There you can
// look at everything: the elevator and the rudder move the tail, the ailerons tip the wings, and tipped wings pull you round the curve. Then gates in the plane's
// own shape come down the wind, hung on balloons: tip like them, rise or sink, and slip through.
// The air round tail and fin is worked out from their real sections with the flap at its real angle (sim/panels.js, garage/wingflow.js). Whether the plane fits is
// tested with the plane's outline against the gate you see, not with hidden numbers.
import * as THREE from 'three';
import { PanelWing, section } from '../../sim/panels.js';
import { Flecks, Smoke } from '../air.js';
import { WingFlow } from '../wingflow.js';
import { racerTail, racerFin, Arrow, bell, mesh, paint, matte } from '../things.js';
import { balloon, Confetti } from '../fair.js';
import { Stick } from '../stick.js';
import { groundAt } from '../place.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const PX = 0.6, Z1 = 17, Y1 = 3, Z2 = 30, Y2 = 7;   // where it floats: first in front of the door, then out over the strip
const ELEV = 24 * D, NOSE = 11 * D, SIDE = 7.5, LIFT = 2.4, TIGHT = 0.12;   // elevator's way, how far the nose follows it, how far sideways a full tip carries, how far up a full pull
const NOTES = [523.25, 587.33, 659.26, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.5, 1396.9, 1568];

// ---------- The gates: tipped to the left (degrees), how high (metres from the middle), seconds after the one before ----------
const GATES = [[0, 0, 3.6], [32, 0, 3.6], [-32, 0, 3.5], [0, 2.0, 3.2], [0, -2.0, 3.0], [48, 0, 3.0], [-48, 1, 3.1], [0, 1.8, 2.8], [62, -0.6, 2.8], [-62, 0.8, 3.0], [90, 0, 3.3], [180, 0, 4.0]];
const NEED = 7, WELL = 10;
// The gate's outline and the plane's own points, seen from the front: [to the side, up], in the plane's frame.
const HALF = [[0.0, 2.45], [0.55, 2.28], [0.85, 1.62], [1.45, 1.12], [2.4, 0.92], [4.0, 1.12], [5.2, 1.22], [5.95, 0.72], [6.05, -0.1], [5.75, -0.95], [4.9, -1.25], [3.6, -1.25], [2.2, -1.38], [1.2, -1.66], [0, -1.78]];
const OUTLINE = [...HALF, ...HALF.slice(1, -1).reverse().map(p => [-p[0], p[1]])];
const PLANE = [[4.6, -0.02, 'wing'], [-4.6, -0.02, 'wing'], [4.0, 0.1, 'wing'], [-4.0, 0.1, 'wing'], [4.0, -0.2, 'wing'], [-4.0, -0.2, 'wing'], [2.3, -0.3, 'wing'], [-2.3, -0.3, 'wing'], [0, 1.6, 'fin'], [0, 1.0, 'body'], [0.6, 0.3, 'body'], [-0.6, 0.3, 'body'], [0, -0.72, 'body'], [1.7, 0.27, 'tail'], [-1.7, 0.27, 'tail']];
const inside = (x, y) => { let on = false; for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) { const a = OUTLINE[i], b = OUTLINE[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) on = !on; } return on; };

// The gate itself: a fat tube full of air with red and white stripes, as in a real air race, so you can read it from far away. Touch it, and the air goes out.
let tube = null;
const tubeGeo = () => {
  if (tube) return tube; const path = new THREE.CatmullRomCurve3(OUTLINE.map(p => V3(0, p[1], p[0])), true, 'centripetal'), g = tube = new THREE.TubeGeometry(path, 224, 0.17, 10, true), a = g.attributes.uv, c = new Float32Array(a.count * 3), n = 2 * Math.round(path.getLength() / 2.1), red = new THREE.Color('#ee4b3b'), white = new THREE.Color('#fff6e4');
  for (let i = 0; i < a.count; i++) (Math.floor(a.getX(i) * n + 0.001) % 2 ? red : white).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
};
class Gate {
  constructor(parent) {
    this.g = new THREE.Group(); this.f = new THREE.Group(); this.g.add(this.f); parent.add(this.g); this.mat = matte('#ffffff', { vertexColors: true, emissive: '#000000' }); this.tube = mesh(tubeGeo(), this.mat, this.f); this.g.visible = false; this.live = false;
    this.balls = ['#e8483a', '#f3c13a', '#3f8fd6', '#6fbf52', '#f08a3c'].map((c, i) => { const b = balloon(c, { r: 0.52, up: 1.5 + (i % 2) * 0.55 }); this.g.add(b); return b; }); this.p = V3(0, 0, 0); this.t = 0;
  }
  start(n, spec, x) { this.n = n; [this.tip, this.dy] = spec; this.live = true; this.done = null; this.x = x; this.roll = -this.tip * D; { const c = Math.cos(this.tip * D); this.dz = SIDE * Math.sin(this.tip * D) * (1 + TIGHT * (Math.abs(c) > 0.1 ? this.dy / (LIFT * c) : 0)); } this.f.rotation.set(this.roll, Math.PI, 0, 'YZX'); this.state(null); this.g.visible = true; this.fall = 0; this.t = n * 1.7;
    const c = Math.cos(this.roll), s = Math.sin(this.roll); this.balls.forEach((b, i) => { const z = [-5.2, -2.6, 0, 2.6, 5.2][i], near = OUTLINE.filter(p => Math.abs(p[0] - z) < 0.7), P = near.map(p => [p[1] * c - p[0] * s, -(p[1] * s + p[0] * c)]).sort((a, b2) => b2[0] - a[0])[0] || [0, 0]; b.position.set(0, P[0], P[1]); b.visible = true; b.scale.setScalar(1); });
    if (Math.abs(Math.sin(this.roll)) > 0.9) { const top = OUTLINE.map(p => [p[1] * c - p[0] * s, -(p[1] * s + p[0] * c)]).sort((a, b2) => b2[0] - a[0]); this.balls.forEach((b, i) => { const P = top[Math.min(top.length - 1, i * 2)]; b.position.set(0, P[0], P[1]); }); } }
  state(s) { this.mat.color.set(s === 'hit' ? '#8ff0a0' : '#ffffff'); this.mat.emissive.set(s === 'hit' ? '#1d9a3c' : '#000000'); this.f.scale.set(1, 1, 1); }
  // Where the plane's outline touches it: null, or the worst point.
  test(P, roll) { const c = Math.cos(roll), s = Math.sin(roll), gc = Math.cos(this.roll), gs = Math.sin(this.roll); let hit = null, far = 0; for (const [z, y, name] of PLANE) { const wy = P.y + (y * c - z * s) * 0.96, wz = P.z - (y * s + z * c) * 0.96, dy = wy - this.p.y, dz = -(wz - this.p.z), ly = dy * gc + dz * gs, lz = -dy * gs + dz * gc; if (!inside(lz, ly)) { const q = Math.abs(lz) + Math.abs(ly); if (q > far) { far = q; hit = { name, at: V3(this.p.x, wy, wz), ly, lz }; } } } return hit; }
  // `pal`: the plane. When it is tipped as the gate wants, the gate drifts the last bit toward it: how you tip is the game, not the last half metre.
  update(dt, wind, home, t, pal, roll) {
    const near = (PX - this.x) / wind; if (this.live && !this.done && near > 0 && near < 1.5) { const a = Math.abs(Math.atan2(Math.sin(roll - this.roll), Math.cos(roll - this.roll))) / D, k = 2.6 * soft(26, 12, a) * dt, z = pal.z - home.z - this.dz, y = pal.y - home.y - this.dy; this.dz += clamp(z, -k, k); this.dy += clamp(y, -k * 0.35, k * 0.35); }
    if (!this.live) return; this.t += dt; this.x += wind * dt; if (this.done === 'bad') { this.fall += dt; const k = Math.exp(-this.fall * 1.6), w = Math.sin(this.fall * 21) * 0.07 * k; this.f.scale.set(1, 0.35 + 0.65 * k + w, 1 - 0.12 * (1 - k) - w); } const sway = Math.sin(this.t * 1.1) * 0.08; this.p.set(this.x, home.y + this.dy + sway + (this.done === 'hit' ? soft(0, 1, (this.x - PX) / 14) * 5 : -this.fall * this.fall * 1.5), home.z + this.dz); this.g.position.copy(this.p);
    this.balls.forEach((b, i) => { b.rotation.z = -0.16 + Math.sin(t * 1.3 + i * 1.9) * 0.10; b.rotation.x = Math.cos(t * 1.1 + i) * 0.09; }); if (this.x > 26) { this.live = false; this.g.visible = false; }
  }
}
// A bunch of balloons on strings, to be popped by a wing.
class Bunch {
  constructor(parent, colors, z) { this.balls = Array.from({ length: 7 }, (_, i) => { const b = balloon(colors[i % colors.length], { r: 0.55, up: 1.1 }); b.position.set(PX - 0.2 + ((i * 7) % 3 - 1) * 0.25, 4.1 + i * 0.74, z + ((i * 5) % 4 - 1.5) * 0.36); b.userData.home = b.position.clone(); b.visible = false; parent.add(b); return b; }); this.left = 7; }
  show(v = true) { for (const b of this.balls) b.visible = v && !b.userData.gone; }
  update(dt, t, points, pop) { this.balls.forEach((b, i) => { if (!b.visible) return; const h = b.userData.home; b.position.set(h.x, h.y - 1.1 + Math.sin(t * 1.2 + i) * 0.08, h.z); b.rotation.z = -0.2 + Math.sin(t * 1.7 + i * 2) * 0.08; for (const p of points) if (Math.hypot(p.y - h.y, p.z - h.z) < 0.72) { b.visible = false; b.userData.gone = true; this.left--; pop(h, i); return; } }); }
}

export default {
  title: 'Steering', view: { at: [0.8, 2.6, Z1], w: 12.4, h: 5.2, az: -10, el: 6, fov: 36 },
  build(L) {
    const G = L.G, R = G.racer, again = L.opts.again || !L.opts.sec, y0 = groundAt(PX, Z1), K = new Stick(L), F = { p: V3(0, 0, 0), q: new THREE.Quaternion(), hinge: {}, off: {}, open: false }, eul = new THREE.Euler(), feel = [V3(0, 0, 0), V3(0, 0, 0)], tp = V3(0, 0, 0), tp2 = V3(0, 0, 0), tp3 = V3(0, 0, 0), tpP = V3(0, 0, 0);
    const S = { th: 0, vth: 0, ps: 0, vps: 0, ph: 0, vph: 0, p: V3(PX, 0, Z1), v: V3(0, 0, 0), home: V3(PX, Y1, Z1), wind: 0, set: 0, mode: 'in', gear: 1, spin: 0, turned: 0, level: true, kick: 0, tail: false, fin: false, wings: false, arrow: 0, skin: 0, skinTo: 0, elev: 0, rud: 0, ail: 0, show: false };

    const run = { on: false };

    // ---------- The air ----------
    const tailShape = a => section({ t: 0.10, k: 0, belly: 1, flap: [0.62, a] }, 18), finShape = a => section({ t: 0.09, k: 0, belly: 1, flap: [0.60, a] }, 18), P1 = new PanelWing(tailShape(0)), P2 = new PanelWing(finShape(0)), bent = [0, 0];
    const flow = new WingFlow([{ panels: P1, plan: racerTail, s0: 0.18, s1: 1.72, pivot: [-3.4, 0.27], frame: new THREE.Matrix4(), mirror: true }, { panels: P2, plan: racerFin, s0: 0.05, s1: 1.4, pivot: [-3.4, 0], frame: new THREE.Matrix4(), mirror: true }], 14), lo = { value: V3(-9, 0, Z1 - 4) }, hi = { value: V3(10, 7, Z1 + 4) };
    const phone = Math.min(innerWidth, innerHeight) < 520, glsl = `${flow.glsl}\nuniform vec3 uLo, uHi;`, uni = { ...flow.u, uLo: lo, uHi: hi };
    const air = L.fx.add(new Flecks(L.fx, { glsl, uniforms: uni, keep: true, size: phone ? [20, 24] : [28, 32], life: 6, len: 0.02, width: 0.012, alpha: 0.5, tint: '#ffffff', born: 'vec3 q = mix(uLo, uHi, r); if (!first) q.x = uLo.x + r.x * 0.6; return q;', gone: 'p.x > uHi.x || p.z < uLo.z - 1.0 || p.z > uHi.z + 1.0' }));
    const N = 13, from = Array.from({ length: N }, () => V3(0, -5, 0)), smoke = L.fx.add(new Smoke(L.fx, { glsl, uniforms: uni, keep: true, from, points: 200, every: 1 / 90, width: 0.016, grow: 0.022, alpha: 0.95 })); smoke.on = false;
    const trails = ['#ff5a45', '#4fd07a'].map((tint, i) => { const s = L.fx.add(new Smoke(L.fx, { glsl, uniforms: uni, from: [feel[i]], points: 240, every: 1 / 60, width: 0.05, grow: 0.07, alpha: 0.9, tint, colour: 0 })); s.on = false; return s; });
    const party = new Confetti(L.fx, 420);

    // ---------- What stands there ----------
    const brass = paint('#d9a441', { metalness: 0.7, roughness: 0.3 }), wood = matte('#b98552'), rake = new THREE.Group(), goal = new THREE.Group(); L.add(rake, goal); rake.position.y = goal.position.y = -6; rake.visible = goal.visible = false; const rise = (g, sec = 0.9) => { g.visible = true; L.play('servo', 0.3, 1.1); L.tween(sec, k => { const u = k - 1; g.position.y = -6 * (1 - (1 + 2.0 * u * u * u + 1.0 * u * u)); }); };
    mesh(new THREE.CylinderGeometry(0.028, 0.028, 4.45, 10).translate(0, 2.2, 0), brass, rake).position.set(PX + 1.95, y0, Z1 + 0.95); { const b = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.95, 10).rotateX(Math.PI / 2), brass, rake); b.position.set(PX + 1.95, Y1 + 0.95, Z1); }
    for (let i = 0; i < N; i++) { mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.09, 8).rotateZ(-Math.PI / 2), brass, rake).position.set(PX + 2.0, Y1 - 0.62 + i * 0.15, Z1 + 0.95); mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.09, 8).rotateZ(-Math.PI / 2), brass, rake).position.set(PX + 2.0, Y1 + 0.95, Z1 - 0.9 + i * 0.15); }
    const bells = [[PX + 3.9, Y1 + 0.27 + 0.62, Z1 + 0.95, 880], [PX + 3.9, Y1 + 0.27 - 0.76, Z1 + 0.95, 587.33], [PX + 4.06, Y1 + 0.86, Z1 + 0.66, 698.46], [PX + 4.06, Y1 + 0.86, Z1 - 0.66, 1046.5]].map(([x, y, z, f], i) => { const b = bell(0.13); b.position.set(x, y, z); b.userData = { swing: 0, f, i, rung: 0 }; goal.add(b); return b; });
    for (const s of [1, -1]) { mesh(new THREE.CylinderGeometry(0.035, 0.05, 4.7, 10).translate(0, 2.35, 0), wood, goal).position.set(PX + 4.42, y0, Z1 + s * 0.98); mesh(new THREE.SphereGeometry(0.07, 12, 8), paint('#e8483a'), goal).position.set(PX + 4.42, y0 + 4.72, Z1 + s * 0.98); }
    const arm = (x0, x1, y, z0, z1 = z0) => { const l = Math.hypot(x1 - x0, z1 - z0), b = mesh(new THREE.BoxGeometry(l, 0.035, 0.035), wood, goal); b.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); b.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); }; for (const b of bells) { const { x, y, z } = b.position, up = b.userData.i === 1 ? -0.02 : 0.18; arm(PX + 4.42, x - 0.02, y + up, Z1 + Math.sign(z - Z1) * 0.98, z); }
    const lit = [0, 1].map(() => { const m = mesh(new THREE.TorusGeometry(0.23, 0.026, 10, 36), matte('#ffd35c', { emissive: '#ffb81f', emissiveIntensity: 1 }), L.set, false); m.visible = false; return m; });
    const push = new Arrow(L.set, '#7a4fd0', { r: 0.055 }), lift = new Arrow(L.set, '#35b26b', { r: 0.10 }), over = new Arrow(L.set, '#ffb31a', { r: 0.10 }), four = ['#35b26b', '#7a4fd0', '#ffb31a', '#4fb4f0'].map(c => new Arrow(L.set, c, { r: 0.07 })), red = new Bunch(L.set, ['#e8483a', '#ff7a5c'], Z2 + 7.9), blue = new Bunch(L.set, ['#3f8fd6', '#6db7f2'], Z2 - 7.9);
    const gates = Array.from({ length: 5 }, () => new Gate(L.set)), disc = new THREE.Mesh(new THREE.CircleGeometry(1.42, 40).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2e6c8', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); R?.nodes.prop.add(disc);

    // ---------- How the plane moves ----------
    const spring = (x, v, to, w, z, dt) => { v += ((to - x) * w * w - 2 * z * w * v) * dt; return [x + v * dt, v]; };
    const ground = () => R.standAt(S.th) + y0 + 0.02;
    const step = dt => {
      S.wind += clamp(S.set - S.wind, -6 * dt, 5 * dt); S.elev += (K.nose - S.elev) * Math.min(1, dt * 16); S.rud += (K.pedal - S.rud) * Math.min(1, dt * 16); S.ail += (K.roll - S.ail) * Math.min(1, dt * 16);
      if (S.mode === 'in' || S.mode === 'roll') return;
      const live = S.mode === 'free', w = clamp(S.wind / 10, 0, 1);
      if (S.mode === 'stand') { const up = w * clamp(-S.elev * 1.5, 0, 1); [S.th, S.vth] = spring(S.th, S.vth, mix(R.pitch, -0.5 * D, up), 2.6, 0.75, dt); if (S.th > R.pitch) { S.th = R.pitch; S.vth = 0; } S.p.y = ground(); S.p.x = PX; S.p.z = Z1; S.up = S.th < 2.5 * D ? (S.up || 0) + dt : 0; return; }
      [S.th, S.vth] = spring(S.th, S.vth, live ? (2 + 9 * S.elev) * D : NOSE * S.elev, live ? 5 : 3.6, 0.62, dt); [S.ps, S.vps] = spring(S.ps, S.vps, -NOSE * 1.05 * S.rud + (live ? 0 : 0), 3.4, 0.6, dt);
      if (live) {   // rolls as in flight: the stick sets how fast; hands off, a helper levels the wings after a moment
        const level = !S.level ? 0 : run.on ? 0.7 * soft(0.45, 1.5, K.idle) : soft(0.12, 0.75, K.idle), a = Math.atan2(Math.sin(S.ph), Math.cos(S.ph)), rate = S.ail * 155 * D - level * clamp(a * 2.4, -2, 2) + S.kick; S.kick *= Math.exp(-dt * 6); S.vph += (rate - S.vph) * Math.min(1, dt / 0.1); S.ph += S.vph * dt; S.turned += S.vph * dt; if (Math.abs(S.ph) > Math.PI) S.ph -= Math.sign(S.ph) * 2 * Math.PI;
      } else { S.vph += (-S.ph * 6 - S.vph * 4) * dt; S.ph += S.vph * dt; }
      const c = Math.cos(S.ph), s = -Math.sin(S.ph), pull = live ? S.elev : 0, tz = S.home.z + (live ? SIDE * s * (1 + TIGHT * pull) - 0.6 * S.rud : 0), ty = S.home.y + (live ? LIFT * pull * c : 0) + Math.sin(L.t * 0.9) * 0.05, wy = live ? 3.1 : 1.7, wz = live ? 2.2 : 1.5;
      [S.p.y, S.v.y] = spring(S.p.y, S.v.y, ty, wy, 0.85, dt); [S.p.z, S.v.z] = spring(S.p.z, S.v.z, tz, wz, 0.95, dt); S.p.y = Math.max(S.p.y, ground());
    };
    const at = (x, y, z, out = V3(0, 0, 0)) => out.set(x, y, z).applyQuaternion(F.q).add(F.p);   // a point of the plane in the garage's frame
    const pose = dt => {
      if (!R || S.mode === 'in') return; const yaw = S.ps + (S.mode === 'free' ? Math.atan2(S.v.z, 24) * 0.8 : 0); F.q.setFromEuler(eul.set(S.ph, Math.PI + yaw, S.th, 'YZX')); F.p.copy(S.p); const h = F.hinge; h.elev = -S.elev * ELEV; h.rudder = S.rud * 22 * D; h.ail_R = -S.ail * 22 * D; h.ail_L = S.ail * 22 * D; const g = 1 - S.gear, e = g * g * (3 - 2 * g); h.gear_L = -Math.PI / 2 * e; h.gear_R = Math.PI / 2 * e;
      S.skin += clamp(S.skinTo - S.skin, -dt * 1.2, dt * 0.9); const k = S.skin * S.skin * (3 - 2 * S.skin); F.open = S.skin > 0.01; F.off.skin_L = (F.off.skin_L || V3(0, 0, 0)).set(0.1 * k, -2.0 * k, -0.35 * Math.sin(k * Math.PI)); F.off.skin_tail_L = (F.off.skin_tail_L || V3(0, 0, 0)).set(-0.1 * k, -1.75 * k, -0.35 * Math.sin(k * Math.PI)); F.off.rods = (F.off.rods || V3(0, 0, 0)).set(S.elev * 0.05, 0, 0);
      h.stick = 0; const st = R.nodes.stick; if (st) { F.lean = -S.elev * 0.32; } R.spin = 34 * S.spin; disc.material.opacity = 0.16 * S.spin; R.pose(0);
    };
    const flap = (P, i, a, make) => { if (Math.abs(a - bent[i]) > 0.004) { bent[i] = a; P.shape(make(a)); } };
    const breathe = () => {   // the air round the tail
      flow.wind = Math.max(0.01, S.wind); const on = S.tail || S.fin; if (on) { flap(P1, 0, -S.elev * ELEV, tailShape); flap(P2, 1, -S.rud * 22 * D, finShape); P1.place(S.th); P1.solve(1, 0); P2.place(-S.ps); P2.solve(1, 0); }
      const a = at(-3.4, 0.27, 0), b = at(-3.4, 0.23, 0); flow.wings[0].frame.makeTranslation(a.x, a.y, a.z); flow.wings[1].frame.makeBasis(V3(1, 0, 0), V3(0, 0, -1), V3(0, 1, 0)).setPosition(b); flow.sync();
      const f = S.fin ? (i => [PX + 2.06, Y1 + 0.95, Z1 - 0.9 + i * 0.15]) : (i => [PX + 2.06, Y1 - 0.62 + i * 0.15, Z1 + 0.95]); if (S.rakeFin !== S.fin) { S.rakeFin = S.fin; smoke.reset(); from.forEach((v, i) => v.set(...f(i))); } smoke.on = on && S.wind > 6; feel[0].copy(at(-0.1, -0.02, -4.55)); feel[1].copy(at(-0.1, -0.02, 4.55)); for (const t of trails) t.on = S.wings && S.wind > 6; air.d.uAlpha.value = 0.5 * clamp((S.wind - 3) / 8, 0, 1);
    };
    const ring = b => { b.userData.swing = 0.7; b.userData.rung++; L.chime(b.userData.f, 0.3); L.pop('♪', b.position.clone().add(V3(0, 0.35, 0))); };
    const knock = () => {   // the tail against its bells
      const e = at(-3.95, 0.27, -0.95), r = at(-4.04, 0.9, 0), was = S.near || [0, 0, 0, 0], now = [e.y > bells[0].position.y - 0.04, e.y < bells[1].position.y + 0.19, r.z > bells[2].position.z - 0.1, r.z < bells[3].position.z + 0.1]; now.forEach((v, i) => { if (v && !was[i] && ((i < 2 && S.tail) || (i > 1 && S.fin))) ring(bells[i]); }); S.near = now;
    };

    // ---------- The gates ----------
    const NAMES = { wing: 'The wing touched!', fin: 'The tail touched!', body: 'Too close!', tail: 'The tail touched!' };
    const why = (g, hit) => { const a = Math.atan2(Math.sin(S.ph - g.roll), Math.cos(S.ph - g.roll)) / D, y = S.p.y - g.p.y; if (Math.abs(a) > 15) return Math.abs(S.ph / D) < Math.abs(g.roll / D) - 8 ? 'Tip more!' : Math.abs(S.ph / D) > Math.abs(g.roll / D) + 8 ? 'Tipped too far!' : 'Other way!'; if (Math.abs(y) > 0.9) return y > 0 ? 'Too high!' : 'Too low!'; return NAMES[hit.name]; };
        const startRun = () => { Object.assign(run, { on: true, n: 0, t: 1.2, passed: 0, hits: 0, streak: 0, over: false }); for (const g of gates) { g.live = false; g.g.visible = false; } L.score(`<em>0<small> of ${GATES.length}</small></em>`); };
    const speed = () => 15 + 7 * clamp(run.n / GATES.length, 0, 1);
    const runGates = dt => {
      if (!run.on) return; S.set = speed(); run.t -= dt; if (run.n < GATES.length && run.t <= 0) { const g = gates.find(q => !q.live); if (g) { g.start(run.n, GATES[run.n], PX - S.wind * 4.6); run.n++; run.t = GATES[run.n]?.[2] ?? 9; } }
      for (const g of gates) { if (!g.live) continue; const a = g.x; g.update(dt, S.wind, S.home, L.t, S.p, S.ph); const X = PX - 0.3; if (a < X && g.x >= X && !g.done) pass(g); }
    };
    const pass = g => {
      const hit = g.test(S.p, S.ph); run.passed++;
      if (!hit) { g.done = 'hit'; g.state('hit'); run.hits++; run.streak++; L.chime(NOTES[Math.min(run.hits - 1, 11)], 0.3); L.play('hoop', 0.45, 0.9 + run.hits * 0.03); party.burst(g.p, 46, { up: 3, wide: 5, floor: y0 }); if (Math.abs(g.tip) === 90) { L.shout('Knife edge!', 'good'); } else if (Math.abs(g.tip) === 180) { L.shout('Upside down!', 'good'); } else if (run.streak === 5) L.shout('Five in a row!', 'good', 1.1); else L.pop('✓', S.p.clone().add(V3(0, 1.9, 0))); }
      else { g.done = 'bad'; run.streak = 0; L.play('pop', 0.7, 0.9); setTimeout(() => !L.dead && L.play('miss', 0.35), 90); S.kick += (hit.at.z > S.p.z ? -1 : 1) * 3.2 * (hit.name === 'wing' ? 1 : 0.3); L.rig.shake = 0.7; party.burst(hit.at, 14, { up: 2, wide: 3, floor: y0 }); L.pop(why(g, hit), S.p.clone().add(V3(0, 2.1, 0)), 'bad'); const b = g.balls[Math.floor(Math.random() * 5)]; b.visible = false; }
      L.score(`<em>${run.hits}<small> of ${GATES.length}</small></em>`); if (run.passed === GATES.length) { run.over = true; run.on = false; for (const q of gates) if (q.live && !q.done) q.live = false; }
    };
    const more = n => `${n} of ${GATES.length} gates`;

    // ---------- The views ----------
    const tall = innerWidth < innerHeight, V = {
      side: { at: [PX + 0.2, 2.6, Z1], w: tall ? 10.4 : 12.4, h: 5.2, az: -10, el: 6, fov: 36 }, tail: { at: [PX + 3.35, Y1 + (tall ? 0.32 : 0.02), Z1 + 0.6], w: tall ? 3.9 : 5.7, h: 3.2, az: -7, el: 5, fov: 32 }, see: { at: [PX + 1.5, Y1 + 0.1, Z1], w: tall ? 6.4 : 8.2, h: 3.3, az: -9, el: 13, fov: 34 },
      top: { at: [PX + 3.5, Y1 + 0.75, Z1], w: tall ? 3.7 : 5.6, h: 3.4, az: 52, el: 44, fov: 34 }, back: { at: [PX + 1.4, Y2, Z2], w: tall ? 16.5 : 19, h: tall ? 13 : 9.4, az: 90, el: 15, fov: tall ? 62 : 48 }, near: { at: [PX, Y2 + 0.3, Z2], w: tall ? 11 : 12.5, h: 6, az: 66, el: 10, fov: 42 }, end: { at: [PX, Y2, Z2], w: 13, h: 7, az: 138, el: 8, fov: 44 },
    };
    const follow = () => { const v = L.rig.view; if (v !== V.back && v !== V.end) return; v.at[1] = Y2 + (S.p.y - Y2) * 0.5; v.at[2] = Z2 + (S.p.z - Z2) * (tall ? 0.6 : 0.5); };
    const moveSun = (z, box) => { G.focus.set(PX, 1, z).applyMatrix4(G.M); G.box = box; }; moveSun(Z1, 10);
    const air2 = (x0, x1, y1, z0, z1) => { lo.value.set(x0, 0.2, z0); hi.value.set(x1, y1, z1); air.reset(); }; air2(-8, 9, 6.5, Z1 - 3.5, Z1 + 3.5);
    const glow = (...i) => { S.glow = i; }, free = R ? () => { R.free = F; } : () => {};

    // ---------- Rolling out ----------
    const out = async () => {
      if (!R) return; L.play('starter', 0.35, 0.9); if (again) { S.mode = 'stand'; S.th = R.pitch; S.p.set(PX, 0, Z1); S.p.y = ground(); S.spin = 1; S.set = 14; S.wind = 9; free(); S.isOut = true; return; }
      while (!L.dead && !R.closed) await L.wait(0.05); if (L.dead) return; S.th = R.pitch; S.ps = Math.PI / 2; S.p.set(0, R.stand, R.z); S.mode = 'roll'; free(); L.tween(1.4, k => { S.spin = k; }); await L.wait(0.35);
      await L.tween(3.1, k => { const e = k * k * (3 - 2 * k), t = soft(0.52, 0.98, k); S.p.x = PX * t; S.p.z = R.z + (Z1 - R.z) * e; S.ps = Math.PI / 2 * (1 - t); S.p.y = R.stand + (S.p.z > 9 ? y0 + 0.02 : 0) * soft(8, 9.4, S.p.z); }); if (L.dead) return; S.set = 14; S.mode = 'stand'; S.isOut = true;
    };
    const fly = (y, z) => { S.home.set(PX, y, z); };
    const auto = a => { K.auto = a; };

    const T = K.touch, up = K.up, down = K.down;
    L.script([
      { id: 'out', view: V.side, sec: again ? 0.1 : 4.2, enter: () => { out(); }, say: 'The wings carry her. Now the second secret: how do you tell a plane <b>where to go?</b>', until: () => S.isOut && L.st > 1.6 },
      { id: 'push', enter: () => { K.allow({ nose: true }); K.wantNose(-1); }, say: `Strong wind today: it blows as fast as our plane can fly. <b>Nose down!</b> ${T ? `Push the red knob ${K.sign > 0 ? 'up' : 'down'}` : `Hold ${down}`} and watch the tail.`, until: () => S.up > 0.35, hint: `${T ? `Drag the red knob <b>${K.sign > 0 ? 'up' : 'down'}</b>` : `Hold ${down}, or drag the red knob`}: the tail comes up.`, after: 8, leave: () => { K.want(); S.mode = 'hold'; fly(Y1, Z1); L.play('takeoff', 0.35, 1.2); L.shout('It floats!', 'good'); L.tween(1.6, k => { S.gear = 1 - k; }); } },
      { id: 'float', enter: () => { S.four = 0; L.tween(2.4, k => { if (L.stepId === 'float') S.four = clamp(k * 3 - 1.8, 0, 1); }); }, say: 'Lift against weight, propeller against wind: all <b>just as big</b>. So it <b>stands still in the air</b>, and we can look at it closely.', leave: () => { S.four = 0; L.untag('f0', 'f1', 'f2', 'f3'); }, until: () => L.st > 5 && Math.abs(S.p.y - Y1) < 0.4 },
      { id: 'see', view: V.see, sec: 2.2, enter: () => { S.skinTo = 1; rise(rake); S.tail = true; S.seen = [0, 0]; L.wait(1.3).then(() => { if (L.dead || L.stepId !== 'see') return; L.tag('a', 'Stick', () => R.place('stick', [0, 0.2, 0], tp), { side: 't' }); L.tag('b', 'Rod', () => at(-1.9, 0.12, -0.2, tp2), { side: 'b' }); L.tag('c', 'Elevator', () => R.place('elev', [-0.2, 0, -1.1], tp3), { side: 'r' }).fit = true; }); }, say: 'Look inside: the stick pulls a <b>rod</b>, and the rod tips the flap at the tail, the <b>elevator</b>. Try both ways!', update: () => { if (K.nose > 0.8) S.seen[0] = 1; if (K.nose < -0.8) S.seen[1] = 1; K.wantNose(L.st < 1.5 ? 0 : !S.seen[0] ? 1 : !S.seen[1] ? -1 : 0); }, until: () => S.seen[0] && S.seen[1] && L.st > 4.5, hint: `${T ? 'Drag the red knob up and down.' : `Press ${up}, then ${down}.`}`, after: 9, leave: () => { S.skinTo = 0; for (const k of 'abc') L.untag(k); K.want(); L.play('servo', 0.35, 0.7); } },
      { id: 'bells', view: V.tail, sec: 2.0, enter: () => { S.show = true; rise(goal); S.near = null; for (const b of bells) b.userData.rung = 0; glow(0, 1); }, say: 'Flap up, and it throws the wind <b>up</b>. So the wind pushes the tail <b>down</b>, and the nose comes up! Now ring both bells with the tail.', update: () => { glow(...[0, 1].filter(i => !bells[i].userData.rung)); }, until: () => bells[0].userData.rung && bells[1].userData.rung && L.st > 4.5, hint: 'All the way up, then all the way down.', after: 10, leave: () => { glow(); L.play('checkpoint', 0.5); } },
      { id: 'pedals', view: V.top, sec: 2.2, enter: () => { S.show = false; S.tail = false; S.fin = true; S.near = null; K.allow({ nose: false, pedals: true }); glow(2, 3); }, say: 'The same trick, standing on its end: the <b>rudder</b>. Your feet move it. Ring the bells with the <b>pedals</b>!', update: () => { glow(...[2, 3].filter(i => !bells[i].userData.rung)); }, until: () => bells[2].userData.rung && bells[3].userData.rung && L.st > 4, hint: T ? 'Hold the left pedal, then the right one.' : 'Hold <b>Q</b>, then <b>E</b>.', after: 8, leave: () => { glow(); L.play('checkpoint', 0.5); } },
      { id: 'tip', view: V.back, sec: 2.8, enter: () => { S.fin = false; K.allow({ nose: false, pedals: false, roll: true }); S.mode = 'free'; fly(Y2, Z2); S.wings = true; S.level = false; S.turned = 0; moveSun(Z2, 15); air2(-46, 14, 14, Z2 - 13, Z2 + 13); goal.visible = rake.visible = false; for (const t of trails) t.reset(); }, say: 'Up and out! Now the wings. Tip the stick to the <b>side</b>: one flap goes down and lifts its wing, the other one sinks.', update: () => { K.want(...(L.st > 2.4 && Math.abs(S.ph) < 0.4 ? ['w', 'e'] : [])); }, until: () => Math.abs(S.turned) > 1.0 && L.st > 1.5, hint: T ? 'Drag the red knob to the side.' : 'Hold <b>A</b> or <b>D</b>.', after: 7, leave: () => K.want() },
      { id: 'round', say: 'Keep going… <b>all the way round!</b>', update: () => {}, until: () => Math.abs(S.turned) > 6.1, hint: T ? 'Hold the knob to one side.' : 'Keep holding <b>A</b> or <b>D</b>.', after: 7, leave: () => { S.level = true; L.shout('Barrel roll!', 'good'); L.play('checkpoint', 0.6); party.burst(S.p, 80, { up: 5, wide: 6, floor: y0 }); } },
      { id: 'foot', enter: () => { K.allow({ nose: false, roll: false }); S.held = 0; S.slid = 0; S.arrow = 1; L.wait(1.4).then(() => { if (L.dead || L.stepId !== 'foot') return; red.show(); L.play('pop', 0.5, 0.8); K.allow({ pedals: true }); }); }, say: `Red balloons, over on your left! Can the <b>left pedal</b> take you there? ${T ? 'Hold it down.' : 'Hold <b>Q</b>.'}`,
        update: dt => { if (K.pedal < -0.7) S.held += dt; if (S.held > 0.9 && !S.slid) { S.slid = L.st; L.say('The nose turns left, but the smoke stays straight. The plane <b>slides on</b>, and nothing pulls it over.'); } }, until: () => S.slid && L.st - S.slid > 3.6, hint: T ? 'Press the <b>left pedal</b> and hold it.' : 'Hold <b>Q</b>, or press the left pedal.', after: 8, leave: () => { L.play('miss', 0.3); } },
      { id: 'turn', enter: () => { K.allow({ roll: true, nose: true, pedals: false }); }, say: `So <b>tip the wings</b> to the left, and pull${T ? '' : ` (<b>A</b>, then ${up})`}. Keep an eye on the green arrow!`, update: () => { const a = -S.ph / D; K.want(...(red.left > 3 && a < 35 ? ['w'] : [])); if (red.left > 3 && a >= 35) K.wantNose(1); }, until: () => red.left <= 3, hint: T ? `Knob to the left until the wings stand steep, then ${K.sign > 0 ? 'down' : 'up'}.` : `Hold <b>A</b> until the wings stand steep, then ${up}.`, after: 9, leave: () => { K.want(); L.shout('Tip and pull!', 'good'); L.play('checkpoint', 0.5); } },
      { id: 'lean', enter: () => { S.level = false; }, say: 'Lift always pulls <b>out of the top of the wings</b>. Tip them, and a part of it pulls you <b>sideways</b>: the golden arrow.', ok: 'Other side!', leave: () => { S.level = true; } },
      { id: 'pop', enter: () => { K.allow({ roll: true, nose: true }); blue.show(); }, say: `The <b>blue</b> balloons are on your right. Which way do you tip${T ? '?' : ` (<b>A</b> or <b>D</b>)?`} And then pull!`, update: () => { const a = -S.ph / D; K.want(...(blue.left > 3 && a > -35 && L.st > 4 ? ['e'] : [])); if (blue.left > 3 && a <= -35) K.wantNose(1); }, until: () => blue.left <= 3, hint: T ? `Knob to the right until the wings stand steep, then ${K.sign > 0 ? 'down' : 'up'}.` : `Hold <b>D</b> until the wings stand steep, then ${up}.`, after: 9, leave: () => { K.want(); S.arrow = 0; L.shout('Pop!', 'good'); red.show(false); L.tween(1.5, () => {}).then(() => blue.show(false)); } },
      { id: 'ready', say: 'Let go, and a helper levels the wings for you. In flight, too. Now the big one: twelve gates are coming down the wind. <b>Slip through every one!</b>', ok: 'Come on!' },
      { id: 'gates', view: V.back, sec: 1.2, enter: () => { S.level = true; startRun(); for (const k of ['clean', 'ace']) L.regain(k); }, say: 'Tip like the gate. Pull to rise, push to sink.', update: () => { if (L.st > 6) L.say(''); }, until: () => run.over && L.st > 3, leave: () => { S.set = 14; } },
      { id: 'end', view: V.end, sec: 2.6, enter: async () => {
        K.allow({ roll: false, nose: false }); auto({}); const n = run.hits; S.best = Math.max(S.best || 0, n); await L.wait(1.1); if (L.dead) return; if (n < NEED) { L.lose('clean'); L.lose('ace'); L.say(`${more(n)}. You need ${NEED}. <b>Tip early</b>, then hold it. The wind has twelve more for you!`); await L.wait(3.6); if (L.dead) return; auto(null); K.allow({ roll: true, nose: true }); L.goto('gates'); return; }
        L.goal('done'); await L.wait(1.4); if (L.dead) return; if (n >= WELL) { L.goal('clean'); await L.wait(1.4); } else L.lose('clean'); if (L.dead) return; if (n === GATES.length) { L.goal('ace'); await L.wait(1.4); } else L.lose('ace'); if (!L.dead) L.finish(); }, say: '' },
    ]);
    L.result = () => S.best ? `You slipped through ${more(S.best)}.` : '';

    return { S, K, run, gates, red, blue, bells,
      update(dt, t, real) {
        K.update(real); const n = Math.max(1, Math.ceil(dt / 0.012)); for (let i = 0; i < n; i++) step(dt / n); pose(dt); breathe(); knock(); runGates(dt); follow();
        const wing = Array.from({ length: 19 }, (_, i) => at(0.2, -0.05, -4.6 + i * 0.511)); for (const b of [red, blue]) b.update(dt, t, wing, (h, i) => { L.play('pop', 0.7, 0.9 + i * 0.06); L.chime(NOTES[i], 0.14); party.burst(h, 12, { up: 1.5, wide: 3, floor: y0 }); });
        for (const b of bells) { b.userData.swing *= Math.exp(-dt * 1.7); b.rotation.z = Math.sin(t * 13 + b.userData.i) * b.userData.swing; } lit.forEach((m, i) => { const b = bells[S.glow?.[i]]; m.visible = !!b; if (b) { m.position.copy(b.position).add(V3(0, 0.07, 0)); m.quaternion.copy(G.camera.quaternion).premultiply(S.iq ||= new THREE.Quaternion().setFromRotationMatrix(G.inv)); m.scale.setScalar(1 + Math.sin(t * 7) * 0.09); } });
        /* the push on the tail: the wind's angle and the flap's together (a flap of this size counts for 0.72 of its angle) */
        const cl = 6.28 * (S.th - 0.72 * S.elev * ELEV); push.set(at(-3.55, 0.27, -0.95).add(V3(0, Math.sign(cl) * 0.05, 0)), 0, S.show ? clamp(cl * 1.35, -1.3, 1.3) : 0); if (S.show && Math.abs(cl) > 0.25) L.tag('push', cl > 0 ? 'pushed up' : 'pushed down', () => cl > 0 ? push.tip : at(-3.55, 0.27, -0.95, tpP).lerp(push.tip, 0.5), { side: cl > 0 ? 't' : 'r', col: '#d3c0ff' }); else L.untag('push');
        const a = S.arrow, o = at(0.2, 0.2, 0), d = at(0.2, 0.2 + 3.4 * a * (1 + 0.25 * S.elev), 0).sub(o); lift.set(o, d.x, d.y, d.z); if (a) L.tag('lift', 'Lift', () => lift.tip, { side: 'l', col: '#9ff0bd' }); else L.untag('lift');
        four.forEach((w, i) => { const f = 1.35 * (S.four || 0); w.set(at([0.1, 0.1, 3.0, -3.6][i], [0.5, -0.5, 0, 0.3][i], 0), [0, 0, -f, f][i], [f, -f, 0, 0][i]); if (f > 1) L.tag(`f${i}`, ['Lift', 'Weight', 'Propeller', 'Wind'][i], () => w.tip, { side: 'tbtt'[i], col: ['#9ff0bd', '#d3c0ff', '#ffd98a', '#a9dcff'][i] }); });
        over.set(o, 0, 0, a && Math.abs(d.z) > 0.5 ? d.z : 0);   /* the part of the lift that pulls to the side */
        party.update(dt); L.loop('wind', 0.30 * clamp(S.wind / 16, 0, 1.3), 0.75 + S.wind * 0.018); L.loop('engine', 0.22 * S.spin, 0.95 + 0.05 * S.elev);
      },
      dispose() { if (R) { R.free = null; R.spin = 0; disc.removeFromParent(); R.pose(0.001); } disc.geometry.dispose(); disc.material.dispose(); flow.dispose(); } };
  },
};
