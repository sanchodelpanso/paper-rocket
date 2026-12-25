// The way to the next goal, drawn into the sky: a row of arrows that bends as the plane should fly (game/way.js), a glowing ring round the next hoop, and a tall column of light over it that is seen from far away.
// The arrows stand still in the world, one every 26 metres (for the jet 66) counted back from the goal, and the plane flies past them. On course they are pale; for somebody who strays they grow and light up.
// The practice hoops of the first flight (game/school.js) are drawn here as well.
import * as THREE from 'three';
import { R } from '../sim/planet.js';
import { makeHoop } from './world3d.js';

const MOST = 20, TILT = 38 * Math.PI / 180;   // arrows at most · how far they lean up toward the eye
const GOLD = '#ffa800', LIGHT = '#ffd84a', EDGE = '#ffffff', BEAM = '#ffb21e';

const ARROW_VERT = /* glsl */`
attribute vec3 iPos, iFwd, iUp; attribute vec4 iLook; attribute float aIn; varying float vIn, vA, vGlow; uniform float uTime;
void main() {
  vec3 side = normalize(cross(iFwd, iUp)), rise = normalize(iFwd * ${Math.cos(TILT).toFixed(4)} + iUp * ${Math.sin(TILT).toFixed(4)}), up2 = cross(side, rise);
  float c = cos(iLook.z), s = sin(iLook.z); vec3 across = side * c - iUp * s;   // it leans into the bend like the plane
  vec3 transformed = iPos + (across * position.x + rise * position.y + up2 * 0.02) * iLook.x;
  #include <project_vertex>
  vIn = aIn; vA = iLook.y; vGlow = iLook.w;
}`;
const ARROW_FRAG = /* glsl */`
uniform vec3 uGold, uLight, uEdge; uniform float uDay; varying float vIn, vA, vGlow;
void main() {
  vec3 c = mix(uEdge, mix(uGold, uLight, vGlow), step(0.5, vIn)); gl_FragColor = vec4(c * uDay, vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// A chevron pointing along +y, about one unit wide: the white shape behind, the gold one a little smaller in front of it.
function chevron() {
  const shape = (w, t, d) => [[-w, -t - d], [0, w * 0.86 - t - d], [w, -t - d], [w, t - d * 0.2], [0, w * 0.86 + t + d], [-w, t - d * 0.2]], pos = [], inn = [], idx = [];
  [[0.62, 0.17, 0.06, 0], [0.545, 0.13, 0, 1]].forEach(([w, t, d, k], j) => { const b = j * 6; for (const [x, y] of shape(w, t, d)) { pos.push(x, y - 0.24, j * 0.012); inn.push(k); } idx.push(b, b + 1, b + 5, b + 1, b + 4, b + 5, b + 1, b + 2, b + 4, b + 2, b + 3, b + 4); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aIn', new THREE.Float32BufferAttribute(inn, 1)); g.setIndex(idx); return g;
}

// The column over the goal always turns its flat side to the eye; the ring round the hoop breathes. aC: −1 … 1 across, 0 … 1 up.
const BEAM_VERT = /* glsl */`
attribute vec2 aC; uniform vec3 uAt, uUp; uniform float uWide, uTall; varying vec2 vC;
void main() {
  vec3 side = normalize(cross(cameraPosition - uAt, uUp)), transformed = uAt + side * aC.x * uWide + uUp * (aC.y * uTall - uTall * 0.08); vC = aC;
  #include <project_vertex>
}`;
const BEAM_FRAG = /* glsl */`
uniform vec3 uCol; uniform float uA, uTime; varying vec2 vC;
void main() {
  float x = 1.0 - abs(vC.x), core = smoothstep(0.62, 0.95, x), body = smoothstep(0.0, 0.6, x), up = smoothstep(0.0, 0.06, vC.y) * pow(1.0 - vC.y, 1.3), run = 0.85 + 0.15 * sin(vC.y * 26.0 - uTime * 3.0);
  gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.95, 0.66), core), uA * up * run * (body * 0.6 + core * 0.4));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const RING_VERT = /* glsl */`
attribute float aR; uniform mat4 uFrame; uniform float uIn, uOut; varying float vR;
void main() {
  vec3 transformed = (uFrame * vec4(position * mix(uIn, uOut, aR), 1.0)).xyz; vR = aR;
  #include <project_vertex>
}`;
const RING_FRAG = /* glsl */`
uniform vec3 uCol; uniform float uA; varying float vR;
void main() {
  gl_FragColor = vec4(uCol, uA * smoothstep(0.0, 0.25, vR) * pow(1.0 - vR, 1.6));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const see = (vertexShader, fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
const V = a => new THREE.Vector3(a[0], a[1], a[2]), soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class SkyPath {
  constructor(scene) {
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group); this.all = new Map(); this.t = 0; this.goal = null; this.stray = 0;
    const g = this.geo = chevron(), at = this.at = {}; for (const [k, n] of [['iPos', 3], ['iFwd', 3], ['iUp', 3], ['iLook', 4]]) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); at[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at[k]); } g.instanceCount = 0;
    this.u = { uTime: { value: 0 }, uGold: { value: new THREE.Color(GOLD) }, uLight: { value: new THREE.Color(LIGHT) }, uEdge: { value: new THREE.Color(EDGE) }, uDay: { value: 1 } };
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; this.group.add(m); return m; };
    this.arrows = add(g, see(ARROW_VERT, ARROW_FRAG, this.u), 6);
    const quad = new THREE.BufferGeometry(), C = [], N = 14, I = []; for (let i = 0; i <= N; i++) C.push(-1, i / N, 0, i / N, 1, i / N); for (let i = 0; i < N; i++) for (const o of [0, 1]) { const b = i * 3 + o; I.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); }
    quad.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(C.length / 2 * 3), 3)); quad.setAttribute('aC', new THREE.Float32BufferAttribute(C, 2)); quad.setIndex(I);
    this.beams = [0, 1].map(() => { const u = { uAt: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uWide: { value: 8 }, uTall: { value: 320 }, uCol: { value: new THREE.Color(BEAM) }, uA: { value: 0 }, uTime: this.u.uTime }, m = add(quad, see(BEAM_VERT, BEAM_FRAG, u), 4); m.visible = false; return { m, u }; });
    const rp = [], rr = [], ri = [], S = 56; for (let i = 0; i <= S; i++) { const a = i / S * Math.PI * 2; for (const k of [0, 1]) { rp.push(0, Math.cos(a), Math.sin(a)); rr.push(k); } if (i < S) { const b = i * 2; ri.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('aR', new THREE.Float32BufferAttribute(rr, 1)); rg.setIndex(ri);
    const u = { uFrame: { value: new THREE.Matrix4() }, uIn: { value: 11 }, uOut: { value: 16 }, uCol: { value: new THREE.Color('#ffc02e') }, uA: { value: 0 } }; this.ring = { m: add(rg, see(RING_VERT, RING_FRAG, u), 5), u }; this.ring.m.visible = false;
    this.hoop = null;
  }
  get on() { return this.group.visible; }
  clear() { this.all.clear(); this.geo.instanceCount = 0; this.goal = null; for (const b of this.beams) b.m.visible = false; this.ring.m.visible = false; if (this.hoop) this.hoop.mesh.visible = false; }
  show(on) { if (this.group.visible !== on) { this.group.visible = on; if (!on) this.clear(); } }

  // The practice hoop: put where the goal is; `hit` lets it swell and vanish.
  gate(g, dt) {
    let H = this.hoop; if (!g && !H) return; H ||= this.hoop = Object.assign(makeHoop(15), { goal: null, pop: 9, base: new THREE.Matrix4(), s: new THREE.Matrix4() }); if (!H.mesh.parent) this.group.add(H.mesh);
    if (g && g !== H.goal && H.pop >= 1) { H.goal = g; H.born = 0; const up = V(g.c), dir = V(g.n); H.base.makeBasis(dir, up, new THREE.Vector3().crossVectors(dir, up)).setPosition(up.clone().multiplyScalar(R + g.alt)); H.size = g.r / 15; }
    H.born = (H.born ?? 0) + dt; H.pop += dt * 2.6; const gone = H.pop < 1, k = gone ? 1 + H.pop * 0.35 : H.goal && H.goal === g ? 1 - Math.pow(1 - Math.min(1, H.born * 1.8), 3) : 0; H.mesh.visible = k > 0.01 && (gone ? H.pop < 0.85 : true); if (H.mesh.visible) H.mesh.matrix.copy(H.base).multiply(H.s.makeScale(1, k * H.size, k * H.size));
  }
  hit() { if (this.hoop) this.hoop.pop = 0; }

  // P: the plane as it is drawn · m: the mission (skyWay, goal2) · next: the goal after this one, or null
  update(dt, P, m, camera, next = null) {
    const W = m.skyWay, g = m.goal2, on = !!W && !!g && !m.over && !m.busy && !m.plain, K = (W?.step || 10) / 10, STEP = K > 1 ? 66 : 26, cell = 10 * K;   // plain: nothing in the sky for a moment (a picture is being taken)
    this.t += dt; this.u.uTime.value = this.t; this.gate(g?.school ? g : null, dt);
    const eye = camera.position, p = V([P.p.x, P.p.y, P.p.z]), n = this.want ||= []; n.length = 0;
    if (on) {
      const off = Math.max(soft(12, 40, Math.abs(W.aim)), !g.c ? 0 : K > 1 ? soft(30, 70, Math.abs(W.climb)) : soft(8, 20, Math.abs(W.rise)) * soft(500, 250, W.total)); this.stray += (off - this.stray) * Math.min(1, dt * 2);
      const pts = W.pts, last = pts[pts.length - 1].d;   // the arrows are counted from the goal, so the same one keeps its number and its place
      for (let i = Math.floor((W.total - 14) / STEP); i >= 1 && n.length < MOST; i--) { const d = W.total - i * STEP; if (d > last) break; if (d < 14 * K) continue; const j = Math.min(pts.length - 1, Math.max(1, d / cell - 1)), a = pts[Math.floor(j)], b = pts[Math.min(pts.length - 1, Math.floor(j) + 1)], k = j - Math.floor(j), q = V(a.u).lerp(V(b.u), k).normalize(); n.push({ i, d, p: q.clone().multiplyScalar(R + a.alt + (b.alt - a.alt) * k), up: q, f: V(b.u).multiplyScalar(R + b.alt).sub(V(a.u).multiplyScalar(R + a.alt)).normalize(), turn: j + 5 < pts.length ? Math.asin(Math.max(-1, Math.min(1, V(a.f).cross(V(pts[Math.floor(j) + 5].f)).dot(q)))) : 0 }); }
    }
    if (g !== this.goal) { this.goal = g; this.fresh = 0; for (const o of this.all.values()) o.old = true; this.series = (this.series || 0) + 1; } this.fresh = (this.fresh || 0) + dt;
    for (const o of this.all.values()) o.live = false;
    for (const w of n) {
      const key = this.series * 1000 + w.i; let o = this.all.get(key); if (!o) this.all.set(key, o = { p: w.p.clone(), f: w.f.clone(), up: w.up.clone(), a: 0, turn: w.turn });
      const e = o.p.distanceToSquared(w.p) > 1600 * K * K ? 1 : 1 - Math.exp(-dt * 5); o.p.lerp(w.p, e); o.f.lerp(w.f, e).normalize(); o.up.copy(w.up); o.turn += (w.turn - o.turn) * e; o.live = true; o.d = w.d; o.i = w.i;
    }
    const L = [...this.all].sort((a, b) => b[1].d - a[1].d); let c = 0; const A = this.at;
    for (const [key, o] of L) {
      o.a += ((o.live ? 1 : 0) - o.a) * (1 - Math.exp(-dt * (o.live ? 4 : 7))); if (!o.live && o.a < 0.02) { this.all.delete(key); continue; } if (c >= MOST) continue;
      const far = o.p.distanceTo(eye), d = o.p.distanceTo(p), run = Math.pow(Math.max(0, Math.cos((o.i * 0.33 + this.t * 1.25) * Math.PI)), 6);   // a light runs along the row, toward the goal
      const size = (5.4 * (K > 1 ? 1.5 : 1) + far * 0.013) * (1 + 0.3 * this.stray + 0.12 * run), a = o.a * soft(10 * K, 34 * K, d) * (1 - soft(400 * K, 470 * K, d)) * (0.88 + 0.12 * this.stray + 0.12 * run);
      A.iPos.setXYZ(c, o.p.x, o.p.y, o.p.z); A.iFwd.setXYZ(c, o.f.x, o.f.y, o.f.z); A.iUp.setXYZ(c, o.up.x, o.up.y, o.up.z); A.iLook.setXYZW(c, size, Math.min(1, a), Math.max(-0.5, Math.min(0.5, o.turn * 2.2)) * -1, run); c++;
    }
    this.geo.instanceCount = c; for (const k in A) A[k].needsUpdate = true;
    // The column of light over the goal, and a faint one over the goal after it.
    [on ? g : null, on ? next : null].forEach((q, i) => {
      const B = this.beams[i], at = q && !q.path && (q.lane ? V(q.at).multiplyScalar(R + q.top) : V(q.c).multiplyScalar(R + q.alt)); let want = 0; if (at) { const d = at.distanceTo(p); want = (i ? 0.3 * (1 - soft(1500 * K, 2600 * K, d)) : 0.95) * soft((q.lane ? 160 : 70) * K, (q.lane ? 420 : 230) * K, d); if (!B.at || B.at.distanceToSquared(at) > 1) { if (B.u.uA.value > 0.03 && B.at) want = 0; else { B.at = at; B.u.uAt.value.copy(at); B.u.uUp.value.copy(at).normalize(); } } if (B.at) { const D = B.at.distanceTo(eye); B.u.uWide.value = Math.max(6, D * (K > 1 ? 0.014 : 0.024)); B.u.uTall.value = Math.max(320, D * 0.2); } }
      B.u.uA.value += (want - B.u.uA.value) * (1 - Math.exp(-dt * 3.5)); B.m.visible = B.u.uA.value > 0.01;
    });
    const G = this.ring; let want = 0; if (on && g.c && !g.bare) {
      const c0 = V(g.c), at = c0.clone().multiplyScalar(R + g.alt), d = at.distanceTo(eye), dir = V(g.n), beat = 0.5 + 0.5 * Math.sin(this.t * 4.2), r = Math.max(g.r + 1, d * 0.026); G.u.uFrame.value.makeBasis(dir, c0, new THREE.Vector3().crossVectors(dir, c0)).setPosition(at); G.u.uIn.value = r; G.u.uOut.value = r + Math.max(3, d * 0.016) * (1 + 0.9 * beat); want = (0.55 + 0.4 * beat) * soft(20 * K, 60 * K, d); }
    G.u.uA.value += (want - G.u.uA.value) * Math.min(1, dt * 9); G.m.visible = G.u.uA.value > 0.01;
  }
}
