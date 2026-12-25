// What Missions 4 to 6 put beside the path of the rocket:
//   4: Ingrid's blanket on the meadow, and the cross where the rocket would come down if its parachute opened now (legs/up.js: landing)
//   5: the golden hoop at the edge of space, and the dashed path the rocket follows if nothing pushes any more (legs/side.js: aimOf)
//   6: Ingrid's twin rocket, which keeps its empty stage (legs/side.js: twinStep)
// Low down all of it stands in the world, high up in the scene drawn over it, as the rocket does.
import * as THREE from 'three';
import { plainMaterial } from './chunks.js';
import { RocketView } from './rocketView.js';
import { ownLib } from './paint.js';
import { Lamps } from '../garage/fair.js';
import { BLANKET, crossOf, landing } from '../game/legs/up.js';
import { HOOP, aimOf } from '../game/legs/side.js';
import { D2R, R, WATER, clamp, smooth } from '../sim/planet.js';
import { AIR } from '../sim/size.js';
import { meshHeightDir } from '../sim/tiles.js';
import { worldOfSpace } from '../sim/celestial.js';
import { qRot } from '../sim/vec.js';

const V = (a, o = new THREE.Vector3()) => o.set(a[0], a[1], a[2]), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const GOOD = new THREE.Color('#6fe04e'), WAIT = new THREE.Color('#fff6e0'), LATE = new THREE.Color('#ff6a4d'), DOTS = 46;
// Two of a thing that glows: one for the world, one for the scene drawn over it.
const twice = (make, low, high) => [low, high].map((to, i) => { const m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), o = make(i ? plainMaterial(m) : m); o.frustumCulled = false; o.visible = false; to.add(o); return o; });

// 33 places, evenly spread along the path from where the ship is now to its top.
const along = (here, pts) => {
  const T = [here, ...pts.filter(q => q.h > here.h + 0.5)], L = [0], out = []; for (let i = 1; i < T.length; i++) L.push(L[i - 1] + Math.hypot(T[i].x - T[i - 1].x, T[i].h - T[i - 1].h, T[i].z - T[i - 1].z)); const len = L[L.length - 1];
  for (let i = 0, j = 0; i <= 32; i++) { const s = len * i / 32; while (j < T.length - 2 && L[j + 1] < s) j++; const A = T[j], B = T[j + 1] || A, e = clamp((s - L[j]) / Math.max(1e-6, (L[j + 1] ?? s) - L[j]), 0, 1); out.push({ x: A.x + (B.x - A.x) * e, z: A.z + (B.z - A.z) * e, h: A.h + (B.h - A.h) * e }); } return out;
};
export class SkySet {
  constructor(game) { this.game = game; this.low = new THREE.Group(); this.high = new THREE.Group(); this.t = 0; }
  async load(lib) {
    if (this.dots) return; this.lib = lib; this.dots = twice(m => new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), m, DOTS), this.low, this.high);
    // the cross: two bars and a ring, flat on the ground
    this.cross = new THREE.Group(); this.crossM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, side: THREE.DoubleSide }); for (const a of [45, -45]) { const b = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.25, 1.5), this.crossM); b.rotation.y = a * D2R; this.cross.add(b); } const ring = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.42, 8, 48), this.crossM); ring.rotation.x = Math.PI / 2; this.cross.add(ring); for (const o of this.cross.children) o.frustumCulled = false; this.cross.visible = false; this.low.add(this.cross);
    // the hoop: lamps on a golden wire, once in each scene
    this.hoops = [this.low, this.high].map((to, i) => { const l = new Lamps(Array.from({ length: 32 }, (_, k) => new THREE.Vector3(Math.cos(k / 32 * 6.2832) * HOOP.r, 0, Math.sin(k / 32 * 6.2832) * HOOP.r)), { every: 4.6, wire: 0.5, bulb: 1.15, color: '#e8b33c' }); l.g.traverse(o => { if (o.isMesh) { if (i) plainMaterial(o.material); o.frustumCulled = false; } }); l.light('next'); l.g.visible = false; to.add(l.g); return l; });
  }
  open(f) {
    const G = this.game, u = f.def.up || {}; G.scene.add(this.low); G.over.add(this.high); this.f = f; this.hits = 0;
    this.blanketFor(u.cross ? f : null); this.cross.visible = false; for (const d of this.dots) d.visible = false; for (const h of this.hoops) h.g.visible = false;
    if (u.hoop) { const at = V(f.place(HOOP.x, HOOP.z, HOOP.h)); for (const h of this.hoops) { h.g.position.copy(at); h.g.quaternion.setFromUnitVectors(Y, P.copy(at).normalize()); h.light('next'); } }
    if (u.twin) { this.twin ||= new RocketView(ownLib(this.lib, { id: 'ingrid', hex: '#23589c', trim: '#f7f2e4' }), G.scene, G.over); this.twin.reset(); this.twin.setHigh(false); this.twin.actors.visible = true; this.tf = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), up: new THREE.Vector3(), nose: new THREE.Vector3(), air: new THREE.Vector3(), fwd: new THREE.Vector3(), side: new THREE.Vector3(), eye: G.camera.position, place: (d, g) => G.place(d, g) }; }
  }
  close() { this.low.removeFromParent(); this.high.removeFromParent(); if (this.twin) { this.twin.reset(); this.twin.actors.visible = false; } this.f = null; }
  // A big picnic blanket that lies on the drawn ground: red and white squares with a blue border.
  blanketFor(f) {
    if (this.cloth) { this.low.remove(this.cloth); this.cloth.geometry.dispose(); this.cloth = null; } if (!f) return; const N = 12, w = BLANKET.r * 0.94, pos = [], col = [], idx = [], O = V(f.place(BLANKET.x, BLANKET.z, 0)), red = [0.72, 0.09, 0.07], white = [0.95, 0.92, 0.85], blue = [0.06, 0.13, 0.36], put = (i, j) => { const x = (i / N * 2 - 1) * w, z = (j / N * 2 - 1) * w, a = 0.32, p = V(f.place(BLANKET.x + x * Math.cos(a) - z * Math.sin(a), BLANKET.z + x * Math.sin(a) + z * Math.cos(a), 0)).normalize(); return p.multiplyScalar(R + meshHeightDir(p.x, p.y, p.z) + 0.3 + 0.08 * Math.sin(i * 2.1 + j)).sub(O); };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const edge = i === 0 || j === 0 || i === N - 1 || j === N - 1, c = edge ? blue : (Math.floor((i - 1) / 2) + Math.floor((j - 1) / 2)) % 2 ? white : red, n = pos.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = put(i + a, j + b); pos.push(p.x, p.y, p.z); col.push(...c); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const up = O.clone().normalize(), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, up.x, up.y, up.z);
    this.cloth = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.cloth.position.copy(O); this.cloth.receiveShadow = true; this.cloth.frustumCulled = false; this.low.add(this.cloth);
  }
  // A row of dots through these places in the world. size: metres, for a camera near the first of them.
  row(pts, color, from = 0) { const hi = this.game.view.high ? 1 : 0, eye = this.game.camera.position; this.dots.forEach((d, i) => { d.visible = i === hi && pts.length > 0; }); const d = this.dots[hi]; d.material.color.copy(color); for (let i = 0; i < DOTS; i++) { const p = pts[i]; if (!p) { M.makeScale(0, 0, 0); d.setMatrixAt(i, M); continue; } const s = clamp(p.distanceTo(eye) * 0.0052, 0.12, 3.4) * smooth(from, from + 8, p.distanceTo(this.game.fr.pos)); M.compose(p, Q.identity(), S.setScalar(Math.max(1e-4, s))); d.setMatrixAt(i, M); } d.instanceMatrix.needsUpdate = true; }
  update(f, fr, dt) {
    this.t += dt; const u = f.def.up, k = f.k; if (!u) return;
    if (u.cross) this.wind4(f); if (u.hoop) this.hoop5(f, dt); if (u.twin && f.twin) this.twin6(f, dt);
  }
  // ---------- 4 ----------
  wind4(f) {
    const k = f.k, on = k.vUp < -1 && k.s.starts > 0 && !k.s.on && !k.s.landed && !k.s.chute?.torn && f.m.top >= 800 * AIR; this.cross.visible = on; if (!on) { this.dots[0].visible = false; return; }
    const c = crossOf(f), L = landing(f), p = V(f.place(L.x, L.z, 0)).normalize(); /* the rule looks a few times a second, but what is drawn has to glide */ this.cross.position.copy(p).multiplyScalar(R + Math.max(WATER, meshHeightDir(p.x, p.y, p.z)) + 0.9); this.cross.quaternion.setFromUnitVectors(Y, p); this.cross.scale.setScalar(clamp(this.cross.position.distanceTo(this.game.camera.position) / 150, 1, 3.4) * (1 + (c.on ? 0.1 * Math.sin(this.t * 12) : 0))); const col = c.on ? GOOD : c.x > BLANKET.x ? LATE : WAIT; this.crossM.color.copy(col);
    const T = L.track, n = Math.min(DOTS, 26), out = [], h0 = T[0][2], h1 = T[T.length - 1][2]; for (let i = 1, j = 0; i <= n && h0 > h1; i++) { const h = h0 + (h1 - h0) * i / n; while (j < T.length - 2 && T[j + 1][2] > h) j++; const e = clamp((T[j][2] - h) / Math.max(1e-6, T[j][2] - T[j + 1][2]), 0, 1); out.push(V(f.place(T[j][0] + (T[j + 1][0] - T[j][0]) * e, T[j][1] + (T[j + 1][1] - T[j][1]) * e, T[j][2] + (T[j + 1][2] - T[j][2]) * e))); } this.row(out, col, 7);
  }
  // ---------- 5 ----------
  hoop5(f, dt) {
    const k = f.k, hi = this.game.view.high, m = f.m, a = aimOf(f); this.hoops.forEach((h, i) => { h.g.visible = (i === 1) === hi && k.vUp > -30 && !k.s.landed; h.light(m.hoop === 'hit' ? 'on' : 'next'); h.update(dt); if (m.hoop === 'hit' && h.g.scale.x < 1.6) h.g.scale.addScalar(dt * 0.5); if (!m.hoop) h.g.scale.setScalar(1); });
    const on = k.vUp > 3 && !m.hoop && k.s.starts > 0 && k.alt > 60; if (!on || a.pts.length < 2) { for (const d of this.dots) d.visible = false; this.aim = this.off = null; return; }
    // The path is worked out anew eight times a second. A new one takes over within a moment (off: what it still differs by), and the dots wander along it at an even pace (flow), whatever its length does.
    const here = f.local, now = along(here, a.pts), off = this.off; if (this.aim !== a) { if (this.aim?.pts.length > 1 && off) { const was = along(here, this.aim.pts); for (let i = 0; i < now.length; i++) for (const n of ['x', 'z', 'h']) off[i][n] += was[i][n] - now[i][n]; } else this.off = now.map(() => ({ x: 0, z: 0, h: 0 })); this.aim = a; }
    const calm = Math.exp(-dt * 9); let len = 0; now.forEach((q, i) => { const o = this.off[i]; for (const n of ['x', 'z', 'h']) { o[n] *= calm; q[n] += o[n]; } if (i) len += Math.hypot(q.x - now[i - 1].x, q.h - now[i - 1].h, q.z - now[i - 1].z); });
    const gap = Math.max(9, len / (DOTS - 1)), out = []; this.flow = ((this.flow || 0) + 14 * dt / gap) % 1; for (let s = gap * (1 - this.flow); s < len && out.length < DOTS; s += gap) { const u = s / len * (now.length - 1), j = Math.min(now.length - 2, Math.floor(u)), e = u - j, A = now[j], B = now[j + 1]; out.push(V(f.place(A.x + (B.x - A.x) * e, A.z + (B.z - A.z) * e, A.h + (B.h - A.h) * e))); }
    this.row(out, a.ok ? GOOD : WAIT, 8);
  }
  // ---------- 6 ----------
  twin6(f, dt) {
    const k = f.twin, t = k.s.t, T = this.tf, W = v => worldOfSpace(v, t); V(W(k.s.r), T.pos); T.quat.setFromRotationMatrix(M.makeBasis(V(W(qRot(k.s.q, [1, 0, 0]))), V(W(qRot(k.s.q, [0, 1, 0])), T.nose).clone(), V(W(qRot(k.s.q, [0, 0, 1]))))); T.up.copy(T.pos).normalize(); V(W(k.fwd), T.fwd); T.side.crossVectors(T.fwd, T.up); /* her parachute needs them */ V(W(k.air), T.air); if (k.rho <= 0) T.air.set(0, 0, 0); this.twin.setHigh(this.game.view.high); this.twin.update(k, T, dt);
  }
  event(type) { if (type === 'retry' && this.twin && this.f?.def.up?.twin) this.twin.reset(); }
}
