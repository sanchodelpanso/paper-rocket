// Shapes for the lessons that are made in code: wings cut from a section, arrows, bells. All in metres, drawn by the world's own light.
import * as THREE from 'three';
import { section } from '../sim/panels.js';

export const paint = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.05, ...o });   // glossy paint and metal
export const matte = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
export const mesh = (geo, mat, parent, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; parent?.add(m); return m; };
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);   // [radius, height], bottom to top

// ---------- The racer's wing (tools/build_plane.py, WING): [distance from the middle, front edge, back edge], x forward ----------
const WING = [[0, 1.78, -0.98], [0.45, 1.7, -0.95], [0.95, 1.5, -0.88], [1.6, 1.2, -0.75], [2.6, 0.99, -0.57], [3.5, 0.87, -0.44], [4.1, 0.79, -0.34], [4.4, 0.7, -0.24], [4.56, 0.58, -0.11], [4.63, 0.42, 0.05]];
const TAIL = [[0, -2.9, -3.98], [0.8, -2.98, -3.9], [1.35, -3.07, -3.8], [1.62, -3.2, -3.7], [1.75, -3.36, -3.6]], FIN = [[0, -2.75, -4.06], [0.6, -3, -4], [1.05, -3.22, -3.92], [1.3, -3.42, -3.84], [1.42, -3.6, -3.78]];
function curve(T, s, c) { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const p = k => T[Math.min(T.length - 1, Math.max(0, k))], a = p(i - 1), b = p(i), d = p(i + 1), e = p(i + 2), h = d[0] - b[0], u = Math.min(1, Math.max(0, (s - b[0]) / h)), m1 = i ? (d[c] - a[c]) / (d[0] - a[0]) * h : (d[c] - b[c]), m2 = i + 2 < T.length ? (e[c] - b[c]) / (e[0] - b[0]) * h : (d[c] - b[c]), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * d[c] + (u3 - u2) * m2; }
const planOf = (T, y) => s => { const le = curve(T, s, 1), te = curve(T, s, 2); return { le, chord: le - te, y: y(s) }; };
export const racerWing = planOf(WING, s => -0.42 + s * Math.tan(5 * Math.PI / 180)), racerTail = planOf(TAIL, () => 0.27), racerFin = planOf(FIN, () => 0);

// A wing from a plan and a section, cut at s0 so that you look at its inside. Frame: x downwind, y up, z from the cut to the tip, origin at the pivot
// (a point of the plan: [x forward, y]). The cut shows a wooden rib with holes and two spars inside a painted skin.
export function wingModel({ plan, shape, s0, s1, pivot, scale = 1, color = '#d93a2b', band = '#f6ecd6', cut = '#f0cf9a', spar = '#c98f52', round = 0.25 }) {
  const g = new THREE.Group(), n = 26, sec = section(shape, n), M = sec.length - 1, rows = 30, pos = [], ix = [], col = [], A = new THREE.Color(color), B = new THREE.Color(band);
  const at = (p, s, k = 1) => { const a = plan(s), xq = (pivot[0] - (a.le - 0.25 * a.chord)) * scale, y = (a.y - pivot[1]) * scale; return [xq + p[0] * a.chord * scale, y + p[1] * a.chord * scale * k, (s - s0) * scale]; };
  for (let r = 0; r <= rows; r++) { const u = r / rows, s = s0 + (s1 - s0) * (1 - (1 - u) ** 1.5), thin = r === rows ? 0.02 : Math.min(1, Math.sqrt(1 - Math.max(0, (s - (s1 - round)) / round) ** 2) + 0.02); for (let i = 0; i <= M; i++) { pos.push(...at(sec[i], s, thin)); const c = s > s1 - 1.05 && s < s1 - 0.62 ? B : A; col.push(c.r, c.g, c.b); } }
  for (let r = 0; r < rows; r++) for (let i = 0; i < M; i++) { const a = r * (M + 1) + i, b = a + M + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(ix); geo.computeVertexNormals();
  const skin = mesh(geo, paint('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }), g);
  // The cut: the skin's edge, and a rib set back a little.
  const a0 = plan(s0), c0 = a0.chord * scale, o = at([0, 0], s0), flat = (pts, holes = []) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))); return s; };
  const outer = sec.slice(0, M).map(p => [p[0] * c0 + o[0], p[1] * c0 + o[1]]), inner = inset(outer, 0.016), circle = (x, y, r) => Array.from({ length: 22 }, (_, i) => [x + Math.cos(-i / 22 * Math.PI * 2) * r, y + Math.sin(-i / 22 * Math.PI * 2) * r]);
  const edge = mesh(new THREE.ShapeGeometry(flat(outer, [inner.slice().reverse()])), paint(color, { side: THREE.DoubleSide }), g); edge.position.z = -0.002;
  const mid = u => { const x = (u - 0.25) * c0 + o[0]; let t = -9, b = 9; for (let i = 0; i < inner.length; i++) { const p = inner[i], q = inner[(i + 1) % inner.length]; if ((p[0] <= x) !== (q[0] <= x)) { const y = p[1] + (x - p[0]) / (q[0] - p[0]) * (q[1] - p[1]); t = Math.max(t, y); b = Math.min(b, y); } } return [x, (t + b) / 2, t - b]; };
  const holes = shape.flat ? [] : [0.16, 0.38, 0.5, 0.62].map(u => mid(u)).filter(h => h[2] > 0.05).map(h => circle(h[0], h[1], h[2] * 0.32));
  const rib = mesh(new THREE.ExtrudeGeometry(flat(inner, holes), { depth: 0.02, bevelEnabled: false }), matte(cut), g); rib.position.z = 0.035;
  const dark = mesh(new THREE.ShapeGeometry(flat(inner)), matte('#5b4432'), g, false); dark.position.z = 0.3;
  if (!shape.flat) for (const u of [0.27, 0.7]) { const h = mid(u); if (h[2] > 0.03) mesh(new THREE.BoxGeometry(0.035 * c0 / 2, h[2] * 0.98, 0.3), matte(spar), g).position.set(h[0], h[1], 0.155); }
  g.userData.skin = skin; return g;
}
function inset(P, d) { const n = P.length; return P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n]; let x = b[0] - a[0], y = b[1] - a[1]; const l = Math.hypot(x, y) || 1; x /= l; y /= l; return [p[0] + y * d, p[1] - x * d]; }); }   // the outline runs clockwise, so inside lies to the right

// ---------- A force you can see: a fat arrow from a point ----------
export class Arrow {
  constructor(parent, color, { r = 0.055, k = 1 } = {}) {
    this.g = new THREE.Group(); this.k = k; this.r = r; parent.add(this.g); const m = this.m = matte(color, { emissive: color, emissiveIntensity: 0.25 });
    this.shaft = mesh(new THREE.CylinderGeometry(r, r, 1, 18).translate(0, 0.5, 0), m, this.g, false); this.head = mesh(new THREE.ConeGeometry(r * 2.5, r * 5, 22).translate(0, r * 2.5, 0), m, this.g, false); this.len = 0; this.tip = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.d = new THREE.Vector3();
  }
  // from: Vector3, vector in metres
  set(from, x, y, z = 0) { const l = Math.hypot(x, y, z) * this.k, h = Math.min(this.r * 5, l * 0.5); this.len = l; this.g.visible = l > 0.05; if (!this.g.visible) return; this.d.set(x, y, z).multiplyScalar(this.k / l); this.g.position.copy(from); this.g.quaternion.setFromUnitVectors(this.up, this.d); this.shaft.scale.set(1, Math.max(0.01, l - h), 1); this.head.position.y = l - h; this.head.scale.setScalar(h / (this.r * 5)); this.tip.copy(this.d).multiplyScalar(l + 0.12).add(from); }
  show(v) { if (!v) this.g.visible = false; }
}
export function bell(r = 0.1, color = '#e0ad3c') { const g = new THREE.Group(); mesh(lathe([[0, 1.05], [0.3, 1.02], [0.46, 0.82], [0.55, 0.45], [0.72, 0.15], [1, 0], [0.94, 0.02], [0.62, 0.2], [0.42, 0.7], [0, 0.85]].map(p => [p[0] * r, p[1] * r * 1.1])), paint(color, { metalness: 0.75, roughness: 0.25, side: THREE.DoubleSide }), g); mesh(new THREE.SphereGeometry(r * 0.2, 12, 8), paint('#6d747d', { metalness: 0.6 }), g).position.y = r * 0.05; mesh(new THREE.TorusGeometry(r * 0.16, r * 0.05, 6, 14), paint('#6d747d', { metalness: 0.6 }), g).position.y = r * 1.28; return g; }
