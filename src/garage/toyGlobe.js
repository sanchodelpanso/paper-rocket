// Beto's globe: the game's own little planet as a toy on a wooden foot. Its coast, colours and mountains are read from the world itself (sim/planet.js), so it shows the land the player flies over.
//   const g = new Globe(parent, { r, at, lon, tilt })   lon: the meridian that looks at the visitor
//   g.place(lat, lon, up)      a point of the skin, in the globe's own frame · g.spot(v) the same in the parent's frame
//   g.route(a, b, km)          the way from a to b and on, km kilometres in all, as a thread with a bead every two kilometres; g.pull(km, good) draws the thread so far
import * as THREE from 'three';
import { coastMap, dirOfGeo, heightDir, groundRGB } from '../sim/planet.js';
import { mesh, matte, paint, lathe } from './things.js';

const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SHORT = '#f0a32b', ENOUGH = '#4fae4c';   // the line that ends before the goal, and the one that reaches it: the colours it has in the flights, too (planes.css, #route .reach)
const NC = 256, NR = 128, W = 1536, H = 768;
let kept = null;   // the picture and the heights: made once, ~0.2 s
function world() {
  if (kept) return kept; const high = new Float32Array(NC * (NR + 1)), rgb = new Float32Array(NC * (NR + 1) * 3), land = new Uint8Array(NC * (NR + 1)), o = [0, 0, 0];
  for (let j = 0, i = 0; j <= NR; j++) for (let k = 0; k < NC; k++, i++) { const d = dirOfGeo(clamp(90 - j / NR * 180, -89.9, 89.9), k / NC * 360 - 180), h = heightDir(d[0], d[1], d[2]); high[i] = Math.max(0, h) * (Math.abs(j / NR - 0.5) > 0.37 ? 0.28 : 1);   /* the ice of the poles lies flatter */ land[i] = h > 0 ? 1 : 0; if (h > 0) { groundRGB(d[0], d[1], d[2], h, 0, o, true); rgb.set(o, i * 3); } }
  // The colours of the land run on into the sea next to it, or every coast would get a pale seam.
  for (let q = 0; q < 3; q++) { const was = land.slice(); for (let j = 0; j <= NR; j++) for (let k = 0; k < NC; k++) { const i = j * NC + k; if (was[i]) continue; let n = 0, r = 0, g = 0, b = 0; for (const [a, c] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const y = j + a, m = clamp(y, 0, NR) * NC + (k + c + NC) % NC; if (was[m]) { n++; r += rgb[m * 3]; g += rgb[m * 3 + 1]; b += rgb[m * 3 + 2]; } } if (n) { rgb[i * 3] = r / n; rgb[i * 3 + 1] = g / n; rgb[i * 3 + 2] = b / n; land[i] = 1; } } }
  for (let i = 0; i < land.length; i++) if (!land[i]) rgb.set([0.42, 0.55, 0.24], i * 3);   // islands too small for this grid
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), I = x.createImageData(W, H), P = I.data, map = coastMap(), EW = 1024, EH = 512, gam = Uint8Array.from({ length: 1025 }, (_, i) => Math.round(255 * Math.min(1, 1.055 * (i / 1024) ** (1 / 2.4) - 0.055 * (i < 4 ? 0 : 1)))), S = [[94, 178, 214], [62, 146, 202], [46, 122, 184]], RIM = [250, 240, 206];
  for (let j = 0, p = 0; j < H; j++) {
    const fy = (j + 0.5) / H * EH - 0.5, y0 = clamp(Math.floor(fy), 0, EH - 2), ty = clamp(fy - y0, 0, 1), gy = (j + 0.5) / H * NR, v0 = Math.min(NR - 1, Math.floor(gy)), tv = gy - v0;
    for (let i = 0; i < W; i++, p += 4) {
      const fx = (i + 0.5) / W * EW - 0.5 + EW, x0 = Math.floor(fx), tx = fx - x0, a = x0 % EW, b = (x0 + 1) % EW, r0 = y0 * EW, r1 = r0 + EW, k = ((map[r0 + a] * (1 - tx) + map[r0 + b] * tx) * (1 - ty) + (map[r1 + a] * (1 - tx) + map[r1 + b] * tx) * ty) - 128;
      // The sea in three flat tones, lightest at the shore; a thin pale rim; then the land.
      const s = k < -7 ? 2 : k < -2.6 ? 1 : 0, sh = clamp((k + 0.9) * 2.2, 0, 1), ld = clamp((k - 0.15) * 2.4, 0, 1); let R = mix(S[s][0], RIM[0], sh), G = mix(S[s][1], RIM[1], sh), B = mix(S[s][2], RIM[2], sh);
      if (ld > 0) { const gx = (i + 0.5) / W * NC, u0 = Math.floor(gx), tu = gx - u0, A = v0 * NC, C = A + NC, q0 = (A + u0 % NC) * 3, q1 = (A + (u0 + 1) % NC) * 3, q2 = (C + u0 % NC) * 3, q3 = (C + (u0 + 1) % NC) * 3, at = n => gam[clamp((((rgb[q0 + n] * (1 - tu) + rgb[q1 + n] * tu) * (1 - tv) + (rgb[q2 + n] * (1 - tu) + rgb[q3 + n] * tu) * tv) * 1024) | 0, 0, 1024)]; R = mix(R, at(0) * 0.96, ld); G = mix(G, at(1) * 0.96, ld); B = mix(B, at(2) * 0.90, ld); }
      P[p] = R; P[p + 1] = G; P[p + 2] = B; P[p + 3] = 255;
    }
  }
  x.putImageData(I, 0, 0); return (kept = { canvas: c, high });
}
const bump = (lat, lon) => { const { high } = world(), gy = clamp((90 - lat) / 180 * NR, 0, NR - 0.001), gx = ((lon + 180) / 360 * NC + NC) % NC, j = Math.floor(gy), i = Math.floor(gx), v = gy - j, u = gx - i, at = (a, b) => high[(j + a) * NC + (i + b) % NC]; return (at(0, 0) * (1 - u) + at(0, 1) * u) * (1 - v) + (at(1, 0) * (1 - u) + at(1, 1) * u) * v; };
const RELIEF = 0.0009;   // the mountains stand out, or a planet this small would feel as smooth as an egg

export class Globe {
  constructor(parent, { r = 1.1, at = [0, 1.8, 0], lon = -95, tilt = 8 } = {}) {
    this.r = r; this.lon = lon; const g = this.g = new THREE.Group(), ball = this.ball = new THREE.Group(); g.position.fromArray(at); g.rotation.x = tilt * D; parent.add(g); g.add(ball); this.v = new THREE.Vector3();
    const { canvas } = world(), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = THREE.RepeatWrapping; this.tex = tex;
    const nu = 192, nv = 96, pos = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const la = 90 - j / nv * 180, lo = i / nu * 360 - 180, p = this.place(la, lo); pos.push(p.x, p.y, p.z); uv.push(i / nu, 1 - j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals(); this.skin = mesh(geo, matte('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.10 }), ball);
    // The foot: turned wood, a brass half ring from pole to pole.
    const wood = matte('#a8683a'), dark = matte('#7c4a2a'), brass = paint('#d9a441', { metalness: 0.5, roughness: 0.3 }), x = at[0], z = at[2], low = at[1] - r * 1.12, foot = new THREE.Group(); parent.add(foot); foot.position.set(x, 0.06, z);
    mesh(lathe([[0, 0], [0.50, 0], [0.52, 0.05], [0.46, 0.10], [0.20, 0.15], [0.11, 0.24], [0.09, low * 0.55], [0.14, low * 0.62], [0.08, low * 0.70], [0.07, low - 0.10], [0.13, low - 0.06], [0, low - 0.05]], 36), wood, foot); mesh(new THREE.TorusGeometry(0.49, 0.035, 10, 40).rotateX(Math.PI / 2).translate(0, 0.03, 0), dark, foot);
    const arc = mesh(new THREE.TorusGeometry(r * 1.10, 0.030, 10, 72, Math.PI), brass, g); arc.rotation.z = -Math.PI / 2; arc.rotation.y = Math.PI; for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.022, 0.022, r * 0.15, 10).translate(0, s * r * 1.06, 0), brass, g);
  }
  place(lat, lon, up = 0, out = new THREE.Vector3()) { const a = lat * D, b = (lon - this.lon) * D, k = this.r * (1 + bump(lat, lon) * RELIEF) + up, c = Math.cos(a) * k; return out.set(c * Math.sin(b), Math.sin(a) * k, c * Math.cos(b)); }
  spot(v, out = new THREE.Vector3()) { return out.copy(v).applyEuler(this.ball.rotation).applyEuler(this.g.rotation).add(this.g.position); }
  // A pin with a round head, or with a star.
  pin(lat, lon, color, star = false) {
    const g = new THREE.Group(), p = this.place(lat, lon); g.position.copy(p); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize()); this.ball.add(g); mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8).translate(0, 0.08, 0), paint('#f7efdc'), g, false); let head;
    if (star) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.036 : 0.084; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); head = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).translate(0, 0, -0.011), paint(color, { emissive: color, emissiveIntensity: 0.3 }), g); } else head = mesh(new THREE.SphereGeometry(0.042, 18, 14), paint(color, { emissive: color, emissiveIntensity: 0.15 }), g);
    head.position.y = 0.17; g.userData.head = head; return g;
  }
  // Along the great circle: k = 0 at a, 1 at b, and on.
  along(k, up = 0, out = new THREE.Vector3()) { const { A, B, w } = this.way, s = Math.sin(w), f = Math.sin((1 - k) * w) / s, h = Math.sin(k * w) / s; out.set(A.x * f + B.x * h, A.y * f + B.y * h, A.z * f + B.z * h).normalize(); const lat = Math.asin(clamp(out.y, -1, 1)) / D, lon = Math.atan2(out.x, out.z) / D + this.lon; return out.multiplyScalar(this.r * (1 + bump(lat, ((lon + 540) % 360) - 180) * RELIEF) + up); }
  route(a, b, km, most = 1.3) {
    const u = q => { const r = this.r, p = this.place(q[0], q[1]); return p.normalize(); }, A = u(a), B = u(b); this.way = { A, B, w: A.angleTo(B), km, most }; const N = 190, up = 0.030, raw = Array.from({ length: N + 1 }, (_, i) => this.along(i / N * most)), len = raw.map(p => p.length()), over = raw.map((_, i) => Math.max(...len.slice(Math.max(0, i - 7), i + 8))), pts = raw.map((p, i) => { const s = over.slice(Math.max(0, i - 9), i + 10); return p.setLength(s.reduce((a, b) => a + b) / s.length + up); });   /* it lies over the mountains, not in every valley */ this.pts = pts;
    const tube = r => { const pos = [], nor = [], ix = [], M = 8, t = new THREE.Vector3(), n = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Vector3(); for (let i = 0; i <= N; i++) { const p = pts[i]; t.subVectors(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)]).normalize(); n.copy(p).normalize(); s.crossVectors(t, n).normalize(); for (let j = 0; j <= M; j++) { const c = j / M * Math.PI * 2; q.copy(n).multiplyScalar(Math.cos(c)).addScaledVector(s, Math.sin(c)); pos.push(p.x + q.x * r, p.y + q.y * r, p.z + q.z * r); nor.push(q.x, q.y, q.z); if (i < N && j < M) { const e = i * (M + 1) + j, f = e + M + 1; ix.push(e, f, e + 1, e + 1, f, f + 1); } } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(ix); return geo; };
    this.thread = mesh(tube(0.017), matte(SHORT, { emissive: SHORT, emissiveIntensity: 0.35, side: THREE.DoubleSide }), this.ball); this.thread.frustumCulled = false; this.per = 8 * 6; this.N = N;
    this.beads = []; for (let i = 2; i < km; i += 2) { const o = mesh(new THREE.SphereGeometry(0.026, 14, 10), paint('#fff6e0', { emissive: '#fff6e0', emissiveIntensity: 0.1 }), this.ball, false); o.position.copy(pts[Math.round(i / km / most * N)]); o.userData.km = i; o.userData.on = false; this.beads.push(o); } this.pull(0, false);
  }
  // Draws the first km kilometres of the thread. Returns how many beads it has passed.
  pull(km, good) {
    const { way: w } = this, k = clamp(km / w.km / w.most, 0, 1); this.at = k * w.most; this.thread.geometry.setDrawRange(0, Math.round(k * this.N) * this.per); this.thread.visible = k > 0; if (this.good !== good) { this.good = good; const c = good ? ENOUGH : SHORT; this.thread.material.color.set(c); this.thread.material.emissive.set(c); }
    let n = 0; for (const b of this.beads) { const on = km >= b.userData.km; n += +on; if (on !== b.userData.on || (on && b.userData.good !== good)) { b.userData.on = on; b.userData.good = good; const c = on ? (good ? '#a8f07a' : '#ffd24a') : '#fff6e0'; b.material.color.set(c); b.material.emissive.set(c); b.material.emissiveIntensity = on ? 0.7 : 0.1; b.scale.setScalar(on ? 1.35 : 1); } } return n;
  }
  // Sets a little plane over the way at k, nose forward. up: how high above the skin · roll in radians
  ride(o, k, up, roll = 0) { const q = clamp(k / this.way.most, 0, 1) * this.N, i = Math.min(this.N - 1, Math.floor(q)), p = o.position.lerpVectors(this.pts[i], this.pts[i + 1], q - i); p.setLength(p.length() + up); const n = p.clone().normalize(), f = this.along(k + 0.02).sub(this.along(k)); f.addScaledVector(n, -f.dot(n)).normalize(); const r = new THREE.Vector3().crossVectors(f, n); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, n, r)); if (roll) o.rotateX(roll); }
  dispose() { this.tex.dispose(); }
}
