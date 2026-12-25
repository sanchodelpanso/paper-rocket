// Everything above the ground: the mown home strip, the wooden garage and flag, the wind pump, red barns,
// dirt roads, striped hoops, a glossy sea and the sun/hemisphere lights.
// Volumetric clouds, Rayleigh/Mie sky, stars and the orbital atmosphere live in skySpace.js.
import * as THREE from 'three';
import { seaTime } from './sea.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { R, M1, WATER, dirOf, heightSW, ROADS, roadDist } from '../sim/planet.js';
const groundSW = (s, w) => { const d = dirOf(s, w); return meshHeightDir(d[0], d[1], d[2]); };
import { meshHeightDir } from '../sim/tiles.js';
import { HOOPS } from '../game/mission1.js';
import { RoadLine, bridgeGeometry } from './bridges.js';
import { INK, rng, prep, paint, merge, slab, shadeBottom, puffBall, mats } from './toy.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const _e = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3();

// Local frame at (s, w): x along the route, y away from the planet, z to the right.
export function frameAt(s, w, alt = null, lift = 0, yaw = 0, out = new THREE.Matrix4()) {
  const d = dirOf(s, w); _u.set(d[0], d[1], d[2]);
  const th = s / R; _e.set(Math.cos(th), -Math.sin(th), 0); _e.addScaledVector(_u, -_e.dot(_u)).normalize();
  _r.crossVectors(_e, _u);
  if (yaw) { const c = Math.cos(yaw), sn = Math.sin(yaw), ex = _e.clone(); _e.multiplyScalar(c).addScaledVector(_r, sn); _r.multiplyScalar(c).addScaledVector(ex, -sn); }
  const r = R + (alt == null ? groundSW(s, w) + lift : alt);
  _p.copy(_u).multiplyScalar(r);
  return out.makeBasis(_e, _u, _r).setPosition(_p);
}
const at = (g, s, w, opts = {}) => g.applyMatrix4(frameAt(s, w, opts.alt ?? null, opts.lift ?? -0.15, opts.yaw ?? 0));
const rbox = (w, h, d, r, color) => paint(new RoundedBoxGeometry(w, h, d, 2, r), color, true);

// Flat quads lying on the surface, in (s, w) rectangles, coloured per quad.
function surface(list) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [s0, s1, w0, w1, lift, color] of list) {
    c.set(color);
    const n = Math.max(1, Math.ceil((s1 - s0) / 5));
    for (let i = 0; i < n; i++) {
      const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n;
      const P = (s, w) => { const d = dirOf(s, w), r = R + groundSW(s, w) + lift; return [d[0] * r, d[1] * r, d[2] * r, d]; };
      const A = P(a, w0), B = P(b, w0), Cc = P(a, w1), D = P(b, w1);
      for (const v of [A, Cc, B, B, Cc, D]) { pos.push(v[0], v[1], v[2]); nor.push(...v[3]); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// The home strip: mown grass in light and dark bands, white thresholds, a gold "ace" box.
function strips(scene) {
  const hw = M1.stripHalf, st = M1.home, a = M1.ace, list = [];
  for (let s = st.s0, k = 0; s < st.s1; s += 12, k++) list.push([s, Math.min(st.s1, s + 12), -hw, hw, 0.1, k % 2 ? '#c2cf78' : '#b0c065']);
  for (const e of [st.s0 + 4, st.s1 - 12]) for (let w = -hw + 1.5; w < hw - 1; w += 2.6) list.push([e, e + 8, w, w + 1.3, 0.14, '#ffffff']);
  for (let s = st.s0 + 30; s < st.s1 - 30; s += 24) list.push([s, s + 10, -0.4, 0.4, 0.14, '#ffffff']);
  list.push([a.s0, a.s0 + 1.4, -hw + 0.6, hw - 0.6, 0.16, INK.gold], [a.s1 - 1.4, a.s1, -hw + 0.6, hw - 0.6, 0.16, INK.gold]);
  for (let s = a.s0; s < a.s1; s += 8) list.push([s, s + 4.5, -hw + 0.6, -hw + 1.4, 0.16, INK.gold], [s, s + 4.5, hw - 1.4, hw - 0.6, 0.16, INK.gold]);
  const m = new THREE.Mesh(surface(list), mats.toy); m.receiveShadow = true; scene.add(m);
}

// Ploughed and ripening fields: a patchwork on the pampas around the home field.
// A field with a town on it (over a quarter of it) is left out; streets that only cross a corner cut it out of the field.
// taken(dir) says whether a town or a road stands there (decor.js).
export function fieldRoom(s0, s1, w0, w1, taken) {
  let n = 0, k = 0;
  for (let s = s0 + 5; s < s1; s += 10) for (let w = w0 + 5; w < w1; w += 10) { n++; if (taken(dirOf(s, w))) k++; }
  return k < n * 0.25;
}
function fields(scene, tex, taken = () => false) {
  const list = [[70, 165, 125, 215, '#ffffff'], [70, 165, 222, 262, '#b9e06a'], [-130, -30, 115, 190, '#e9ffb0'], [340, 420, 150, 225, '#ffd9a0'],
    [430, 520, 30, 100, '#ffffff'], [-430, -330, -70, 10, '#ffe6b0'], [-330, -240, -85, -25, '#c8ea80'], [560, 650, -120, -40, '#ffffff']];
  const pos = [], nor = [], col = [], uv = [], c = new THREE.Color();
  for (const [s0, s1, w0, w1, tint] of list) {
    if (!fieldRoom(s0, s1, w0, w1, taken)) continue;
    c.set(tex ? tint : '#e8cf5a');
    const nx = Math.ceil((s1 - s0) / 8), nz = Math.ceil((w1 - w0) / 8);
    const P = (i, j) => { const s = s0 + (s1 - s0) * i / nx, w = w0 + (w1 - w0) * j / nz, d = dirOf(s, w), r = R + groundSW(s, w) + 0.22; return { p: [d[0] * r, d[1] * r, d[2] * r], d, s, w, wet: groundSW(s, w) < WATER + 0.8 }; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const A = P(i, j), B = P(i + 1, j), C2 = P(i, j + 1), D = P(i + 1, j + 1);
      if (A.wet || D.wet || taken(A.d) || taken(B.d) || taken(C2.d) || taken(D.d)) continue;
      for (const v of [A, C2, B, B, C2, D]) { pos.push(...v.p); nor.push(...v.d); col.push(c.r, c.g, c.b); uv.push(v.w / 26, v.s / 26); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const mat = new THREE.MeshLambertMaterial({ map: tex || null, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.74) * 1.22; }'); };   // the crop picture is mustard; ripe wheat is paler
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true; scene.add(m);
}

// Dirt farm roads: smooth ribbons that follow the ground.
function roads(scene) {
  const bridges = [], pos = [], nor = [], col = [], mid = new THREE.Color('#dcc08e'), side = new THREE.Color('#c9ad72');
  for (const r of ROADS) {
    const curve = new THREE.CatmullRomCurve3(r.map(([s, w]) => new THREE.Vector3(s, 0, w)));
    const n = Math.ceil(curve.getLength() / 3), pts = curve.getSpacedPoints(n);
    const line = Object.assign(new RoadLine(pts.map(p => dirOf(p.x, p.z)), 3, meshHeightDir), { dirt: true }), deck = pts.map((p, i) => { const g = groundSW(p.x, p.z), y = line.deck(line.cum[i], g); return y > g ? y : -Infinity; });   // over a river it rises onto its bridge
    for (const b of line.spans) bridges.push([line, b]);
    const P = (s, w, y) => { const d = dirOf(s, w), rr = R + Math.max(y, groundSW(s, w)) + 0.16; return [d[0] * rr, d[1] * rr, d[2] * rr, d]; };
    const rows = pts.map((p, i) => {
      const q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)], ts = q.x - o.x, tw = q.z - o.z, l = Math.hypot(ts, tw) || 1;
      const ns = -tw / l, nw = ts / l;
      return [-3, -1.7, 1.7, 3].map(k => P(p.x + ns * k, p.z + nw * k, deck[i]));
    });
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const A = rows[i][k], B = rows[i][k + 1], Cc = rows[i + 1][k], D = rows[i + 1][k + 1], c = k === 1 ? mid : side;
      // Wind each triangle so its front faces away from the planet.
      const e1 = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]], e2 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const up = (e1[1] * e2[2] - e1[2] * e2[1]) * A[3][0] + (e1[2] * e2[0] - e1[0] * e2[2]) * A[3][1] + (e1[0] * e2[1] - e1[1] * e2[0]) * A[3][2] > 0;
      for (const v of up ? [A, Cc, B, B, Cc, D] : [A, B, Cc, B, D, Cc]) { pos.push(v[0], v[1], v[2]); nor.push(...v[3]); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true; scene.add(m);
  const over = bridgeGeometry(bridges); if (over) { const o = new THREE.Mesh(over, mats.toy); o.castShadow = o.receiveShadow = true; scene.add(o); }
}

export function barn() {
  const body = [V2(-4.5, 0), V2(4.5, 0), V2(4.5, 5), V2(0, 8.2), V2(-4.5, 5)];
  const roof = [V2(-5.3, 4.6), V2(0, 8.7), V2(5.3, 4.6), V2(5.3, 5.5), V2(0, 9.6), V2(-5.3, 5.5)];
  const door = [V2(-1.7, 0), V2(1.7, 0), V2(1.7, 3.7), V2(-1.7, 3.7)];
  const bar = a => prep(new THREE.BoxGeometry(0.3, 4.6, 0.12), '#ffffff').rotateZ(a).translate(0, 1.85, 5.08);
  const trim = [V2(-1.95, 0), V2(1.95, 0), V2(1.95, 3.95), V2(-1.95, 3.95)];
  return [slab(body, 10, INK.red, 0.18), slab(roof, 10.8, '#9e2b22', 0.15), slab(trim, 0.14, '#ffffff').translate(0, 0, 5.02), slab(door, 0.12, '#c4372a').translate(0, 0, 5.06), bar(0.78), bar(-0.78),
    slab([V2(-0.85, 5.4), V2(0.85, 5.4), V2(0.85, 6.7), V2(-0.85, 6.7)], 0.14, '#ffffff').translate(0, 0, 5.04)];
}
function windsock() {
  const g = [prep(new THREE.CylinderGeometry(0.1, 0.12, 6.6, 6).translate(0, 3.3, 0), '#eeeeee')];
  for (let k = 0; k < 4; k++) g.push(prep(new THREE.CylinderGeometry(0.55 - (k + 1) * 0.09, 0.55 - k * 0.09, 0.9, 10, 1, true).rotateZ(Math.PI / 2).translate(0.55 + k * 0.9, 6.3 - k * 0.12, 0), k % 2 ? INK.white : '#ff7a2f'));
  return g;
}

// Wooden garage: plank walls, a dark open doorway, open door leaves, a tin roof.
function garage() {
  const g = [], wood = ['#e6b072', '#d49d60', '#efbd82'];
  const body = [V2(-6, 0), V2(6, 0), V2(6, 4.6), V2(0, 7.4), V2(-6, 4.6)];
  g.push(slab(body, 10, wood[0], 0.12));
  for (let x = -5.7; x < 5.8; x += 0.62) {                      // plank seams on both gables
    const top = x < 0 ? 4.6 + (x + 6) / 6 * 2.8 : 4.6 + (6 - x) / 6 * 2.8;
    for (const z of [5.02, -5.02]) g.push(prep(new THREE.BoxGeometry(0.06, top - 0.2, 0.04).translate(x, (top - 0.2) / 2, z), '#a8743f'));
  }
  g.push(prep(new THREE.BoxGeometry(5.2, 4.1, 0.08).translate(0, 2.05, 5.05), '#3b2f28'));          // doorway
  for (const sgn of [-1, 1]) g.push(rbox(2.6, 4.1, 0.18, 0.06, wood[2]).translate(sgn * 1.3, 2.05, 0).rotateY(sgn * -1.15).translate(sgn * 2.6, 0, 5.1));   // open doors
  for (const sgn of [-1, 1]) {                                  // tin roof, two slabs
    const L = Math.hypot(6.6, 3.1);
    g.push(rbox(L, 0.26, 11.2, 0.08, sgn < 0 ? '#b9c6cf' : '#aab7c0').translate(sgn * L / 2, 0, 0).rotateZ(sgn * -Math.atan2(3.1, 6.6)).translate(0, 7.55, 0));
  }
  g.push(rbox(0.5, 0.36, 11.3, 0.1, '#93a0a9').translate(0, 7.65, 0));
  return g;
}

// The Argentine flag: three bands, sky blue and white, with the Sun of May.
function flagTexture() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 240; const g = c.getContext('2d');
  g.fillStyle = '#74acdf'; g.fillRect(0, 0, 384, 240); g.fillStyle = '#ffffff'; g.fillRect(0, 80, 384, 80);
  g.save(); g.translate(192, 120); g.fillStyle = '#f6b40e'; g.strokeStyle = '#85340a'; g.lineWidth = 1.2;
  for (let i = 0; i < 32; i++) {                                // alternating straight and wavy rays
    g.save(); g.rotate(i * Math.PI / 16); g.beginPath();
    if (i % 2) { g.moveTo(-3, 13); g.lineTo(0, 36); g.lineTo(3, 13); }
    else { g.moveTo(-3, 13); g.quadraticCurveTo(-5, 22, 0, 30); g.quadraticCurveTo(5, 22, 3, 13); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }
  g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function flag(scene, out, m4) {
  const pole = new THREE.Mesh(merge([paint(new THREE.CylinderGeometry(0.09, 0.11, 5.6, 8).translate(0, 2.8, 0), '#eeeeee'), paint(new THREE.SphereGeometry(0.2, 10, 8).translate(0, 5.7, 0), INK.gold)]), mats.toy);
  const cloth = new THREE.PlaneGeometry(4.2, 2.65, 16, 7); cloth.translate(2.1, 4.2, 0);
  const mesh = new THREE.Mesh(cloth, new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  const holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.matrix.copy(m4);
  pole.castShadow = mesh.castShadow = true; holder.add(pole, mesh); scene.add(holder);
  const base = Float32Array.from(cloth.attributes.position.array);
  out.flag = { geo: cloth, base, wave(t) {
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = base[3 * i]; p.setZ(i, Math.sin(x * 1.6 - t * 7) * 0.3 * x / 4.2); p.setY(i, base[3 * i + 1] - x * x * 0.01); }
    p.needsUpdate = true; cloth.computeVertexNormals();
  } };
}

// Pampas wind pump: a lattice tower, a many-bladed fan, a tail vane and a round water tank.
function windPump(scene, out, s, w, models = {}) {
  if (models.windpump && models.windpump_wheel) {   // kit model; the wheel hub is at (1.0, 10.1, 0) and spins about x
    const base = frameAt(s, w, null, -0.1), m = new THREE.Mesh(models.windpump.geo.clone().applyMatrix4(base), mats.prop);
    m.castShadow = m.receiveShadow = true; scene.add(m);
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false;
    holder.matrix.copy(base).multiply(new THREE.Matrix4().makeTranslation(1.0, 10.1, 0));
    const fan = new THREE.Mesh(models.windpump_wheel.geo, mats.prop); fan.castShadow = true;
    holder.add(fan); scene.add(holder); out.spin.push({ obj: fan, rate: 1.6, axis: 'x' });
    return;
  }
  const g = [], steel = '#c9d1d8';
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const top = new THREE.Vector3(sx * 0.35, 9, sz * 0.35), bot = new THREE.Vector3(sx * 1.5, 0, sz * 1.5), d = top.clone().sub(bot);
    const leg = new THREE.BoxGeometry(0.14, d.length(), 0.14).translate(0, d.length() / 2, 0);
    leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(bot.x, 0, bot.z);
    g.push(prep(leg, steel));
  }
  for (const y of [2.5, 5, 7.2]) { const k = 1.5 - (1.15 * y / 9); for (const r of [0, Math.PI / 2]) g.push(prep(new THREE.BoxGeometry(k * 2, 0.08, 0.08).rotateY(r).translate(0, y, 0), steel)); }
  g.push(paint(new THREE.CylinderGeometry(4, 4, 1.5, 24, 1, true).translate(9, 0.75, 4), '#b3bec6'), paint(new THREE.CircleGeometry(3.9, 24).rotateX(-Math.PI / 2).translate(9, 1.2, 4), '#5fb7e8'));
  g.push(prep(new THREE.BoxGeometry(2.6, 0.1, 0.1).translate(-1.3, 9.2, 0), steel), slab([V2(-3.6, 8.6), V2(-2.3, 9.2), V2(-3.6, 10.4)], 0.08, INK.red, 0.02).rotateY(Math.PI / 2));
  const m = new THREE.Mesh(merge(g.map(x => x.applyMatrix4(frameAt(s, w, null, -0.1)))), mats.toy); m.castShadow = m.receiveShadow = true; scene.add(m);
  const blades = [];
  for (let k = 0; k < 18; k++) blades.push(slab([V2(0.35, -0.12), V2(1.7, -0.22), V2(1.7, 0.22), V2(0.35, 0.12)], 0.05, k % 2 ? '#ffffff' : '#e2e7ea', 0.01).rotateY(0.35).rotateZ(k * Math.PI / 9));
  blades.push(prep(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 10).rotateX(Math.PI / 2), '#8b949a'));
  const fan = new THREE.Mesh(merge(blades), mats.toyFlat); fan.castShadow = true;
  const holder = new THREE.Group(); holder.matrixAutoUpdate = false;
  holder.matrix.copy(frameAt(s, w, null, 9.2)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.5));
  holder.add(fan); scene.add(holder); out.spin.push({ obj: fan, rate: 1.6 });
}

function props(scene, out, models = {}) {
  const r = rng(42), geos = [], kit = [];
  // Kit models (assets/models, built in Blender) where they exist, else the code-made shapes.
  const place = (name, s, w, opts) => { const m = models[name]; if (!m) return false; kit.push(at(m.geo.clone(), s, w, opts)); return true; };
  for (const [s, w] of M1.barns) {
    const yaw = (w > 0 ? Math.PI : 0) + (r() - 0.5) * 0.6;
    if (!place('barn', s, w, { yaw, lift: -0.15 })) geos.push(...barn().map(g => at(g, s, w, { yaw })));
  }
  const [gs, gw] = M1.garage;
  if (!place('garage', gs, gw, { lift: 0.1 })) geos.push(...garage().map(g => at(g, gs, gw, { lift: -0.1 })));
  geos.push(...windsock().map(g => at(g, M1.home.s1 + 18, -18)));
  for (const st of [M1.home]) for (let s = st.s0; s <= st.s1; s += 12) for (const w of [-16, 16])
    if (!(Math.abs(s - gs) < 14 && w < 0)) geos.push(at(rbox(0.3, 1.0, 0.3, 0.08, k(s) ? '#ffffff' : '#ff7a2f').translate(0, 0.5, 0), s, w));
  const m = new THREE.Mesh(merge(geos), mats.toyFlat); m.castShadow = m.receiveShadow = true; scene.add(m);
  // A windbreak of round trees behind the garage and a few around the barns, as on an estancia.
  const trees = [];
  const tree = (s, w, k) => {
    if (roadDist(s, w) < 7) return;
    const oak = models.tree_oak;
    if (oak) { const sc = 1.05 + r() * 0.3; kit.push(at(oak.geo.clone().scale(sc, sc, sc), s, w, { yaw: r() * 6, lift: -0.3 })); return; }
    const h = 3 + r() * 0.8, rad = 2.3 + r() * 0.8, canopy = shadeBottom(paint(puffBall(rad, 4, r, { spread: 0.6 }), k ? '#58b53a' : '#6cc444').translate(0, h + rad * 0.8, 0), h, h + rad * 1.8, 0.5);
    trees.push(at(merge([shadeBottom(paint(new THREE.CylinderGeometry(0.32, 0.45, h + 0.5, 7).translate(0, (h + 0.5) / 2, 0), INK.trunk), 0, h, 0.65), canopy]), s, w, { yaw: r() * 6 }));
  };
  for (let s = -130; s <= 60; s += 13 + r() * 5) tree(s, gw - 26 - r() * 5, 1);
  for (const [bs, bw] of M1.barns) for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = 14 + r() * 10; tree(bs + Math.cos(a) * d, bw + Math.sin(a) * d, i % 2); }
  if (trees.length) { const tm = new THREE.Mesh(merge(trees), mats.toy); tm.castShadow = tm.receiveShadow = true; scene.add(tm); }
  if (kit.length) { const km = new THREE.Mesh(merge(kit), mats.prop); km.castShadow = km.receiveShadow = true; scene.add(km); }
  flag(scene, out, frameAt(gs, gw, null, 8.8));
  windPump(scene, out, M1.pump[0], M1.pump[1], models);
}
const k = s => Math.round(s / 12) % 2 === 0;

// Striped hoops, set across the route so you fly straight through them.
// Hoop positions and facing directions in world space (each faces along the path between its neighbours).
export function hoopFrames() {
  return HOOPS.map((H, i) => {
    const h = M1.hoops[i], up = new THREE.Vector3(...H.up), dir = new THREE.Vector3(...H.n);
    const right = new THREE.Vector3().crossVectors(dir, up);
    return new THREE.Matrix4().makeBasis(dir, up, right).setPosition(up.clone().multiplyScalar(R + h.alt));
  });
}

// One striped hoop, standing across its own x axis: { mesh, parity } for paintRing. r: how wide the hole is (radius).
export function makeHoop(r = M1.ringR) {
  const g = new THREE.TorusGeometry(r + 0.55, 0.75, 12, 64), p = g.attributes.position, n = p.count, parity = new Uint8Array(n);
  for (let v = 0; v < n; v++) parity[v] = Math.floor((Math.atan2(p.getY(v), p.getX(v)) + Math.PI) / (Math.PI * 2) * 16 + 0.0001) % 2;
  const mesh = new THREE.Mesh(paint(g.rotateY(Math.PI / 2), INK.red), mats.glossy); mesh.castShadow = true; mesh.matrixAutoUpdate = false;
  const o = { mesh, parity, state: 'open' }; paintRing(o, 'open'); return o;
}
function hoops(scene, out) {
  const frames = hoopFrames();
  for (const [i] of M1.hoops.entries()) { const o = makeHoop(); o.base = frames[i]; o.mesh.matrix.copy(frames[i]); scene.add(o.mesh); out.rings.push(o); }
}
export function paintRing(ring, state) {
  ring.state = state;
  const col = ring.mesh.geometry.attributes.color, a = new THREE.Color(state === 'hit' ? INK.gold : state === 'miss' ? '#b7bcc2' : INK.red), b = new THREE.Color('#ffffff');
  for (let i = 0; i < col.count; i++) { const c = ring.parity[i] ? b : a; col.setXYZ(i, c.r, c.g, c.b); }
  col.needsUpdate = true;
}

export function buildWorld3d(scene, textures = {}) {
  const out = { rings: [], spin: [], flag: null };
  scene.background = null;
  scene.fog = null;
  // The sea is drawn per terrain tile (terrain.js + sea.js). These two hooks stay for main.js.
  out.seaTime = seaTime; out.setRipples = () => {};
  strips(scene); fields(scene, textures.crops, textures.taken); roads(scene); props(scene, out, textures.models); hoops(scene, out);

  out.sunDir = new THREE.Vector3(-0.42, 1, 0.62).normalize();

  const hemi = new THREE.HemisphereLight('#dceeff', '#b2ac86', 1.55);
  const light = new THREE.DirectionalLight('#fff3df', 2.5);
  light.castShadow = true;
  const sc = light.shadow.camera; sc.left = -80; sc.right = 80; sc.top = 80; sc.bottom = -80; sc.near = 5; sc.far = 900;
  light.shadow.bias = -0.0005; light.shadow.normalBias = 0.06; light.shadow.radius = 3;
  scene.add(hemi, light, light.target); out.light = light; out.hemi = hemi;
  return out;
}
