// The landing strips of the journey (game/planeFlight.js `field`), wherever they lie, and what happens beside a plane that stands there.
//   kind 'ice'    a great floe, its snow combed flat, with orange flags
//   kind 'sea'    planks on floats, with striped edges
//   kind 'earth'  a bank of beaten earth between white stones
// Every strip has an apron with a hut, somebody who waves, a windsock, a sign with its name, lamps for the night, and its name painted on the ground.
// Its colours and its hut come from the field itself: look: { a, b (two colours), wall, roof, hut: 'gable' | 'round' | 'flat' | 'thatch' | a kit model, coat, word, more: ['drums', …] }.
// TripStage draws all strips of a mission, and the goods that change hands (`goods`, see carry()).
import * as THREE from 'three';
import { R, WATER, clamp, smooth, geoOfDir, heightDir } from '../sim/planet.js';
import { mats, paint, prep, merge, slab, shadeBottom, INK, rng } from './toy.js';
import { Stage, glows, pennant, joinFlags, flutterMat, nightAt, fix, mesh, box, lanterns, sock, frame } from './missionStage.js';
import { STAND, HOME, ahead, at, besides, placeOn, topOf, unit } from '../game/planeFlight.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]), V2 = (x, y) => new THREE.Vector2(x, y), TAU = Math.PI * 2;
const M4 = () => new THREE.Matrix4(), cyl = (r0, r1, h, x, y, z, color, n = 10) => prep(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z), color);
const roof = (w, d, h, y, color) => slab([[-w / 2, 0], [w / 2, 0], [0, h]].map(([x, z]) => V2(x, z)), d, color, 0.12).translate(0, y, 0);

// Words painted on the ground or on a board.
function words(lines, { color = '#ffffff', back = null, w = 1024, h = 512, size = 200, wide = 1 } = {}) {
  const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c); c.width = w; c.height = h; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); if (back) { g.fillStyle = back; g.fillRect(0, 0, w, h); } g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px Fredoka, sans-serif`;
    lines.forEach((l, i) => { g.save(); g.translate(w / 2, h * (i + 0.5) / lines.length); g.scale(1, wide); g.fillText(l, 0, 0, w * 0.94); g.restore(); }); t.needsUpdate = true; };
  draw(); document.fonts?.load('700 100px Fredoka').then(draw).catch(() => {}); return t;
}
const flat = m => { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; return m; };

// A little wooden figure, as in the stands of the stadium: coat, head, arms (one of them waves).
export function figure(coat, hair = '#5a3a28', skin = '#f0c39c') {
  const g = new THREE.Group(), body = merge([cyl(0.3, 0.42, 1.05, 0, 0.1, 0, coat, 12), prep(new THREE.SphereGeometry(0.3, 12, 8).translate(0, 1.42, 0), skin), prep(new THREE.SphereGeometry(0.33, 12, 6, 0, TAU, 0, 1.45).rotateZ(0.12).translate(-0.03, 1.47, 0), hair), prep(new THREE.CapsuleGeometry(0.09, 0.42, 3, 6).rotateX(0.35).translate(0, 0.78, 0.44), coat)]);
  g.add(mesh(body, mats.toy)); const arm = new THREE.Group(); arm.position.set(0, 1.02, -0.34); arm.add(mesh(merge([prep(new THREE.CapsuleGeometry(0.09, 0.44, 3, 6).translate(0, 0.28, 0), coat), prep(new THREE.SphereGeometry(0.11, 8, 6).translate(0, 0.62, 0), skin)]), mats.toy)); g.add(arm); g.arm = arm; return g;
}

// Coloured smoke that shows from far off where the strip is and how the wind blows.
function signal(g, color, m) {
  const N = 22, geo = new THREE.IcosahedronGeometry(1, 2), mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 }), im = new THREE.InstancedMesh(geo, mat, N), o = new THREE.Object3D(), r = rng(8), P = Array.from({ length: N }, () => [r(), r() * TAU, 0.75 + r() * 0.5]); mat.userData.ink = 0.2; im.applyMatrix4(m); im.frustumCulled = false; g.add(im, mesh(cyl(0.22, 0.22, 0.6, 0, 0, 0, INK.redDark).applyMatrix4(m), mats.toy));
  return t => { for (let i = 0; i < N; i++) { const k = (t / 9 + i / N) % 1, [a, b, c] = P[i], h = 34 * k ** 0.8; o.position.set(k * k * 17 + Math.sin(t * 0.7 + b) * k * 1.6, 0.6 + h, Math.cos(t * 0.5 + b) * k * 2.2 + a * k); o.scale.setScalar(c * (0.3 + 3.1 * k) * (1 - smooth(0.72, 1, k))); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.instanceMatrix.needsUpdate = true; };
}

// ---------- One strip ----------
export function airfield(G, st, { models = {} } = {}) {
  const top = topOf(st), L = { a: INK.red, b: '#f6efe0', wall: INK.cream, roof: INK.red, hut: 'gable', coat: '#e2412f', word: null, more: ['drums'], ...st.look }, g = new THREE.Group(), r = rng(st.s1 * 7 + st.id.length * 131 + st.id.charCodeAt(0)); G.add(g); fix(g, frame(st.at, st.along, top));
  // Everything is laid on the curve of the Earth: s along the strip, y over its surface, w to the right, yaw as seen from above.
  const lay = (s, y = 0, w = 0, yaw = 0) => M4().makeRotationZ(-s / R).setPosition(Math.sin(s / R) * (R + top + y), Math.cos(s / R) * (R + top + y) - (R + top), w).multiply(M4().makeRotationY(yaw)), put = (geo, ...a) => geo.applyMatrix4(lay(...a));
  const world = (s, w, y) => at(placeOn(st, s, w), top + y), half = st.half, ice = st.kind === 'ice', earth = st.kind === 'earth', S0 = st.s0 + STAND, W0 = besides(st), apron = [half, half + 24], AX = [S0 - 24, S0 + 26];
  const solid = [], marks = [], comb = [], quad = (len, wide, color) => prep(new THREE.PlaneGeometry(len, wide).rotateX(-Math.PI / 2), color);
  // Strip and apron in one piece: a top laid in slices of `len` metres, so that it follows the curve of the Earth, and a skirt round it, `out` metres wide, down to down(s, w).
  // more: how far it reaches past the strip on every side; rough: how much its edge wanders.
  const body = (color, side, down, { more = 0, rough = 0, len = 14, out = 0 } = {}) => {
    const cuts = [], C = new THREE.Color(color), D = new THREE.Color(side), pos = [], nor = [], col = [], a = st.s0 - more, b = st.s1 + more, l = -half - more, m = half + more, o = apron[1] + more * 0.4, j = () => (r() - 0.5) * rough, v = (s, y, w) => V([Math.sin(s / R) * (R + top + y), Math.cos(s / R) * (R + top + y) - (R + top), w]);
    const span = (x0, x1, right) => { const n = Math.max(1, Math.ceil((x1 - x0) / len)); for (let i = 0; i <= n; i++) cuts.push([x0 + (x1 - x0) * i / n, l + j(), right + j(), i > 0]); }; span(a, AX[0] - more, m); span(AX[0] - more, AX[1] + more, o); span(AX[1] + more, b, m);
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), tri = (p, q, u, c, face) => { e1.subVectors(q, p).cross(e2.subVectors(u, p)).normalize(); if (e1.dot(face) < 0) { [q, u] = [u, q]; e1.negate(); } for (const x of [p, q, u]) { pos.push(x.x, x.y, x.z); nor.push(e1.x, e1.y, e1.z); col.push(c.r, c.g, c.b); } };
    const wall = (s0, w0, s1, w1, fs, fw) => { const face = new THREE.Vector3(fs, 0.01, fw), foot = (s, w) => v(s + fs * out, down(s + fs * out, w + fw * out), w + fw * out), A = v(s0, 0, w0), B = v(s1, 0, w1), A1 = foot(s0, w0), B1 = foot(s1, w1); tri(A, B, A1, D, face); tri(B, B1, A1, D, face); }, UP = new THREE.Vector3(0, 1, 0);
    cuts.forEach(([s, wl, wr, on], i) => { const p = cuts[i - 1]; if (on) { const A = v(p[0], 0, p[1]), B = v(p[0], 0, p[2]), E = v(s, 0, wl), F = v(s, 0, wr); tri(A, B, E, C, UP); tri(B, F, E, C, UP); wall(p[0], p[1], s, wl, 0, -1); wall(p[0], p[2], s, wr, 0, 1); } else if (p) wall(s, Math.min(p[2], wr), s, Math.max(p[2], wr), wr > p[2] ? -1 : 1, 0); });
    const f = cuts[0], z = cuts.at(-1); wall(f[0], f[1], f[0], f[2], -1, 0); wall(z[0], z[1], z[0], z[2], 1, 0);
    const g = new THREE.BufferGeometry(); for (const [k, x, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', new Array(pos.length / 3 * 2).fill(0), 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(x, n)); return g;
  };

  if (ice) {
    const under = WATER - top - 1.2; solid.push(body('#f3f8fc', '#9fcbe6', () => under, { more: 9, rough: 5, len: 16, out: 1.6 }));
    for (let w = -half + 1.4, i = 0; w < half - 0.6; w += 2.3, i++) for (let s = st.s0 + 2; s < st.s1 - 1; s += 21) if (r() < 0.86) comb.push(put(quad(20.6, 1.7, i % 2 ? '#e6f0f8' : '#fdfeff'), s + 10.3, 0.05, w));   // the tracks of the snow comb
    for (const e of [-1, 1]) for (let s = st.s0 - 4; s < st.s1 + 4; s += 9 + r() * 7) { if (e > 0 && s > AX[0] - 6 && s < AX[1] + 6) continue; const k = 0.7 + r() * 1.5; solid.push(put(prep(new THREE.DodecahedronGeometry(k, 0).scale(1.5, 0.7, 1).rotateY(r() * 6), r() < 0.35 ? '#cfe6f5' : '#ffffff'), s, 0.05, e * (half + 3 + r() * 4))); }   // the snow it pushed aside
  } else if (earth) {
    solid.push(body(L.ground || '#b9744a', L.bank || '#9c5b3a', (s, w) => { const d = placeOn(st, s, w); return heightDir(d[0], d[1], d[2]) - top - 1.4; }, { more: 2.5, len: 11, out: 5 }));
    for (let i = 0; i < 46; i++) marks.push(put(quad(14 + r() * 26, 0.7 + r() * 1.6, r() < 0.5 ? '#c98a5e' : '#a9683f'), st.s0 + 22 + r() * (st.s1 - st.s0 - 44), 0.05 + 0.003 * i % 0.05, (r() - 0.5) * half * 1.7));
    for (let s = st.s0; s <= st.s1 + 1; s += 9) for (const e of [-1, 1]) solid.push(put(prep(new THREE.DodecahedronGeometry(0.42, 0).scale(1.2, 0.8, 1), '#fffaf0'), s, 0.15, e * (half + 0.7)));
  } else {
    const W = ['#cfa06c', '#c39460', '#d8ad79', '#bb8b58'];
    for (let s = st.s0, i = 0; s < st.s1 - 0.1; s += 2.5, i++) solid.push(put(prep(new THREE.BoxGeometry(2.42, 0.3, half * 2 - (i % 3) * 0.12).translate(0, -0.15, 0), W[(r() * 4) | 0]), s + 1.25));
    const rail = (s, w, i, len = 9.9) => { solid.push(put(prep(new THREE.BoxGeometry(len, 0.42, 0.5).translate(0, 0.16, 0), i & 1 ? L.b : L.a), s, 0, w), put(prep(new THREE.CylinderGeometry(1.15, 1.15, 7.6, 10).rotateZ(Math.PI / 2).translate(0, -1.55, 0), i & 1 ? L.a : L.b), s, 0, w - Math.sign(w)), put(prep(new THREE.BoxGeometry(len - 0.3, 0.05, 1.1).translate(0, WATER + 0.16 - top, 0), '#f4fbff'), s, 0, w + Math.sign(w) * 0.8)); };
    for (let s = st.s0, i = 0; s < st.s1 - 0.1; s += 10, i++) { rail(s + 5, -half - 0.1, i); if (s + 5 < AX[0] || s + 5 > AX[1]) rail(s + 5, half + 0.1, i); }
    for (let s = AX[0], i = 0; s < AX[1] - 0.1; s += 2.5, i++) solid.push(put(prep(new THREE.BoxGeometry(2.42, 0.3, apron[1] - half - (i % 3) * 0.12).translate(0, -0.15, 0), W[(r() * 4) | 0]), s + 1.25, 0, (half + apron[1]) / 2)); for (let s = AX[0], i = 0; s < AX[1] - 0.1; s += 10, i++) rail(s + 5, apron[1] + 0.1, i);
  }
  // Paint: bars at both ends, dashes down the middle, the name.
  const ink = ice ? '#ef7a2a' : earth ? '#fff6e6' : '#ffffff';
  for (const e of [st.s0 + 8, st.s1 - 8]) for (let w = -half + 2; w < half - 1; w += 3.4) marks.push(put(quad(9, 1.6, ink), e, 0.08, w)); for (let s = st.s0 + (L.word ? (L.wordAt || 42) + 32 : 24); s < st.s1 - 20; s += 24) marks.push(put(quad(10, 0.8, ink), s, 0.08));
  marks.push(put(quad(1, 9, ink), S0 + 6, 0.08, W0)); for (const e of [-1, 1]) marks.push(put(quad(7, 0.5, ink), S0 + 2.6, 0.08, W0 + e * 4.4));   // where the plane stands

  // ---------- The apron ----------
  const HX = S0 - 9, HW = half + (half - W0 > 9.5 ? 9 : 12), lit = [], hut = new THREE.Group(); hut.applyMatrix4(lay(HX, 0, HW, L.turn ?? -0.5)); g.add(hut); const K = models[L.hut];
  if (K) { const m = mesh(K.geo, K.mat); m.scale.setScalar(L.size || 1); if (L.face) m.rotation.y = L.face; hut.add(m); }
  else {   // front: −z, toward the strip
    const w = 8.6, d = 5.6, h = 3.3, list = [];
    if (L.hut === 'round') list.push(prep(new THREE.CylinderGeometry(d * 0.52, d * 0.52, w, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.02, 0), L.roof), box(w + 0.1, 0.5, d * 1.04, 0, 0.25, 0, L.wall));
    else { list.push(box(w, h, d, 0, h / 2, 0, L.wall), box(w + 0.16, 0.42, d + 0.16, 0, 0.2, 0, L.base || L.roof)); if (L.hut === 'flat') list.push(box(w + 0.7, 0.34, d + 0.9, 0, h + 0.17, 0, L.roof), box(w * 0.5, 0.9, 0.16, 0, h + 0.8, -d / 2, L.a)); else if (L.hut === 'thatch') list.push(prep(new THREE.ConeGeometry(w * 0.76, 3.4, 9).scale(1, 1, 0.82).translate(0, h + 1.5, 0), L.roof)); else list.push(roof(d + 1.4, w + 0.9, 2.2, h, L.roof).rotateY(Math.PI / 2)); }
    const front = -d / 2 - 0.03; list.push(box(1.3, 2.3, 0.16, 1.6, 1.2, front, L.door || INK.trunk), box(1.9, 1.35, 0.1, -1.7, 1.85, front, '#fffaf0')); if (L.awning) for (let i = 0; i < 6; i++) list.push(box(w / 6, 0.12, 1.7, -w / 2 + w / 12 + i * w / 6, h - 0.35, front - 0.8, i % 2 ? L.b : L.a));
    lit.push(box(1.6, 1.05, 0.14, -1.7, 1.85, front - 0.02, '#ffe2a0')); for (const o of list) if (o.attributes.position.count > 200) shadeBottom(o, 0, 1.6, 0.82); hut.add(mesh(merge(list), mats.toy));
  }
  const room = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffab4a', emissiveIntensity: 0 }); if (lit.length) hut.add(mesh(merge(lit), room, false));
  // Things that stand about.
  const stuff = [], AW = half + 3, more = L.more; const drum = (x, z, c, y = 0) => stuff.push(put(cyl(0.62, 0.62, 1.6, 0, 0, 0, c, 12), x, y, z), put(prep(new THREE.TorusGeometry(0.63, 0.05, 4, 12).rotateX(Math.PI / 2).translate(0, 0.8, 0), INK.ink), x, y, z));
  if (more.includes('drums')) for (let i = 0; i < 7; i++) drum(S0 + 9 + (i % 5) * 1.42 + (i > 4 ? 0.7 : 0), half + 13, [L.a, '#3d8fd6', INK.gold][i % 3], i > 4 ? 1.62 : 0);
  if (more.includes('sacks')) for (let i = 0; i < 9; i++) stuff.push(put(prep(new THREE.SphereGeometry(0.72, 9, 6).scale(1.25, 0.62, 0.85), i % 3 ? '#d9b27c' : '#cfa268'), S0 + 9 + (i % 4) * 1.5 + (i > 3 ? 0.75 : 0) + (i > 6 ? 0.7 : 0), 0.4 + (i > 6 ? 1.5 : i > 3 ? 0.8 : 0), half + 12 + r() * 0.3, r()));
  if (more.includes('crates')) for (const [x, z, k] of [[9, 12, 1.5], [10.8, 12.4, 1.3], [9.8, 14, 1.2]]) stuff.push(put(merge([box(k, k, k, 0, k / 2, 0, '#c9945c'), box(k + 0.08, 0.16, k + 0.08, 0, k * 0.2, 0, INK.trunk), box(k + 0.08, 0.16, k + 0.08, 0, k * 0.8, 0, INK.trunk)]), S0 + x, 0, half + z, r()));
  if (more.includes('table')) { stuff.push(put(merge([cyl(1, 1, 0.12, 0, 0.95, 0, '#fffaf0', 14), cyl(0.09, 0.3, 0.95, 0, 0, 0, INK.trunk), cyl(0.16, 0.13, 0.26, 0.3, 1.07, 0.2, '#ffffff', 10), cyl(0.3, 0.34, 0.4, -0.3, 1.07, -0.1, L.a, 12)]), S0 + 7, 0, AW + 5.5)); for (const a of [0.4, 2.4, 4.4]) stuff.push(put(cyl(0.4, 0.34, 0.55, 0, 0, 0, L.a, 10), S0 + 7 + Math.cos(a) * 1.7, 0, AW + 5.5 + Math.sin(a) * 1.7)); for (let i = 0; i < 8; i++) stuff.push(put(prep(new THREE.ConeGeometry(2.3, 0.75, 8, 1, true, i / 8 * TAU, TAU / 8).translate(0, 3.1, 0), i % 2 ? L.b : L.a), S0 + 7, 0, AW + 5.5)); stuff.push(put(cyl(0.06, 0.06, 3.2, 0, 0, 0, INK.cream, 6), S0 + 7, 0, AW + 5.5)); }
  // The sign: the name on a board, seen by whoever stands before the plane, and flags above it.
  const SX = S0 + 1.5, SW = half + 9.5, face = -2.35; stuff.push(put(merge([box(0.24, 4.2, 0.24, -3, 2.1, 0, INK.trunk), box(0.24, 4.2, 0.24, 3, 2.1, 0, INK.trunk), box(7.2, 1.9, 0.18, 0, 3.4, 0, L.a), box(7.5, 0.2, 0.3, 0, 4.4, 0, INK.trunk)]), SX, 0, SW, face));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 1.6), new THREE.MeshLambertMaterial({ map: words([st.name], { color: '#ffffff', back: L.a, w: 1024, h: 238, size: Math.min(170, 1300 / st.name.length) }), emissive: '#ffffff', emissiveIntensity: 0.12 })); board.material.emissiveMap = board.material.map; board.applyMatrix4(lay(SX, 3.4, SW, face).multiply(M4().makeTranslation(0, 0, 0.11))); g.add(board);
  g.add(mesh(merge(solid), mats.toy)); if (stuff.length) g.add(mesh(merge(stuff), mats.toy));
  const paintM = flat(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffd9a0', emissiveIntensity: 0 })), low = mesh(merge(marks), paintM, false); g.add(low); if (comb.length) { const m = flat(new THREE.MeshLambertMaterial({ vertexColors: true })); m.polygonOffsetFactor = -1; m.userData.ink = 0; const c = mesh(merge(comb), m, false); g.add(c); }
  let sign = null; if (L.word) { sign = mesh(put(new THREE.PlaneGeometry(half * 1.7, 20).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), st.s0 + (L.wordAt || 42), 0.1, half - W0 > 20 ? -half * 0.4 : 0), flat(new THREE.MeshLambertMaterial({ map: words(L.word, { color: ink, w: 1024, h: 700, size: 230, wide: 1.5 }), transparent: true, depthWrite: false })), false); sign.receiveShadow = false; g.add(sign); }

  // Flags along both sides, bigger ones at the corners and on the hut.
  const poles = [], cloth = [], cols = L.flags || (ice ? ['#ff7a1f', '#ff7a1f'] : [L.a, L.b]); let n = 0;
  const flag = (s, w, h, len, c) => { poles.push(put(cyl(0.05, 0.07, h, 0, 0, 0, INK.trunk, 5), s, 0, w)); cloth.push(put(pennant(len, len * 0.62, c, r() * 6), s, h - len * 0.32, w, 0.5)); };
  for (let s = st.s0; s <= st.s1 + 0.1; s += (st.s1 - st.s0) / Math.round((st.s1 - st.s0) / (ice ? 23 : 46))) for (const e of [-1, 1]) if (e < 0 || s < AX[0] || s > AX[1]) flag(s, e * (half + 1.6), ice ? 2.6 : 3, ice ? 1.8 : 2, cols[n++ % 2]);
  for (const s of [st.s0 - 3, st.s1 + 3]) for (const e of [-1, 1]) flag(s, e * (half - 1), 4.6, 3.2, L.a); for (let i = 0; i < 5; i++) flag(HX - 9 + i * 6.6, apron[1] - 2.4, 6, 2.4, i % 2 ? L.b : L.a);
  g.add(mesh(merge(poles), mats.toy), mesh(joinFlags(cloth), flutterMat(0.3), false));
  const pole = new THREE.Group(); pole.add(mesh(cyl(0.08, 0.1, 7, 0, 0, 0, INK.cream, 6), mats.toy), mesh(sock(), flutterMat(0.25), false)); pole.applyMatrix4(lay(AX[1] - 3, 0, half + 5)); g.add(pole);

  // Who waits here, and lamps for the night.
  const who = figure(L.coat, L.hair, L.skin); who.applyMatrix4(lay(S0 + 4.6, 0, Math.min(W0 + 7.4, half + 3), 2.6)); g.add(who);
  const fr = [], light = [], WARM = '#ffb45a', [lat, lon] = geoOfDir(...st.at), sea = !earth;
  for (let s = st.s0 + 4, k = (st.s1 - st.s0 - 8) / Math.round((st.s1 - st.s0) / 24); s <= st.s1 - 3.9; s += k) for (const e of [-1, 1]) { const w = e * (half + 0.4); if (e > 0 && s > AX[0] && s < AX[1]) continue; fr.push(lay(s, 0, w)); light.push({ p: world(s, w, 2.4), size: 4.8, color: WARM, gain: 1.05 }, { p: world(s, w * 0.74, 0.12), size: 8, color: WARM, kind: 1, gain: 0.9 }); if (sea && !ice) light.push({ p: world(s, w + e * 2.2, WATER + 0.3 - top), size: 1.7, color: WARM, kind: 2, gain: 1.1 }); }
  for (let w = -half + 2; w < half - 1; w += 2.8) light.push({ p: world(st.s0 - 0.4, w, 0.5), size: 2.1, color: '#5dff8a', gain: 1.1 }, { p: world(st.s1 + 0.4, w, 0.5), size: 2.1, color: '#ff5a44', gain: 1.1 });
  light.push({ p: world(S0 + 5, half + 6, 5), size: 6.5, color: '#ffd9a0', gain: 0.9 }, { p: world(S0 + 3, half - 1, 0.13), size: 15, color: '#ffd09a', kind: 1, gain: 1 }, { p: world(HX, HW - 4, 0.13), size: 9, color: '#ffbf6a', kind: 1, gain: 0.8 });
  const smoke = L.signal ? signal(g, L.signal, lay(S0 + 20, 0, apron[1] - 4)) : null;
  const setBalls = lanterns(g, fr, 2.4), glow = glows(light); G.add(glow);
  return { group: g, at: V(at(st.at, 10)), far: 5200, state: () => 'open', field: st, lay, world, near: false,
    step(dt, t, plane, camera, m, d) {
      const night = nightAt(lat, lon); glow.set(d < 5100 ? night : 0); setBalls(night); room.emissiveIntensity = 0.12 + 1.9 * night; paintM.emissiveIntensity = 0.3 * night; board.material.emissiveIntensity = 0.12 + 0.35 * night; if (sign) { sign.material.emissive.set(ink); sign.material.emissiveIntensity = 0.25 * night; }
      const here = m.phase === 'air' || !m.stay ? 1 : 0.35; who.arm.rotation.x = -0.45 + Math.sin(t * 7) * 0.42 * here; who.position.y = Math.abs(Math.sin(t * 3.5)) * 0.12 * here + Math.cos((S0 + 4.6) / R) * (R + top) - (R + top); pole.children[1].rotation.y = Math.sin(t * 0.3) * 0.2; low.visible = d < 2600; smoke?.(t);
    } };
}

// ---------- What changes hands ----------
// Things that hop from the plane to the ground and back. m.<key> is when it happened (seconds of the mission's clock, null = not yet).
//   { what: 'crate' | 'cloth' | …, out: key (it comes out of the plane), in: key (it goes in), at: [ahead, right] of where the plane stands, field }
const GOODS = {
  crate(o) {   // the box for Alma: opened, tea, caramel and letters float up
    const wood = '#d39a5e', body = merge([box(1.5, 0.12, 1.1, 0, 0.06, 0, wood), ...[-1, 1].flatMap(e => [box(1.5, 0.95, 0.1, 0, 0.5, e * 0.5, wood), box(0.1, 0.95, 1, e * 0.7, 0.5, 0, wood), box(1.56, 0.14, 0.14, 0, 0.88, e * 0.52, INK.trunk), box(1.56, 0.14, 0.14, 0, 0.12, e * 0.52, INK.trunk)]), box(0.5, 0.34, 0.03, 0, 0.5, -0.565, INK.red)]), lid = new THREE.Group(); lid.position.set(0, 0.98, 0.55); lid.add(mesh(merge([box(1.56, 0.1, 1.16, 0, 0.05, -0.55, wood), box(1.6, 0.05, 0.16, 0, 0.11, -0.3, INK.trunk), box(1.6, 0.05, 0.16, 0, 0.11, -0.8, INK.trunk)]), mats.toy)); o.add(mesh(body, mats.toy), lid);
    const inside = [merge([cyl(0.26, 0.26, 0.5, 0, -0.25, 0, '#2f8f5b', 12), cyl(0.2, 0.2, 0.08, 0, 0.25, 0, INK.gold, 12), box(0.3, 0.2, 0.02, 0, 0, -0.26, '#fff6e6')]), merge([cyl(0.24, 0.27, 0.4, 0, -0.2, 0, '#b86a2c', 12), cyl(0.25, 0.25, 0.1, 0, 0.2, 0, '#fff6e6', 12)]), merge([-0.16, 0, 0.16].map((x, i) => prep(new THREE.BoxGeometry(0.52, 0.34, 0.03).rotateZ(x * 1.6).translate(x, i * 0.05, i * 0.05), ['#fffaf0', '#f7e9cf', '#fffaf0'][i])).concat([prep(new THREE.BoxGeometry(0.1, 0.1, 0.03).translate(0.02, 0.05, -0.03), INK.red)]))].map(x => { const k = mesh(x, mats.toy); o.add(k); return k; });
    return k => { const e = smooth(0.9, 1.5, k); lid.rotation.x = 1.9 * e; inside.forEach((m, i) => { const u = smooth(1.25 + i * 0.3, 2.1 + i * 0.3, k), s = 1 + 0.5 * u; m.visible = k > 0.8; m.position.set((i - 1) * (0.42 + 0.55 * u), 0.5 + 1.35 * u + Math.sin(k * 2 + i * 2) * 0.09 * u, 0); m.rotation.y = Math.sin(k * 1.3 + i) * 0.5; m.scale.setScalar(s); }); };
  },
  cloth(o) { o.add(mesh(merge([prep(new THREE.CylinderGeometry(0.42, 0.42, 3.4, 14).rotateZ(Math.PI / 2).translate(0, 0.42, 0), '#2456a8'), prep(new THREE.CylinderGeometry(0.435, 0.435, 1.1, 14).rotateZ(Math.PI / 2).translate(0, 0.42, 0), '#f2b632'), ...[-1.2, 1.2].map(x => prep(new THREE.TorusGeometry(0.44, 0.06, 5, 14).rotateY(Math.PI / 2).translate(x, 0.42, 0), INK.trunk))]), mats.toy)); return () => {}; },
};
export const addGoods = more => Object.assign(GOODS, more);
export { box, cyl, mesh };

export class TripStage extends Stage {
  constructor(o) { super({ goods: [], extras: [], ...o }); }
  make(G) {
    this.fields = {}; for (const st of this.strips) if (st !== HOME) { const f = airfield(G, st, this); this.fields[st.id] = f; this.items.push(f); }
    for (const x of this.goods) this.items.push(this.carry(G, x)); for (const f of this.extras) this.items.push(...[f.call(this, G)].flat().filter(Boolean));
  }
  carry(G, x) {
    const F = this.fields[x.field], st = F.field, o = new THREE.Group(), play = (...a) => this.sound?.()?.play(...a), S0 = st.s0 + STAND, W0 = besides(st), base = F.group.matrix, P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = M4(); G.add(o); o.matrixAutoUpdate = false;
    const pose = GOODS[x.what](o), hatch = [S0 - 0.4, 0.7, W0 + 0.9], spot = x.at ? [S0 + x.at[0], 0, W0 + x.at[1]] : [S0 + 1.6, 0, W0 + 5.2], from = x.in && !x.out ? (x.from ? [S0 + x.from[0], 0, W0 + x.from[1]] : [S0 + 6, 0, W0 + 7]) : hatch, to = x.in && !x.out ? hatch : spot;
    let landed = false;
    return { group: o, at: F.at, far: 700, state: () => 'open',
      step: (dt, t, plane, camera, m) => {
        const t0 = m[x.out || x.in], k = t0 == null ? -1 : m.t - t0, u = clamp(k / 0.95, 0, 1); o.visible = x.in && !x.out ? k >= 0 ? u < 1 : m.stay != null && (!x.show || m[x.show] != null) : k >= 0 && m.strip === st && !(x.gone && m[x.gone] != null && m.t - m[x.gone] > 0.4); if (!o.visible) { landed = false; return; }
        const e = u * u * (3 - 2 * u), [a, b, c] = [0, 1, 2].map(i => from[i] + (to[i] - from[i]) * e), hop = Math.sin(u * Math.PI) * (x.in ? 2.2 : 1.5), small = x.in && !x.out ? 1 - 0.5 * smooth(0.6, 1, u) : 0.5 + 0.5 * smooth(0, 0.35, u); M.multiplyMatrices(base, F.lay(a, b + hop, c, x.yaw ?? 0.5)); M.decompose(P, Q, S); o.matrix.compose(P, Q, S.setScalar(small * (x.size || 1))); o.matrixWorldNeedsUpdate = true;
        if (u >= 1 && !landed && x.out) { landed = true; play('touchdown', 0.3, 1.5); } pose(Math.max(0, k), dt, t, m);
      } };
  }
}
