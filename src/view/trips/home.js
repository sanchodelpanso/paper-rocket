// What "The Long Way Home" (game/trips/home.js) puts into the world: flocks of white terns on their way home, each one an arrow that points to the island; false islands, which are only the shadows of clouds;
// the cloud that stands still over Rapa Nui; and two stone giants beside the strip.
import * as THREE from 'three';
import { R, WATER, clamp, smooth } from '../../sim/planet.js';
import { space, sunDir } from '../../sim/celestial.js';
import { STAND, ahead, at, metres, toward, unit } from '../../game/planeFlight.js';
import { FALSE } from '../../game/trips/home.js';
import { EASTER } from '../../game/trips/places.js';
import { merge, prep, rng } from '../toy.js';
import { mesh } from '../airfield.js';
import { heads, raise, stand, standWith, thunderhead } from '../standing.js';

const UP = new THREE.Vector3(0, 1, 0), V = a => new THREE.Vector3(a[0], a[1], a[2]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------- A white tern ----------
// Nose along +x. The two wings are parts of their own, hinged at the body, so that they can beat. About 2 m from tip to tip, drawn larger.
function tern() {
  const flat = g => (g.index ? g.toNonIndexed() : g), white = '#ffffff';
  const body = merge([prep(new THREE.SphereGeometry(0.1, 8, 6).scale(2.6, 0.85, 1), white), prep(new THREE.SphereGeometry(0.07, 7, 5).translate(0.27, 0.03, 0), '#2b2a30'), prep(new THREE.ConeGeometry(0.022, 0.18, 5).rotateZ(-Math.PI / 2).translate(0.41, 0.02, 0), '#e0452c'),
    ...[-1, 1].map(e => prep(new THREE.ConeGeometry(0.035, 0.42, 4).rotateZ(Math.PI / 2).rotateY(e * 0.22).translate(-0.42, 0, e * 0.05), white))].map(flat));
  const wing = e => { const g = new THREE.BufferGeometry(), pos = [], col = [], W = new THREE.Color('#ffffff'), B = new THREE.Color('#3a3d48'); for (const [a, b, c, k] of [[[0.14, 0.02], [0.2, 0.46], [0, 0.46], W], [[0.14, 0.02], [0, 0.46], [-0.12, 0.02], W], [[0.2, 0.46], [0.02, 0.86], [0, 0.46], W], [[0.02, 0.86], [-0.16, 1.05], [-0.03, 0.72], B]]) for (const [x, z] of [a, b, c]) { pos.push(x, 0.02 + z * 0.05, z * e); col.push(k.r, k.g, k.b); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); return g; };
  return [body, wing(1), wing(-1)];
}
// Seven flocks in the shape of an arrow (each row a little lower than the one before it, so that one sees the arrow from behind, too), always some ahead of the plane. They fly the shortest way to the island at their own pace; one that is left behind comes back ahead, out of nothing.
const FLOCKS = 7, BIRDS = 9, PACE = 72;
function terns(G) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#c9c4ba', emissiveIntensity: 0.55 }), parts = tern().map(g => { const o = new THREE.InstancedMesh(g, mat, FLOCKS * BIRDS); o.frustumCulled = false; o.castShadow = false; G.add(o); return o; });
  const r = rng(5), flocks = Array.from({ length: FLOCKS }, (_, i) => ({ i, on: false, k: 0, wait: i * 0.35 })), M = new THREE.Matrix4(), B = new THREE.Matrix4(), W = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), goal = EASTER.at; let slot = 0;
  const birth = (f, plane) => { const u = unit([plane.p.x, plane.p.y, plane.p.z]), v = plane.v, w = unit([v.x, v.y, v.z].map((x, i, a) => x - u[i] * dot(a, u))), n = slot++ % FLOCKS, side = (n / (FLOCKS - 1) - 0.5) * 620 + (r() - 0.5) * 70, far = 300 + r() * 300;   // spread over the picture from left to right
    const a = ahead(u, w, far), h = cross(toward(a, u), a); f.at = unit(ahead(a, h, side)); f.alt = clamp(plane.alt + 8 + r() * 46, 90, 780); f.on = true; f.k = 0; f.beat = r() * 6; };
  return { group: null, at: V(FALSE[2].at).multiplyScalar(R + 400), far: 1e9, state: () => 'open', step: (dt, t, plane, camera, m) => {
    const show = m.part === 1 && m.leg >= 1 && (m.searching || m.found) && m.phase === 'air'; parts.forEach(o => { o.visible = show; }); if (!show) { flocks.forEach(f => { f.on = false; f.k = 0; }); return; }
    const u = [plane.p.x, plane.p.y, plane.p.z], v = [plane.v.x, plane.v.y, plane.v.z];
    for (const f of flocks) {
      if (!f.on) { f.wait -= dt; if (f.wait <= 0) birth(f, plane); } if (f.on) {
        const way = toward(f.at, goal); f.at = unit(ahead(f.at, way, PACE * dt)); P.set(...f.at).multiplyScalar(R + f.alt); const d = [P.x - u[0], P.y - u[1], P.z - u[2]], D = Math.hypot(...d), back = dot(d, v) < 0 && D > 130;
        f.k = clamp(f.k + (back || D > 1700 || metres(f.at, goal) < 200 ? -dt * 1.5 : dt * 1.2), 0, 1); if (f.k <= 0 && (back || D > 1700)) { f.on = false; f.wait = 0.1 + r() * 0.5; }
      }
      const s = f.on ? 9.5 * smooth(0, 1, f.k) : 0; if (f.on) { Y.set(...f.at); X.set(...toward(f.at, goal)); Z.crossVectors(X, Y).normalize(); M.makeBasis(X, Y, Z); }
      for (let i = 0; i < BIRDS; i++) { const n = f.i * BIRDS + i; if (!s) { B.makeScale(0, 0, 0); parts.forEach(o => o.setMatrixAt(n, B)); continue; } const row = Math.ceil(i / 2), e = i % 2 ? 1 : -1, beat = Math.sin(t * 5.2 + f.beat - row * 0.55), a = 0.12 + 0.52 * beat;   // the beat runs back along the line
        P.set(...f.at).multiplyScalar(R + f.alt).addScaledVector(X, -row * 19 + 1.2 * Math.sin(t * 0.7 + i)).addScaledVector(Z, e * row * 11).addScaledVector(Y, -row * 6.5 + 0.9 * Math.sin(t * 0.9 + i * 2) - 0.7 * beat); B.copy(M).scale(W3.setScalar(s)).setPosition(P); parts[0].setMatrixAt(n, B); parts[1].setMatrixAt(n, W.copy(B).multiply(T.makeRotationX(-a))); parts[2].setMatrixAt(n, W.copy(B).multiply(T.makeRotationX(a))); }
    }
    parts.forEach(o => { o.instanceMatrix.needsUpdate = true; });
  } };
}
const W3 = new THREE.Vector3(), T = new THREE.Matrix4();

// ---------- False islands ----------
// A dark patch with a pale rim on the sea, laid on the curve of the Earth, and the cloud that makes it: it stands where the sun shines from.
function patch(seed, r0) {
  const r = rng(seed), n = 72, rings = [[0, 1], [0.55, 1], [0.8, 0.9], [0.95, 0.4], [1.1, 0]], a = Array.from({ length: 5 }, () => r() * 6.28), wob = q => 1 + 0.16 * Math.sin(q * 2 + a[0]) + 0.10 * Math.sin(q * 3 + a[1]) + 0.07 * Math.sin(q * 5 + a[2]) + 0.045 * Math.sin(q * 9 + a[3]), pos = [], col = [], idx = [];
  rings.forEach(([k, o]) => { for (let i = 0; i <= n; i++) { const q = i / n * Math.PI * 2, d = r0 * k * wob(q), x = Math.cos(q) * d * 1.25, z = Math.sin(q) * d * 0.8; pos.push(x, -(x * x + z * z) / (2 * R), z); col.push(1, 1, 1, o); } });
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const p = k * (n + 1) + i, q = p + n + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const HIGH = 320, sky = [], free = FALSE.map(c => ({ c: V(c.at).multiplyScalar(R + 250), r: 260 })); let moved = false;   // sky: those clouds as the painted look draws them (view/standing.js)
function islands(G) {
  const sea = new THREE.MeshBasicMaterial({ color: '#0d2c3f', transparent: true, opacity: 0.86, vertexColors: true, depthWrite: false, side: THREE.DoubleSide }); sea.userData.ink = 0;
  const S = [0, 0, 0], frame = g => [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)].map(v => v.applyQuaternion(g.quaternion)), put = (r, g, puffs, base, x = 0, z = 0) => { const [X, Z] = frame(g); return raise(r, puffs, { at: g.position.clone().addScaledVector(X, x).addScaledVector(Z, z).normalize().toArray(), base, X: X.toArray(), Z: Z.toArray() }); };
  const list = FALSE.map((c, i) => { const g = new THREE.Group(), u = V(c.at), dark = new THREE.Mesh(patch(9 + i, c.r), sea), side = i % 2 ? 1 : -1, puffs = thunderhead(rng(21 + i * 13), { W: c.r * 0.64, H: c.r * (0.62 + 0.2 * (i % 3)), out: side, lean: [0.1, 0.1], big: false }).map(([x, y, z, q, bud]) => [x - side * c.r * 0.3, y, z, q, bud]), cloud = heads(puffs, c.r * 0.6), foot = HIGH - c.r * 0.3; dark.renderOrder = 2; g.position.copy(u).multiplyScalar(R + WATER + 2.2); g.quaternion.setFromUnitVectors(UP, u); G.add(g); g.add(dark, cloud); const was = new THREE.Vector3(1e9, 0, 0), Q = g.quaternion.clone().invert(), s = new THREE.Vector3();
    return { group: g, at: u.clone().multiplyScalar(R + 100), far: 5200, state: () => 'open', step: () => { sunDir(space.t, S); s.set(...S).applyQuaternion(Q); const el = Math.max(s.y, 0.12), k = Math.min(HIGH / el, 640); cloud.position.set(s.x * k, foot, s.z * k); if (was.distanceTo(cloud.position) > 5) { was.copy(cloud.position); sky[i] = put(rng(i), g, puffs, foot, s.x * k, s.z * k); moved = true; } } }; });   // it creeps along with the sun
  // The true one: a tall heap that never moves, over the island beside the strip.
  const u = V(ahead(EASTER.at, unit(cross(EASTER.along, EASTER.at)), 235)), g = new THREE.Group(), puffs = thunderhead(rng(34), { W: 128, H: 400, out: 1, lean: [0.1, 0.1], big: false }), tall = heads(puffs, 400); g.position.copy(u).multiplyScalar(R); g.quaternion.setFromUnitVectors(UP, u); G.add(g); tall.position.y = 200; g.add(tall); sky[FALSE.length] = put(rng(8), g, puffs, 200); free.push({ c: u.clone().multiplyScalar(R + 400), r: 1100 });   // no other cloud may hide this one: it is the sign to look for
  return [...list, { group: g, at: u.clone().multiplyScalar(R + 400), far: 9500, state: () => 'open', step: () => { if (moved) { moved = false; stand(sky.filter(Boolean), free); } } }];
}

// ---------- Two stone giants ----------
// On a rock of black lava beside the apron, looking at the plane.
function giants(G, stage) {
  const F = stage.fields.ei, K = [stage.models?.moai_a, stage.models?.moai_c], S0 = EASTER.s0 + STAND, W0 = EASTER.half + 38, r = rng(77), g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.multiplyMatrices(F.group.matrix, F.lay(S0 + 7, 0, W0)); G.add(g);
  const flat = o => (o.index ? o.toNonIndexed() : o), rock = [prep(new THREE.CylinderGeometry(10, 14, 5, 11, 1).translate(0, -2.3, 0).scale(1.25, 1, 0.72), '#4c4650'), prep(new THREE.CylinderGeometry(9.4, 10, 0.7, 11, 1).translate(0, 0.4, 0).scale(1.22, 1, 0.68), '#7ea355')]; for (let i = 0; i < 15; i++) { const a = i / 15 * 6.28 + r() * 0.3; rock.push(prep(new THREE.DodecahedronGeometry(1.1 + r() * 1.5, 0).scale(1.2, 0.75, 1).rotateY(r() * 6).translate(Math.cos(a) * 14.6, -1.1 + r() * 0.8, Math.sin(a) * 8.6), i % 3 ? '#57505a' : '#6b626a')); }
  g.add(mesh(merge(rock.map(flat)), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  K.forEach((k, i) => { if (!k) return; const o = mesh(k.geo, k.mat); o.position.set(i ? 5.6 : -4.4, 0.6, i ? 0.6 : -0.4); o.rotation.y = Math.PI + (i ? 0.16 : -0.1); g.add(o); });
  return { group: g, at: F.at, far: 3200, state: () => 'open', step: () => {} };
}

export function dress(m, { trip, play }) {
  trip(m, { extras: [G => terns(G), G => islands(G), function (G) { return giants(G, this); }] }); m.clouds = -0.4; standWith(m.view, () => [sky.filter(Boolean), free]);
  m.on(type => { if (type === 'found') play('win', 0.4, 1.25); if (type === 'fooled') play('wind', 0.45, 0.8); });
}
