// What Match Day puts into the world (rules: game/matchDay.js): fans on the stands, their flags and smoke, the poles with the rope on the beach, the towed
// banner, the rain of paper, the two teams, fireworks, the light over the pitch, and the camera that shows the pass again.
// Everything stands in one frame: x along the pitch away from the sea, y up, z toward the flat stand (z = -Y of sim/stadium.js). All that moves is worked out here on the
// processor, from the mission's own clock, so the replay can show the same seconds again, and both looks (classic and painted) draw it alike.
import * as THREE from 'three';
import { R, clamp, smooth, dirOf, dirOfGeo } from '../sim/planet.js';
import { meshHeightDir } from '../sim/tiles.js';
import { STADIUM, SEATS, rimAt, topAt } from '../sim/stadium.js';
import { TOW, LINKS, FIRST } from '../sim/banner.js';
import { GATE, STANDS, RAIN, BANNER, fieldDir, fieldOf } from '../game/matchDay.js';
import { mats, INK, paint, prep, merge, rng } from './toy.js';
import { cloudPuffs, Puffs } from './fx.js';
import { AroundStage, Stage, cord, glows, pennant, flutterMat, nightAt, fix, mesh } from './missionStage.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]), TAU = Math.PI * 2, BLUE = '#1f57b4', GOLD = '#ffc21a', NAVY = '#14306e', WHITE = '#f7f3e8';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), CC = new THREE.Color();
const L = (x, y, h) => new THREE.Vector3(x, h, -y);                                      // a place of the stadium's frame
const PITCHY = STADIUM.PITCH[1];

const join = list => { for (const g of list) g.deleteAttribute('uv'); return merge(list); };
// A fan or a player: a wooden peg with a round head.
function peg() {
  const p = [[0, 0], [0.24, 0], [0.3, 0.3], [0.2, 0.78], [0.1, 0.86]].map(([r, h]) => new THREE.Vector2(r, h)), body = paint(new THREE.LatheGeometry(p, 6), '#ffffff'), head = paint(new THREE.IcosahedronGeometry(0.2, 0).translate(0, 1.04, 0), '#ffffff');
  return join([body, head]);
}
const many = (geo, mat, n, shadow = false) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
const toyLambert = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

// ---------- The cloth of the banner ----------
const CW = 1536, CH = 308;
function drawWords(g, words) {
  const w = CW, h = CH; g.clearRect(0, 0, w, h); g.fillStyle = BLUE; g.fillRect(0, 0, w, h); g.fillStyle = GOLD; g.fillRect(0, h * 0.17, w, h * 0.66); g.fillStyle = WHITE; g.fillRect(0, h * 0.15, w, 5); g.fillRect(0, h * 0.83, w, 5);
  const shield = x => { const y = h * 0.5, r = h * 0.27; g.beginPath(); g.moveTo(x - r, y - r * 1.05); g.lineTo(x + r, y - r * 1.05); g.lineTo(x + r, y + r * 0.2); g.quadraticCurveTo(x + r * 0.9, y + r * 0.9, x, y + r * 1.2); g.quadraticCurveTo(x - r * 0.9, y + r * 0.9, x - r, y + r * 0.2); g.closePath(); g.fillStyle = BLUE; g.fill(); g.lineWidth = 9; g.strokeStyle = WHITE; g.stroke(); g.fillStyle = GOLD; g.fillRect(x - r * 0.94, y - r * 0.32, r * 1.88, r * 0.62); };
  const text = (words || BANNER).toUpperCase(), side = h * 0.62; let size = h * 0.62; g.font = `700 ${size}px Fredoka, 'Arial Rounded MT Bold', sans-serif`; const room = w - side * 2 - 20, wide = g.measureText(text).width; if (wide > room) size *= room / wide;
  g.font = `700 ${size}px Fredoka, 'Arial Rounded MT Bold', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = NAVY; g.fillText(text, w / 2, h * 0.515); const tw = g.measureText(text).width / 2; shield(Math.max(side * 0.55, w / 2 - tw - side * 0.62)); shield(Math.min(w - side * 0.55, w / 2 + tw + side * 0.62));
}
class Cloth {
  constructor(parent) {
    const per = 3, C = this.cols = TOW.clothParts * per + 1, rows = 3, one = C * rows, n = one * 2, uv = new Float32Array(n * 2), idx = []; this.per = per; this.rows = rows; this.one = one;
    // Two sides, each with its own words: from the left of the plane one reads from the rope to the tail, from the right the other way.
    for (let f = 0; f < 2; f++) for (let i = 0; i < C; i++) for (let j = 0; j < rows; j++) { const k = f * one + i * rows + j, u = i / (C - 1); uv[k * 2] = f ? 1 - u : u; uv[k * 2 + 1] = j / (rows - 1); if (i && j) { const a = k - rows - 1, b = k - 1, c = k, d = k - rows; idx.push(...(f ? [a, d, c, a, c, b] : [a, b, c, a, c, d])); } }
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.map, emissive: '#ffffff', emissiveMap: this.map, emissiveIntensity: 0.3 })); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.group = new THREE.Group(); this.group.add(this.mesh); parent.add(this.group);
    // The rod at its front edge, the rope, and the two short ropes that hold the rod.
    this.rod = mesh(prep(new THREE.CylinderGeometry(0.07, 0.07, TOW.high + 0.3, 6), WHITE), mats.toy); this.rod.frustumCulled = false; const zero = Array.from({ length: FIRST + 1 }, (_, i) => [i, 0, 0]); this.rope = cord(zero, '#5b4a3a', 0.05); this.arms = [cord([[0, 0, 0], [1, 0, 0]], '#5b4a3a', 0.04), cord([[0, 0, 0], [1, 0, 0]], '#5b4a3a', 0.04)];
    for (const o of [this.rope, ...this.arms]) o.frustumCulled = false; this.group.add(this.rod, this.rope, ...this.arms); this.words = null; this.at = new THREE.Vector3();
  }
  write(words) { if (words === this.words) return; this.words = words; const go = () => { drawWords(this.canvas.getContext('2d'), words); this.map.needsUpdate = true; }; go(); document.fonts?.load(`700 100px Fredoka`).then(go, () => {}); }
  line(m, pts) { const p = m.geometry.attributes.position, d = m.geometry.attributes.aDir; pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; A.subVectors(b, a).normalize(); for (let s = 0; s < 2; s++) { p.setXYZ(i * 2 + s, q.x, q.y, q.z); d.setXYZ(i * 2 + s, A.x, A.y, A.z); } }); p.needsUpdate = d.needsUpdate = true; }
  // x: the nodes of the chain (sim/banner.js); stand: 0 flat on the sand … 1 upright; side: across the flight; t: seconds, for the ripples.
  set(x, stand, up, side, t, gust) {
    const N = i => new THREE.Vector3(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]), n = []; for (let i = 0; i <= LINKS; i++) n.push(N(i)); const o = this.at.copy(n[FIRST]); for (const p of n) p.sub(o); this.group.position.copy(o);
    const { cols: C, per, rows, one, pos, nor } = this, T = new THREE.Vector3(), H = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), half = TOW.high / 2, tops = [];
    for (let i = 0; i < C; i++) {
      const f = i / per, k = Math.min(TOW.clothParts - 1, Math.floor(f)), u = f - k, p0 = n[Math.max(FIRST, FIRST + k - 1)], p1 = n[FIRST + k], p2 = n[FIRST + k + 1], p3 = n[Math.min(LINKS, FIRST + k + 2)];
      for (const c of ['x', 'y', 'z']) { const a = p0[c], b = p1[c], d = p2[c], e = p3[c]; P[c] = 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u); T[c] = d - b; }
      T.normalize(); H.copy(up).multiplyScalar(stand).addScaledVector(side, 1 - stand); H.addScaledVector(T, -H.dot(T)).normalize(); F.crossVectors(T, H).normalize();
      const w = gust * (0.12 + 0.55 * i / C), rip = Math.sin(t * 7.5 - i * 0.62) * w;
      for (let j = 0; j < rows; j++) {
        const v = (j / (rows - 1) * 2 - 1) * half, r = rip + Math.sin(t * 10.5 - i * 0.9 + j * 1.3) * w * 0.35, slope = Math.cos(t * 7.5 - i * 0.62) * w * 0.62 / (TOW.cloth / C);
        for (let f2 = 0; f2 < 2; f2++) { const q = (f2 * one + i * rows + j) * 3, s = f2 ? -1 : 1; pos[q] = P.x + H.x * v + F.x * r; pos[q + 1] = P.y + H.y * v + F.y * r; pos[q + 2] = P.z + H.z * v + F.z * r; A.copy(F).addScaledVector(T, slope).normalize(); nor[q] = -A.x * s; nor[q + 1] = -A.y * s; nor[q + 2] = -A.z * s; }
        if (!i && j !== 1) tops.push(new THREE.Vector3(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]));
      }
      if (!i) this.rod.quaternion.setFromUnitVectors(B.set(0, 1, 0), H);
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; this.line(this.rope, n.slice(0, FIRST)); this.arms.forEach((m, i) => this.line(m, [n[FIRST - 1], tops[i]])); 
  }
}

// ---------- Fireworks: sparks that fly out from a place, fall and go out. All in the shader, from the second they were lit ----------
const FIRE_V = /* glsl */`
attribute vec2 aC; attribute vec4 aD; attribute vec3 aCol; uniform vec4 uB[8]; uniform float uNow; varying vec2 vC; varying vec4 vCol; varying float vGlow;
vec3 spark(vec4 b, vec3 up, float t) { return b.xyz + aD.xyz * 30.0 * (1.0 - exp(-t * 2.1)) - up * 1.5 * t * t; }
void main() {
  vec4 b = uB[int(aD.w + 0.5)]; float t = uNow - b.w, k = t / 2.3, alive = step(0.0, t) * step(k, 1.0); vec3 up = normalize(b.xyz + 1e-4), transformed = spark(b, up, t); vC = aC; vGlow = 1.0 - step(0.01, dot(aD.xyz, aD.xyz));
  #include <project_vertex>
  // each spark is drawn as a streak from where it was a moment ago; the first one of a burst is its flash
  vec2 way = (modelViewMatrix * vec4(transformed - spark(b, up, max(0.0, t - 0.26 + 0.1 * k)), 0.0)).xy; float len = length(way), s = max(0.42, length(mvPosition.xyz) * 0.0026) * (1.0 - 0.5 * k); vec2 u = len > 1e-3 ? way / len : vec2(1.0, 0.0);
  s = mix(s, 26.0, vGlow); mvPosition.xy += alive * (u * (aC.x * s - (1.0 - vGlow) * step(aC.x, 0.0) * len) + vec2(-u.y, u.x) * aC.y * s); gl_Position = projectionMatrix * mvPosition;
  float twinkle = k > 0.55 ? 0.65 + 0.5 * sin(t * 38.0 + aD.x * 40.0) : 1.0; vCol = vec4(aCol, alive * mix(pow(max(0.0, 1.0 - k), 0.6) * twinkle, exp(-t * 6.0), vGlow));
}`;
const FIRE_F = 'varying vec2 vC; varying vec4 vCol; varying float vGlow; void main() { float w = max(0.0, 1.0 - abs(vC.y)), l = vC.x * 0.5 + 0.5, r = max(0.0, 1.0 - length(vC)), a = mix(w * w * l * l * (1.0 - smoothstep(0.8, 1.0, l)) * 2.2, r * r * 0.8, vGlow) * vCol.a; if (a < 0.01) discard; float hot = w * w * smoothstep(0.55, 0.85, l) * (1.0 - vGlow); gl_FragColor = vec4((vCol.rgb * 1.5 + hot * 0.7) * a, min(1.0, a) * (1.0 - vGlow) * 0.95);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
class Fireworks {
  constructor(parent) {
    const pos = [], c = [], d = [], col = [], idx = [], r = rng(77); let n = 0; for (let b = 0; b < 8; b++) for (let i = 0; i < 90; i++) { const z = 1 - 2 * (i + 0.5) / 90, a = i * 2.39996, q = Math.sqrt(1 - z * z), v = i ? 0.85 + r() * 0.25 : 0; CC.set([GOLD, '#5aa2ff', '#ffffff', GOLD, '#7fc0ff'][(b + (i % 3 === 0 ? 1 : 0)) % 5]); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(0, 0, 0); c.push(x, y); d.push(q * Math.cos(a) * v, z * v, q * Math.sin(a) * v, b); col.push(CC.r, CC.g, CC.b); } idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); n += 4; }
    const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['aC', c, 2], ['aD', d, 4], ['aCol', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx);
    this.u = { uB: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, -99)) }, uNow: { value: 0 } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: FIRE_V, fragmentShader: FIRE_F, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    m.frustumCulled = false; m.renderOrder = 8; m.visible = false; parent.add(m); this.i = 0; this.last = -99;
  }
  light(p, now) { const b = this.u.uB.value[this.i++ % 8]; b.set(p.x, p.y, p.z, now); this.last = now; }
  step(now) { this.u.uNow.value = now; this.mesh.visible = now - this.last < 2.4; }
}

const PAPERS = 1100, TAU_V = 0.5;   // how fast the air stops a paper: it flies on for speed × 0.5 s, so it comes down where the rules say

export class MatchStage extends Stage {
  make(G) {
    const up = V(dirOfGeo(...STADIUM.at)), e = V(fieldDir(1, 0)).sub(V(fieldDir(-1, 0))), X = e.addScaledVector(up, -e.dot(up)).normalize(), Z = new THREE.Vector3().crossVectors(X, up);
    this.level = STADIUM.level; this.F = new THREE.Matrix4().makeBasis(X, up, Z).setPosition(up.clone().multiplyScalar(R + this.level)); this.inv = this.F.clone().invert(); this.upF = up;
    const at = this.at = new THREE.Group(); fix(at, this.F); G.add(at); this.crowd(at); this.flags(at); this.poles(G); this.marks(at); this.players(at);
    this.cloth = new Cloth(G); this.papers(G); this.fire = new Fireworks(G); this.smoke = new Puffs(G, 64, cloudPuffs(), { vertexColors: true, drag: 0.45, glowK: 0.42 }); this.lamps = this.light(G); this.home = AroundStage.prototype.homeLamps.call(this, G);
    this.wake = STANDS.map(() => 0); this.lastFire = 0; this.smokeT = 0; this.r = rng(5);
  }
  hide() { super.hide(); this.lastStage = null; }

  // ---------- In the stadium ----------
  crowd(at) {
    const r = rng(2025), seats = [], put = (x, y, h, face) => { if (r() < 0.07) return; let i = 0, best = -9; STANDS.forEach((s, k) => { const d = x / 34 * s.dir[0] + (y - PITCHY) / 28 * s.dir[1]; if (d > best) { best = d; i = k; } }); seats.push({ x: x + (r() - 0.5) * 0.35, y: y + (r() - 0.5) * 0.35, h, i, face, a: r(), f: r(), s: 1.05 + r() * 0.3 }); };
    for (const [key, rows] of [['low', 7], ['high', 7]]) { const [r0, z0, r1, z1] = SEATS[key]; for (let j = 0; j < rows; j++) { const k = (j + 0.5) / rows, o = r0 + (r1 - r0) * k, h = z0 + (z1 - z0) * k, n = Math.round((124 + o * 3.14) / 1.42); for (let q = 0; q < n; q++) { const [x, y, nx, ny] = rimAt((q + 0.5 + (j % 2) * 0.4) / (n + 0.4)); put(x + nx * o, y + ny * o, h - 0.05, 0); } } }
    for (let j = 0; j < 2; j++) for (let q = 0; q < 38; q++) put(-26.5 + q * 1.42, -23.2 - j * 1.6 - 6, 21.6, 0);   // and on the roof of the flat stand
    const m = this.fans = many(peg(), toyLambert(), seats.length); this.seats = seats; const cols = [[BLUE, GOLD], [GOLD, BLUE], [BLUE, BLUE], [GOLD, GOLD], [WHITE, NAVY], [NAVY, GOLD]];
    seats.forEach((s, i) => { M.compose(L(s.x, s.y, s.h), Q.identity(), A.set(s.s, s.s, s.s)); m.setMatrixAt(i, M); m.setColorAt(i, CC.set(cols[Math.floor(s.a * 5.99)][0]).offsetHSL(0, 0, (s.f - 0.5) * 0.08)); }); at.add(m);
  }
  jump(t, dt) {
    const a = this.fans.instanceMatrix.array, W = this.wake, all = this.party; this.jumpT = (this.jumpT || 0) + dt; if (this.jumpT < 1 / 40) return; this.jumpT = 0;
    const s = this.seats; for (let i = 0; i < s.length; i++) { const p = s[i], w = 0.12 + W[p.i]; const wave = Math.atan2(p.y, p.x), beat = Math.sin(t * (6.2 + p.f * 1.6) + p.a * 6.28), ola = all ? Math.max(0, Math.sin(t * 2.6 - wave)) ** 3 * 1.1 : 0; a[i * 16 + 13] = p.h + Math.max(0, beat) * 0.75 * w + ola; }
    this.fans.instanceMatrix.needsUpdate = true;
  }
  flags(at) {
    const r = rng(88), n = 34, list = this.poleFlags = []; for (let i = 0; i < n; i++) { const [x, y, nx, ny] = rimAt((i + 0.5) / n), o = i % 3 === 0 ? 20.2 : i % 3 === 1 ? 11 : 15; const [r0, z0, r1, z1] = o > 10.6 ? SEATS.high : SEATS.low; list.push({ p: L(x + nx * o, y + ny * o, z0 + (z1 - z0) * clamp((o - r0) / (r1 - r0), 0, 1)), a: r() * 6.28, big: i % 3 === 0 ? 1.25 : 0.85, i: STANDS.reduce((b, s, k) => ((x / 34) * s.dir[0] + ((y - PITCHY) / 28) * s.dir[1] > (x / 34) * STANDS[b].dir[0] + ((y - PITCHY) / 28) * STANDS[b].dir[1] ? k : b), 0) }); }
    for (let i = 0; i < 6; i++) list.push({ p: L(-24 + i * 9.6, -30.5, 21.6), a: i, big: 1.2, i: 3 });
    const w = 4.6, h = 3, sheet = new THREE.PlaneGeometry(w, h, 8, 3).translate(w / 2, 5.2, 0), p = sheet.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getX(i) / w; p.setZ(i, Math.sin(k * 5.2) * 0.42 * k); p.setY(i, p.getY(i) - k * k * 0.5); } sheet.computeVertexNormals();
    const c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = i / 9 | 0; CC.set(v === 1 || v === 2 ? GOLD : BLUE); c.set([CC.r, CC.g, CC.b], i * 3); } sheet.setAttribute('color', new THREE.BufferAttribute(c, 3)); sheet.deleteAttribute('uv');
    const m = this.waving = many(join([sheet, prep(new THREE.CylinderGeometry(0.06, 0.08, 7, 5).translate(0, 3.5, 0), '#e9e2d0')]), toyLambert(), list.length, true); at.add(m);
  }
  wave(t) { this.poleFlags.forEach((f, i) => { const w = this.wake[f.i], s = Math.sin(t * (2.2 + w * 1.6) + f.a) * (0.16 + 0.55 * w); Q.setFromEuler(E.set(s * 0.5, Math.sin(t * 1.1 + f.a) * 0.5 + f.a, s)); A.setScalar(f.big * (0.55 + 0.45 * Math.min(1, w * 1.4))); M.compose(f.p, Q, A); this.waving.setMatrixAt(i, M); }); this.waving.instanceMatrix.needsUpdate = true; }
  // Two teams of eleven and a ball. They come out of the tunnel under the flat stand when the paper rains.
  players(at) {
    const m = this.team = many(peg(), toyLambert(), 24, true), F = [[-21, 0], [-14, -9], [-14.6, -3], [-14.6, 3], [-14, 9], [-8, -6], [-8.6, 0], [-8, 6], [-3, -9.5], [-2.4, 0], [-3, 9.5]]; this.spots = [];
    for (let i = 0; i < 22; i++) { const s = i < 11 ? -1 : 1, [x, y] = F[i % 11]; this.spots.push({ x: x * s, y: y * s + PITCHY, late: (i % 11) * 0.22 + (i < 11 ? 0 : 0.12) }); m.setColorAt(i, CC.set(i % 11 === 0 ? (i < 11 ? '#3aa655' : '#e9803a') : i < 11 ? BLUE : '#efece4')); } this.spots.push({ x: 0, y: PITCHY, late: 0 }, { x: 1.2, y: PITCHY + 1, late: 0.4 }); m.setColorAt(22, CC.set('#ffffff')); m.setColorAt(23, CC.set('#2a2d33')); at.add(m);
    // Gold sashes on the blue shirts.
    const b = this.sash = many(prep(new THREE.CylinderGeometry(0.265, 0.292, 0.17, 6, 1, true).translate(0, 0.44, 0), GOLD), toyLambert(), 11); at.add(b);
  }
  play(t) {
    const m = this.team, on = t > -0.5; m.visible = this.sash.visible = on; if (!on) return;
    this.spots.forEach((s, i) => { const k = smooth(0, 1, (t - 0.4 - s.late) / 3.2), sx = (i < 11 || i === 23 ? -1.2 : 1.2), sy = -21, run = k > 0 && k < 1, x = sx + (s.x - sx) * k, y = sy + (s.y - sy) * k, h = 0.34 + (run ? Math.abs(Math.sin(t * 9 + i)) * 0.35 : k === 1 ? Math.max(0, Math.sin(t * 4 + i * 1.7)) * 0.25 : 0); if (i === 22) { A.setScalar(1.1); M.compose(L(x, y, h - 0.9), Q.identity(), A); } else { A.setScalar(k > 0 || t > 0 ? 1.7 : 0.001); M.compose(L(x, y, h), Q.identity(), A); } m.setMatrixAt(i, M); if (i > 0 && i < 11) this.sash.setMatrixAt(i, M); if (!i) { A.setScalar(0.001); M.compose(L(x, y, h), Q.identity(), A); this.sash.setMatrixAt(0, M); } });
    m.instanceMatrix.needsUpdate = this.sash.instanceMatrix.needsUpdate = true;
  }
  // Gold arrows over the stands that still have to read the banner, and the ring where the paper would come down.
  marks(at) {
    this.arrows = STANDS.map((s, i) => { const m = mesh(join([prep(new THREE.ConeGeometry(2.1, 3, 4).rotateX(Math.PI), GOLD), prep(new THREE.BoxGeometry(1.4, 2.4, 1.4).translate(0, 2.4, 0), GOLD)]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#a86a00', emissiveIntensity: 0.5 }), false); m.position.copy(L(s.dir[0] * 44, PITCHY + s.dir[1] * (i === 3 ? 24 : 38), 0)); m.visible = false; at.add(m); return m; });
    this.ring = mesh(prep(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), GOLD), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), false); this.ring.renderOrder = 6; this.ring.visible = false; at.add(this.ring);
  }

  // ---------- On the beach ----------
  poles(G) {
    const g = this.gate = new THREE.Group(); G.add(g); const M0 = this.models?.match_pole, tops = [];
    for (const w of [GATE.w - GATE.half, GATE.w + GATE.half]) { const d = V(dirOf(GATE.s, w)), h = meshHeightDir(d.x, d.y, d.z), f = V(dirOf(GATE.s + 1, w)).sub(d).normalize(), z = new THREE.Vector3().crossVectors(f, d).normalize(), m = M0 ? mesh(M0.geo, M0.mat) : mesh(prep(new THREE.CylinderGeometry(0.15, 0.2, 9.5, 6).translate(0, 4.6, 0), INK.red), mats.toy); fix(m, new THREE.Matrix4().makeBasis(f, d, z).setPosition(d.clone().multiplyScalar(R + h))); g.add(m); tops.push(d.clone().multiplyScalar(R + h + 8.4)); }
    this.tops = tops; this.gateRope = cord([[0, 0, 0], [1, 0, 0], [2, 0, 0]], '#8a5a2c', 0.06); this.gateRope.frustumCulled = false; g.add(this.gateRope);
    const n = 9, fl = []; for (let i = 1; i < n; i++) fl.push(i); this.gateFlags = many(pennant(1.5, 1, '#ffffff', 0, 0.25).rotateZ(-Math.PI / 2), flutterMat(), n - 1); fl.forEach((_, i) => this.gateFlags.setColorAt(i, CC.set(i % 2 ? GOLD : BLUE))); g.add(this.gateFlags); this.gateMid = null;
  }
  rope(mid) {   // from pole to pole over the hook's place; with nothing on it, it hangs by itself
    if (this.gateMid && this.gateMid.distanceToSquared(mid) < 1e-4) return; this.gateMid = mid.clone(); const [a, b] = this.tops, up = a.clone().normalize(); Cloth.prototype.line(this.gateRope, [a, mid, b]);
    const f = b.clone().sub(a).normalize(), z = new THREE.Vector3().crossVectors(f, up); M.makeBasis(f, up, z); Q.setFromRotationMatrix(M); for (let i = 0; i < 8; i++) { const k = (i + 1) / 9, p = k < 0.5 ? a.clone().lerp(mid, k * 2) : mid.clone().lerp(b, k * 2 - 1); M.compose(p, Q, S1); this.gateFlags.setMatrixAt(i, M); } this.gateFlags.instanceMatrix.needsUpdate = true;
  }

  // ---------- Paper ----------
  papers(G) {
    const m = this.rain = many(paint(new THREE.PlaneGeometry(0.62, 0.42), '#ffffff'), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.16 }), PAPERS); m.receiveShadow = false; m.visible = false; G.add(m); const r = rng(31); this.sheets = [];
    for (let i = 0; i < PAPERS; i++) { m.setColorAt(i, CC.set([BLUE, GOLD, WHITE, GOLD, '#5a9be8', WHITE][i % 6])); const a = r() * TAU, q = Math.sqrt(r()) * 9; this.sheets.push({ k: i / PAPERS * RAIN, sx: Math.cos(a) * q, sy: Math.sin(a) * q * 0.8, sh: (r() - 0.5) * 3, fall: 3.6 + r() * 2.4, w: 2 + r() * 4, a: r() * TAU, on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), t0: 0, ax: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize() }); }
  }
  // Throws the sheets whose moment has come, from where the plane is now.
  throwSheets(m, P) {
    const r = m.rain; if (!r || m.tv) return; if (this.tube !== r) { this.tube = r; this.thrown = 0; this.tube0 = r.at; for (const s of this.sheets) s.on = false; }
    while (this.thrown < PAPERS && this.sheets[this.thrown].k <= r.t) { const s = this.sheets[this.thrown++], late = r.t - s.k; s.on = true; s.t0 = r.at + s.k; s.v.set(P.v.x, P.v.y, P.v.z); s.p.set(P.p.x - P.bup.x, P.p.y - P.bup.y, P.p.z - P.bup.z).addScaledVector(s.v, -late).applyMatrix4(this.inv); s.v.transformDirection(this.inv).multiplyScalar(P.speed); }
  }
  fallSheets(now) {
    const m = this.rain; m.visible = !!this.tube && now - this.tube0 < 60; if (!m.visible || now - this.tube0 > 22 && this.rested) return; this.rested = now - this.tube0 > 22;
    for (let i = 0; i < PAPERS; i++) {
      const s = this.sheets[i], t = now - s.t0; if (!s.on || t < 0) { M.makeScale(0, 0, 0); M.setPosition(0, -50, 0).premultiply(this.F); m.setMatrixAt(i, M); continue; }
      const go = TAU_V * (1 - Math.exp(-t / TAU_V)), open = 1 - Math.exp(-t / 1.1), x = s.p.x + s.v.x * go + s.sx * open + Math.sin(t * s.w + s.a) * 0.5 * open, z = s.p.z + s.v.z * go + s.sy * open + Math.cos(t * s.w * 0.8 + s.a) * 0.5 * open;
      let y = s.p.y + s.v.y * go + s.sh * open - s.fall * (t - 0.4 * (1 - Math.exp(-t / 0.4))); const low = Math.abs(x) < 60 && Math.abs(z) < 50 ? topAt(x, -z) + 0.42 : 0.3; const lies = y <= low; if (lies) y = low;
      if (lies) Q.setFromAxisAngle(A.set(1, 0, 0), -Math.PI / 2 + s.sh * 0.06); else Q.setFromAxisAngle(s.ax, s.a + t * s.w * 1.7); M.compose(B.set(x, y, z), Q, S1).premultiply(this.F); m.setMatrixAt(i, M);
    }
    m.instanceMatrix.needsUpdate = true;
  }

  // ---------- Light ----------
  light(G) {
    const list = [], w = (x, y, h) => { const p = L(x, y, h).applyMatrix4(this.F); return [p.x, p.y, p.z]; };
    for (const t of [0.2, 0.4, 0.6, 0.8]) { const [x, y, nx, ny] = rimAt(t); for (const o of [-2, 0, 2]) list.push({ p: w(x + nx * 20.4 - ny * o, y + ny * 20.4 + nx * o, 27), size: 5.5, color: '#fff0c8', gain: 0.9, from: 0 }); }
    for (const x of [-22, 22]) list.push({ p: w(x, -36.5, 38), size: 3, color: '#ff5a4a', from: 0 });
    for (const [x, y, s] of [[-14, 2, 21], [14, 2, 21], [0, 6, 24], [0, -6, 22]]) list.push({ p: w(x, y + PITCHY, 0.75), size: s, kind: 1, color: '#eaffd0', gain: 0.62, from: 0 });
    const g = glows(list); G.add(g); return g;
  }

  // ---------- Every picture ----------
  animate(m, tAll, dt, plane, camera) {
    if (!this.group?.visible) return; const now = m.past ? m.past.t : m.t, over = m.phase === 'done', awake = i => (m.awake[i] ? 1 : 0); super.animate(m, tAll, dt, plane, camera);
    if (this.seenT != null && m.t < this.seenT - 0.5) { this.tube = null; this.rested = false; this.fire.last = -99; } this.seenT = m.t; if (m.paused) dt = 0;
    const near = camera.position.distanceTo(this.at.getWorldPosition(A)); this.party = m.stage === 'tv' || m.stage === 'home' || over;
    this.wake.forEach((w, i) => { this.wake[i] = w + ((awake(i) ? (m.t - m.wokeAt[i] < 6 ? 1.35 : 0.75) + (this.party ? 0.4 : 0) : 0.08) - w) * (1 - Math.exp(-dt * 2.5)); });
    this.at.visible = near < 2600; if (near < 900) { this.jump(tAll, dt); this.wave(tAll); }
    this.arrows.forEach((a, i) => { a.visible = (m.stage === 'stands' && m.hung > 2 && !m.awake[i]); if (a.visible) { a.position.y = 38 + Math.sin(tAll * 4 + i) * 1.6; a.rotation.y = tAll * 1.5; } });
    this.play(this.party ? (m.tv ? m.tv.t : 99) : -9);

    // The banner. Between two steps of the physics, like the plane; in the replay from what was written down.
    const T = m.cloth, k = m.past ? m.past.k : clamp(m.blend ?? 1, 0, 1), a = m.past ? m.past.a.cloth : T.o, b = m.past ? m.past.b.cloth : T.x, x = this.nodes ||= new Float64Array(b.length); for (let i = 0; i < x.length; i++) x[i] = a[i] + (b[i] - a[i]) * k;
    const up = this.pu ||= new THREE.Vector3(), side = this.ps ||= new THREE.Vector3(); up.set(x[LINKS * 3], x[LINKS * 3 + 1], x[LINKS * 3 + 2]).normalize(); if (m.held || m.past || m.stage === 'hook') side.set(plane.right.x, plane.right.y, plane.right.z); if (m.stage === 'hook') side.copy(V(dirOf(GATE.s, 1))).sub(V(dirOf(GATE.s, -1))).normalize();
    this.cloth.write(m.words); this.cloth.set(x, m.past ? 1 : T.stand, up, side, tAll, m.held || m.past ? 0.55 * clamp(plane.speed / 40, 0.3, 1.3) : 0.12 + 0.5 * T.stand);
    this.gate.visible = camera.position.distanceTo(this.tops[0]) < 1800; this.rope(m.stage === 'hook' ? A.set(x[0], x[1], x[2]).clone() : this.tops[0].clone().lerp(this.tops[1], 0.5).addScaledVector(this.upF, -2.6 - 0.4 * Math.sin(tAll * 1.7)));

    // Paper: the ring shows where it would land; then it falls.
    this.throwSheets(m, plane); this.fallSheets(now); const until = m.lined ? m.until(m.P) : 9, show = until < 3.6 && until > -0.6; this.ring.visible = show; if (show) { const [lx, ly] = m.track(m.P), v = m.P.speed, X = -(until * v * lx), Y = fieldOf(m.P)[1] + ly * (until + 0.5) * v; this.ring.position.copy(L(clamp(X, -90, 60), clamp(Y, -60, 60), Math.max(1, Math.abs(X) < 60 ? topAt(X, Y) : 1) + 0.6)); const q = 8.5 + Math.sin(tAll * 9) * 0.4; this.ring.scale.set(q + 9, 1, q); }

    // Blue and gold smoke from a stand that has just woken up, and a little from all of them at the party.
    this.smokeT -= dt; if (dt && this.smokeT <= 0 && near < 1200) { this.smokeT = 0.07; const r = this.r, live = STANDS.map((_, i) => i).filter(i => m.awake[i] && (m.t - m.wokeAt[i] < 5 || this.party && r() < 0.25) && !(i === 3 && m.tv?.shot)); if (live.length) { const i = live[Math.floor(r() * live.length)], s = STANDS[i], u = (r() - 0.5) * 44, p = (i === 3 ? L(u, -30, 22) : L(s.dir[0] * 40 + s.dir[1] * u, PITCHY + s.dir[1] * 33 + s.dir[0] * u * 0.7, 17)).applyMatrix4(this.F); this.smoke.spawn(p, B.copy(this.upF).multiplyScalar(5 + r() * 3).add(A.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2)), r() < 0.5 ? '#2f6fd0' : '#ffc93a', 2 + r() * 1.4, 3.2, 1.25); } } this.smoke.step(dt);

    // Fireworks: during the replay, on the way home now and then, and a last salute after the landing.
    if (dt && this.party && tAll > this.lastFire && (m.tv || over || this.r() < 0.5)) { this.lastFire = tAll + (m.tv ? 0.42 : over ? 0.5 : 2.4) * (0.7 + this.r() * 0.6); const p = L((this.r() - 0.5) * 110, (m.tv?.shot ? 45 : 0) + (this.r() - 0.5) * 70, 62 + this.r() * 30).applyMatrix4(this.F); this.fire.light(p, tAll); this.sound?.()?.play('firework', clamp(150 / Math.max(near, 90), 0.1, 0.8) * 0.6, 0.85 + this.r() * 0.3); } else if (dt && this.party && tAll > this.lastFire) this.lastFire = tAll + 1.2;
    this.fire.step(tAll);

    const [lat, lon] = STADIUM.at, n = nightAt(lat, lon), dusk = clamp(0.25 + n * 1.2, 0, 1); this.lamps.set(near < 3500 ? (n > 0.02 ? dusk : 0) : 0); this.home.step(dt, tAll, plane, camera, m, camera.position.distanceTo(this.home.at));
    // What one hears of it: near and awake is loud.
    const S = this.sound?.(), count = m.count, loud = over || !dt ? (over ? 0.35 : 0) : smooth(900, 60, near) * (0.28 + 0.16 * count); S?.loopTo?.('crowd', loud * 0.9, 1); S?.loopTo?.('drums', count ? loud * 0.45 : 0, 1);
  }

  // The plane as it was in the replay: everything of the real one, only somewhere else.
  pose(m, P) {
    const { a, b, k } = m.past, s = this.ghost ||= Object.create(P), mix = (u, v) => ({ x: u.x + (v.x - u.x) * k, y: u.y + (v.y - u.y) * k, z: u.z + (v.z - u.z) * k }), one = v => { const l = Math.hypot(v.x, v.y, v.z) || 1; v.x /= l; v.y /= l; v.z /= l; return v; };
    Object.setPrototypeOf(s, P); s.p = mix(a.p, b.p); s.v = mix(a.v, b.v); for (const n of ['up', 'fwd', 'bup', 'right']) s[n] = one(mix(a[n], b[n])); s.speed = a.speed + (b.speed - a.speed) * k; const g = a.q.x * b.q.x + a.q.y * b.q.y + a.q.z * b.q.z + a.q.w * b.q.w < 0 ? -k : k, j = 1 - k, q = { x: a.q.x * j + b.q.x * g, y: a.q.y * j + b.q.y * g, z: a.q.z * j + b.q.z * g, w: a.q.w * j + b.q.w * g }, l = Math.hypot(q.x, q.y, q.z, q.w); for (const c in q) q[c] /= l; s.q = q; return s;
  }
  // The camera of the replay: low at the inland end of the pitch, looking up into the evening sky over the sea end, while plane, banner and paper come over.
  film(m, camera, dt, P) {
    const cut = m.tv.shot !== this.shotNow; this.shotNow = m.tv.shot; if (cut) this.filming = false; if (m.tv.shot === 1) return this.side(m, camera, dt, P);
    const eye = L(22.5, PITCHY + 9, 2.6).applyMatrix4(this.F), p = A.set(P.p.x, P.p.y, P.p.z).applyMatrix4(this.inv), t = clamp((p.x + 150) / 190, 0, 1), aim = new THREE.Vector3(p.x - 12 + 6 * t, p.y - 4 - 9 * t, p.z), far = Math.hypot(aim.x - 22.5, aim.z + PITCHY + 9);
    if (p.x > 2) aim.lerp(new THREE.Vector3(-16, 13, -PITCHY), smooth(2, 26, p.x)); aim.y = Math.min(aim.y, 2.6 + far * 1.05 + 16); aim.applyMatrix4(this.F); if (!this.filming) this.look = aim.clone(); this.filming = true; this.look.lerp(aim, 1 - Math.exp(-dt * 5)); camera.position.copy(eye); camera.up.copy(this.upF); camera.lookAt(this.look); const fov = camera.aspect < 1 ? 82 : 62; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  // The second shot: from a crane behind the flat stand, level with the banner, so that its words pass over the crowd of the long curve.
  side(m, camera, dt, P) {
    const tall = camera.aspect < 1, p = A.set(P.p.x, P.p.y, P.p.z).applyMatrix4(this.inv), k = clamp((p.x + 66) / 136, 0, 1), eye = L(14 - 10 * k, tall ? -60 : -66, (tall ? 50 : 40) + 5 * k), aim = L(clamp(p.x - 16, -52, 34), 10, p.y - (tall ? 20 : 13)).clone(); aim.applyMatrix4(this.F); eye.applyMatrix4(this.F);
    if (!this.filming) this.look = aim.clone(); this.filming = true; this.look.lerp(aim, 1 - Math.exp(-dt * 6)); camera.position.copy(eye); camera.up.copy(this.upF); camera.lookAt(this.look); const fov = tall ? 80 : 46; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
}
const E = new THREE.Euler();
