// What "Roads in the Sky" (game/trips/atl.js) puts into the world: three rows of paper lanterns across the night sea, the blue river of wind that wanders from one to the next, and the slow planes with their lit windows.
import * as THREE from 'three';
import { R, clamp, smooth, geoOfDir } from '../../sim/planet.js';
import { at } from '../../game/planeFlight.js';
import { BLOW, HIGH, LEN, PLANES, SPACE, WIDE, bed, high, place, wayAt } from '../../game/trips/atl.js';
import { merge, prep, rng } from '../toy.js';
import { mesh } from '../airfield.js';
import { frame, glows, nightAt } from '../missionStage.js';
import { PUSH, Ribbons } from '../ribbons.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]), SIDE = 27, GAP = 100, FINE = 25, INKS = ['#7fe0b4', '#ffcf6e', '#ff9d8a'];   // left road, middle, right

// ---------- The lanterns ----------
function lanterns(G) {
  const spots = []; for (const k of [-1, 0, 1]) for (let x = 60; x <= LEN; x += GAP) for (const e of [-1, 1]) { const u = place(x, k * SPACE + e * SIDE); spots.push({ k, x, u, p: at(u, high(x) - 13), color: INKS[k + 1] }); }
  const geo = merge([prep(new THREE.SphereGeometry(2.5, 14, 10).scale(1, 1.18, 1), '#ffffff'), prep(new THREE.CylinderGeometry(1, 1, 0.5, 10).translate(0, 3.02, 0), '#6a4a3a'), prep(new THREE.CylinderGeometry(1, 0.8, 0.5, 10).translate(0, -3.02, 0), '#6a4a3a')].map(g => (g.index ? g.toNonIndexed() : g)));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.2 }), balls = new THREE.InstancedMesh(geo, mat, spots.length), M = new THREE.Matrix4(), C = new THREE.Color(), halo = glows(spots.map(s => ({ p: s.p, size: 13, color: s.color, gain: 0.8, beat: (s.x / 1100) % 1 })));
  const beads = []; for (const k of [-1, 0, 1]) for (const e of [-1, 1]) for (let x = 60; x < LEN; x += FINE) { const f = ((x - 60) % GAP) / GAP; if (f > 0.01) beads.push({ p: at(place(x, k * SPACE + e * SIDE), high(x) - 13 - 9 * f * (1 - f)), size: 1.9, color: INKS[k + 1], gain: 1.1 }); }   // the string of little lights between two lanterns
  const string = glows(beads);
  spots.forEach((s, i) => { M.copy(frame(s.u, wayAt(s.x), high(s.x) - 13)); balls.setMatrixAt(i, M); balls.setColorAt(i, C.set(s.color)); }); balls.frustumCulled = false; balls.castShadow = false; G.add(balls, halo, string);
  const mid = V(place(LEN / 2)).multiplyScalar(R + HIGH * 0.75);
  return { group: balls, at: mid, far: 9000, state: () => 'open', step: (dt, t, plane) => { const [lat, lon] = geoOfDir(plane.up.x, plane.up.y, plane.up.z), n = nightAt(lat, lon); mat.emissive.set('#ffd9a0'); mat.emissiveIntensity = 0.16 + 0.5 * n; halo.set(0.25 + 0.75 * n); string.set(0.5 + 0.5 * n); } };
}

// ---------- The river of wind ----------
function river(G) {
  const r = rng(61), n = 330, list = Array.from({ length: n }, (_, i) => { const x = BLOW - 560 + (LEN + 640 - BLOW) * (i + r()) / n, w = bed(x) + (r() * 2 - 1) * WIDE * 0.92, y = high(x) + (r() * 2 - 1) * 46, rise = (high(x + 30) - high(x)) / 30, side = (bed(x + 40) - bed(x - 40)) / 80, u = place(x, w), a = V(place(x + 30, w + side * 30)).sub(V(u)).normalize().addScaledVector(V(u), rise).normalize(); return { p: at(u, y), way: [a.x, a.y, a.z], phase: r(), pace: 0.8 + r() * 0.4, length: 40 + r() * 40, half: 1.3 + r() * 1.2 }; });
  const S = new Ribbons(list, PUSH.good, { range: 170, sway: 0.8 }); G.add(S.mesh);
  return { group: S.mesh, at: V(place(LEN / 2)).multiplyScalar(R + HIGH * 0.75), far: 9000, state: () => 'open', step: (dt, t, plane, camera, m) => { S.flow += dt * 62; const [lat, lon] = geoOfDir(plane.up.x, plane.up.y, plane.up.z); S.day = 1 - 0.36 * nightAt(lat, lon); } };
}

// ---------- A slow plane, full of sleeping people ----------
// Nose along +x, about 30 m long: a fat friendly body, four propellers, a row of lit windows.
function liner(coat) {
  const flat = g => (g.index ? g.toNonIndexed() : g), body = [prep(new THREE.CapsuleGeometry(2.1, 20, 8, 18).rotateZ(Math.PI / 2), '#f7f1e2'), prep(new THREE.CapsuleGeometry(2.13, 19, 6, 18).rotateZ(Math.PI / 2).scale(1, 0.32, 1.004).translate(0, 0.2, 0), coat), prep(new THREE.ConeGeometry(1.7, 7, 14).rotateZ(Math.PI / 2).translate(-14.4, 0.5, 0), '#f7f1e2')];
  const wing = (span, root, tip, sweep, x, y, thick, color) => { const s = new THREE.Shape([new THREE.Vector2(root / 2, 0), new THREE.Vector2(tip / 2 - sweep, span), new THREE.Vector2(-tip / 2 - sweep, span), new THREE.Vector2(-root / 2, 0)]), g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 }); return [1, -1].map(e => prep(g.clone().rotateX(e * Math.PI / 2).translate(x, y + (e > 0 ? thick : 0), 0), color)); };
  body.push(...wing(16, 5, 2.4, 1.4, 1.5, -0.9, 0.42, '#efe6d2'), ...wing(6, 2.8, 1.5, 0.9, -14, 1.0, 0.26, coat));
  const fin = new THREE.Shape([new THREE.Vector2(1.6, 0), new THREE.Vector2(-0.6, 5.4), new THREE.Vector2(-2.6, 5.4), new THREE.Vector2(-2.2, 0)]); body.push(prep(new THREE.ExtrudeGeometry(fin, { depth: 0.3, bevelEnabled: false }).translate(-13.8, 1.2, -0.15), coat));
  for (const z of [-10.4, -5.6, 5.6, 10.4]) body.push(prep(new THREE.CapsuleGeometry(0.72, 2.6, 5, 10).rotateZ(Math.PI / 2).translate(2.9 - Math.abs(z) * 0.09, -0.5, z), coat), prep(new THREE.ConeGeometry(0.34, 0.8, 8).rotateZ(-Math.PI / 2).translate(5.3 - Math.abs(z) * 0.09, -0.5, z), '#d9483b'));
  const glass = []; for (const e of [-1, 1]) for (let x = -8.4; x <= 7.6; x += 1.6) glass.push(prep(new THREE.BoxGeometry(0.82, 0.86, 0.12).translate(x, 0.86, e * 1.96), '#ffe2a0')); glass.push(prep(new THREE.BoxGeometry(0.5, 0.8, 2.2).translate(11.35, 0.95, 0), '#ffe2a0'));
  return { body: merge(body.map(flat)), glass: merge(glass.map(flat)) };
}
function liners(G) {
  const kinds = ['#2f6fae', '#c0452f', '#2f7d6b'].map(liner), skin = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#4c5878', emissiveIntensity: 0.25 }), lit = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffbe5e', emissiveIntensity: 0.5 });
  const disc = new THREE.CircleGeometry(1.75, 20).rotateY(Math.PI / 2), air = new THREE.MeshBasicMaterial({ color: '#e9e4d6', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }); air.userData.ink = 0;
  const lamp = (c, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); m.material.userData.ink = 0; return m; };
  return PLANES.map((o, i) => {
    const k = kinds[i % 3], g = new THREE.Group(), all = new THREE.Group(); g.matrixAutoUpdate = false; g.add(all); all.add(mesh(k.body, skin, false), mesh(k.glass, lit, false)); for (const z of [-10.4, -5.6, 5.6, 10.4]) { const d = new THREE.Mesh(disc, air); d.position.set(5.0 - Math.abs(z) * 0.09, -0.5, z); all.add(d); }
    const red = lamp('#ff4a3a', 0.62), green = lamp('#4dff8a', 0.62), flash = lamp('#ffffff', 0.9); red.position.set(0.2, -0.6, -16.4); green.position.set(0.2, -0.6, 16.4); flash.position.set(-16.6, 6.9, 0); all.add(red, green, flash); G.add(g); const here = new THREE.Vector3();
    return { group: g, at: V(place(LEN / 2)).multiplyScalar(R + HIGH * 0.75), far: 9000, state: () => 'open', step: (dt, t, plane, camera, m) => {
      const q = m.other(o), s = smooth(0, 90, q.x) * (1 - smooth(LEN + 500, LEN + 850, q.x)); g.visible = s > 0.01 && m.part !== 2; const x = clamp(q.x, 0, LEN + 900), u = place(x, q.w), y = high(x) + 1.2 * Math.sin(t * 0.6 + i * 2); here.set(...u).multiplyScalar(R + y); if (!g.visible) return;
      g.matrix.copy(frame(u, wayAt(x), y)); g.matrixWorldNeedsUpdate = true; all.scale.setScalar(s * 1.12); all.rotation.set(0.03 * Math.sin(t * 0.5 + i), 0, Math.atan((high(x + 30) - high(x - 30)) / 60) * 0.9); const [lat, lon] = geoOfDir(...u), n = nightAt(lat, lon), b = (t * 0.9 + i * 0.37) % 1.4 < 0.12; lit.emissiveIntensity = 0.25 + 1.5 * n; flash.scale.setScalar(b ? 1.9 : 0.35); const far = clamp(here.distanceTo(camera.position) / 260, 1, 3.2); red.scale.setScalar(far); green.scale.setScalar(far); if (b) flash.scale.multiplyScalar(far);
    } };
  });
}

export function dress(m, { trip, play }) {
  trip(m, { goods: [{ what: 'crate', field: 'lon', out: 'box' }], extras: [G => lanterns(G), G => river(G), G => liners(G)] }); m.clouds = -0.45;
  let inside = false; m.on((type, d) => { if (type === 'near') { play('whoosh', 0.8, 0.7) || play('wind', 0.8, 0.7); } if (type === 'unload') play('paper', 0.7); if (type === 'papers' && d.id === 'lon') for (let i = 0; i < 3; i++) setTimeout(() => play('hoop', 0.45, 0.42), 1500 + i * 1500); });   // the big clock
  const watch = m.watch; m.watch = function (P) { const r = watch.call(this, P), on = this.share > 0.5; if (on !== inside) { inside = on; play('wind', on ? 0.6 : 0.3, on ? 1.35 : 0.8); } return r; };
}
