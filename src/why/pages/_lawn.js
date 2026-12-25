// Things on the lawn that the first flight pages share (coast, fins, maxq): a launch stand for the toy rocket, a haystack that catches what falls down,
// straw that flies, small parachutes, the ride of camera and stage up into the sky. Metres, made in code, origin on the grass.
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { lathe, matte, mesh, paint } from '../../garage/things.js';
import { Trail } from '../lines.js';
import { metals } from '../props.js';
import { clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const PI = Math.PI, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
// The storm clouds of Mission 4 hang right over the lawn. They are out of the way while a page flies there, and back before the camera goes home (call it on arrival).
export function clearSky(L) { const s = L.G.game.storm, end = L.finishUp; if (!s?.visible) return; s.visible = false; L.finishUp = () => { s.visible = true; end.call(L); }; }
// What is said at the moment: a hint that has nothing to add returns this, or the words would go away.
export const still = L => L.cap.querySelector('p').dataset.t || '';
// The key in a hint (`Press the yellow button${orSpace}.`); a phone has no space bar.
export const orSpace = matchMedia('(pointer: coarse)').matches ? '' : ', or the space bar';
// A view that keeps the camera nearer than `most` metres, however little room the words leave: behind that stand the trees, and things get too small.
export const near = (L, v, most = 34) => { const [l, r, t, b] = L.rig.free, T = Math.tan((v.fov ?? 38) * PI / 360) * 2 * most; v.h = Math.min(v.h, T * Math.max(0.3, 1 - t - b)); v.w = Math.min(v.w, T * L.rig.aspect * Math.max(0.3, 1 - l - r)); return v; };
// On a low, wide screen the answer covers the middle of the picture: then the thing (its middle x, y and its height h) stands to the right of the words. v: the view for all other screens.
export const covered = L => innerHeight <= 500 && L.root.classList.contains('end') && !L.cap.hidden, beside = (L, x, y, h, v) => {
  if (!covered(L)) return v; const [l, r, t, b] = L.rig.free, H = h / 0.62, s = (0.385 - (l - r) / 2) * H * L.rig.aspect, az = (v.az || 0) * PI / 180; return { ...v, at: [x - s * Math.cos(az), y + ((b - t) / 2 - 0.07) * H, v.at[2] + s * Math.sin(az)], w: 0.1, h: H * Math.max(0.3, 1 - t - b) };
};
// The camera and the stage together. The stage climbs along with what flies (L.G.lift), so all that stands still in the world hangs in `land`, which sinks by the same height;
// high: meshes of L.fx that live in the world's heights, too. ease(v, k): toward the view v. to(h, sec, v): a ride to height h and view v (or a function that gives it); a newer ride takes over.
export class Ride {
  constructor(L, land, view) { Object.assign(this, { L, land, view, H: 0, high: [], mine: null }); }
  get busy() { return !!this.mine; } stop() { this.mine = null; }
  lift(h) { const H = this.H = Math.max(0, h), G = this.L.G; G.lift(H); G.heaven(smooth(520 * AIR, 1000 * AIR, H)); this.land.position.y = -H; for (const m of this.high) m.position.y = -H; }
  ease(v, k) { const w = this.view; for (const n of ['w', 'h', 'az', 'el', 'fov']) w[n] += (v[n] - w[n]) * k; for (let i = 0; i < 3; i++) w.at[i] += (v.at[i] - w.at[i]) * k; }
  to(h, sec, v) { const my = this.mine = {}, w = this.view, a = this.H, from = { ...w, at: [...w.at] }, goal = typeof v === 'function' ? v : () => v; return this.L.tween(sec, k => { if (this.mine !== my) return; const e = k * k * k * (k * (k * 6 - 15) + 10), q = goal(); if (h !== a) this.lift(a + (h - a) * e); for (const n of ['w', 'h', 'az', 'el', 'fov']) w[n] = from[n] + (q[n] - from[n]) * e; for (let i = 0; i < 3; i++) w.at[i] = from.at[i] + (q.at[i] - from.at[i]) * e; }).then(() => { if (this.mine !== my) return false; this.mine = null; return true; }); }
}
export const DECK = 0.86, STANDS = DECK + 1.68;   // how high the toy rocket's bell stands over the grass, and its middle (props.js, toyRocket)

// A small launch stand: a drum with an iron cone that turns the fire aside, and four posts under the fins. r: the drum, post: how far out the posts stand, top: how high (the toy rocket's, if nothing is said).
export function stand({ r = 1.62, post = 0.76, top = STANDS - 1.4 } = {}) {
  const g = new THREE.Group(), { iron, gold } = metals(), white = paint('#f6f1e4'), red = paint('#d93a2b');
  mesh(lathe([[0, -0.3], [r, -0.3], [r, 0.16], [r - 0.08, 0.25], [0, 0.25]], 44), white, g); mesh(new THREE.TorusGeometry(r, 0.075, 10, 52).rotateX(PI / 2), red, g).position.y = 0.1; mesh(lathe([[0, 0.66], [0.07, 0.62], [0.2, 0.44], [0.48, 0.3], [0.86, 0.25]], 32), iron, g);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, p = new THREE.Group(); p.position.set(Math.cos(a) * post, 0, Math.sin(a) * post); p.rotation.y = -a; g.add(p); mesh(new THREE.CylinderGeometry(0.055, 0.075, top - 0.2, 12).translate(0, (top + 0.2) / 2, 0), red, p); mesh(new THREE.CylinderGeometry(0.1, 0.07, 0.09, 14), gold, p).position.y = top; }
  return g;
}

// A haystack: a loaf of straw, painted with strokes. plop(v): something falls in, it sinks and springs back.
const strawMap = () => {
  const c = document.createElement('canvas'), N = c.width = c.height = 512, g = c.getContext('2d'), C = ['#f8e09a', '#f1cd66', '#e6b94c', '#d9a63d', '#c48f30', '#fbeab4']; g.fillStyle = '#e4b549'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let i = 0; i < 2600; i++) { const x = rnd(i) * N, y = rnd(i + 5000) * N, l = 26 + rnd(i + 9000) * 62, a = (rnd(i + 13000) - 0.5) * 0.7; g.strokeStyle = C[Math.floor(rnd(i + 17000) * 6)]; g.lineWidth = 1.6 + rnd(i + 21000) * 3.4; g.globalAlpha = 0.85; for (const o of [0, x < 60 ? N : -N]) { g.beginPath(); g.moveTo(x + o, y); g.lineTo(x + o + Math.sin(a) * l, y + Math.cos(a) * l); g.stroke(); } }
  g.globalAlpha = 1; const G = g.createLinearGradient(0, N, 0, 0); G.addColorStop(0, 'rgba(120, 70, 10, .5)'); G.addColorStop(0.22, 'rgba(150, 90, 20, .12)'); G.addColorStop(0.7, 'rgba(255, 240, 190, 0)'); G.addColorStop(1, 'rgba(255, 244, 200, .35)'); g.fillStyle = G; g.fillRect(0, 0, N, N);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(4, 1); t.anisotropy = 4; return t;
};
export class Hay {
  constructor(parent, { r = 2.5, h = 3, x = 0, y = 0, z = 0 } = {}) {
    const g = this.g = new THREE.Group(), b = this.b = new THREE.Group(); g.position.set(x, y, z); g.add(b); parent.add(g); this.r = r; this.h = h; this.k = this.v = 0; const prof = [[0.94, -0.06], [1.02, 0.06], [1.05, 0.2], [1.0, 0.4], [0.87, 0.6], [0.67, 0.78], [0.43, 0.92], [0.2, 0.985], [0, 1]], body = lathe(prof.map(p => [p[0] * r, p[1] * h]), 48), P = body.attributes.position;
    for (let i = 0; i < P.count; i++) { const X = P.getX(i), Z = P.getZ(i), a = Math.atan2(Z, X), k = 1 + 0.045 * Math.sin(3 * a + 1) + 0.03 * Math.sin(5 * a + 4); P.setXYZ(i, X * k, P.getY(i) * (1 + 0.02 * Math.sin(2 * a)), Z * k); } mesh(body, matte('#ffffff', { map: this.map = strawMap() }), b);
    const at = u => { let k = 1; while (k < prof.length - 1 && prof[k][1] < u) k++; const [c, d] = [prof[k - 1], prof[k]], t = (u - c[1]) / (d[1] - c[1]); return [c[0] + (d[0] - c[0]) * t, Math.atan2((c[0] - d[0]) * r, (d[1] - c[1]) * h)]; }, n = 120, I = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 4, 1).translate(0, 0.42, 0), matte('#f0cc68'), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const low = i < 60, u = low ? rnd(i) * 0.1 : 0.1 + 0.85 * rnd(i) ** 0.8, a = i * 2.39996, [w, lean] = at(u), out = low ? 0.3 + rnd(i + 9) * 0.8 : 0.06 + rnd(i + 9) * 0.14; q.setFromEuler(e.set(0, -a + (rnd(i + 4) - 0.5) * 0.9, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), lean + PI - out)); M.compose(V(Math.cos(a) * w * r, u * h, Math.sin(a) * w * r), q, V(0.026, 0.4 + rnd(i + 5) * 0.5, 0.026)); I.setMatrixAt(i, M); I.setColorAt(i, c.set(['#fbe6a4', '#f5d478', '#ecc25a'][i % 3])); }
    I.castShadow = false; I.receiveShadow = true; I.frustumCulled = false; b.add(I);
  }
  plop(v = 6) { this.v -= v; }
  update(dt) { const n = Math.max(1, Math.ceil(dt / 0.012)), s = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * 150 - this.v * 7.5) * s; this.k = Math.max(-0.5, this.k + this.v * s); } const y = 1 + this.k; this.b.scale.set(1 / Math.sqrt(y), y, 1 / Math.sqrt(y)); }
}

// A small board with a word or a number on it, on both sides. w: how wide (metres).
export function sign(text, { w = 1.7, color = '#d93a2b', back = '#fff6e0' } = {}) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 256, 128); g.fillStyle = back; g.beginPath(); g.roundRect(11, 11, 234, 106, 18); g.fill(); g.fillStyle = '#26323f'; let px = 76; do g.font = `600 ${px--}px Fredoka, system-ui, sans-serif`; while (g.measureText(text).width > 206); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 69);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const o = new THREE.Group(), geo = new THREE.PlaneGeometry(w, w / 2), m = matte('#ffffff', { map: t }); mesh(new THREE.BoxGeometry(w + 0.02, w / 2 + 0.02, 0.06), matte(color), o); mesh(geo, m, o, false).position.z = 0.035; const b = mesh(geo, m, o, false); b.position.z = -0.035; b.rotation.y = PI; return o;
}

// A measuring rope into the sky, with a small flag every ten metres and a board every hundred (or every `big`), counted from y0. It hangs in `land`; sink(H) when the stage stands H higher.
export class Rope {
  constructor(fx, land, { every = 10, big = 100, most = 1000, y0 = 0, colors = ['#e2402f', '#fff4de'] } = {}) {
    this.y0 = y0; this.t = fx.add(new Trail(fx, { color: '#fff6e0', w: 0.03, px: 1.2, max: 40, alpha: 0.95 })); this.every = every; this.big = big; this.n = Math.floor(most / every); const s = new THREE.Shape(); s.moveTo(0, 0.3); s.lineTo(-0.95, 0); s.lineTo(0, -0.3); s.closePath(); this.f = new THREE.InstancedMesh(new THREE.ShapeGeometry(s), matte('#ffffff', { side: THREE.DoubleSide }), this.n); this.f.frustumCulled = false; this.f.castShadow = false; const c = new THREE.Color(); for (let i = 0; i < this.n; i++) this.f.setColorAt(i, c.set(colors[i % 2])); this.f.count = 0; land.add(this.f); this.land = land; this.signs = []; this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.p = V(); this.top = 0; this.H = 0; this.fall = null; this.v = 0;
  }
  // From the foot to the balloon's string: x(y) bends over gently, like a rope with a little wind on it.
  at(y, out = this.p) { const k = clamp(y / (this.top + this.y0), 0, 1); return out.set(this.x0 + (this.x1 - this.x0) * k + Math.sin(k * 7) * 0.2 * (1 - k), y, this.z0 * (1 - k)); }
  set(top, x0, x1, z0 = -0.6) { this.top = top; this.x0 = x0; this.x1 = x1; this.z0 = z0; this.fall = null; this.v = 0; this.seen = false; this.t.set(Array.from({ length: 34 }, (_, i) => { const p = this.at((top + this.y0) * (i / 33) ** 1.7); return [p.x, p.y, p.z]; })); this.t.alpha = 0.95; this.f.count = Math.min(this.n, Math.floor((top - 1) / this.every)); for (const s of this.signs) this.land.remove(s); this.signs = []; for (let h = this.big; h < top - 2; h += this.big) { const s = sign(`${h} m`); this.at(h + this.y0, s.position); s.position.x -= 1.05; this.land.add(s); this.signs.push(s); } this.show(true); }
  show(on) { this.f.visible = this.t.mesh.visible = on; for (const s of this.signs) s.visible = on; }
  drop() { this.fall = 0; }   // the balloon is gone: the rope comes down
  sink(H) { this.H = H; this.t.mesh.position.y = -H - (this.fall || 0); }
  update(dt, t) {
    if (this.fall !== null) { this.v += 9.8 * dt; this.fall += this.v * dt; if (this.fall > this.top + 20) { this.show(false); this.fall = null; this.f.count = 0; } } const d = this.fall || 0; this.t.mesh.position.y = -this.H - d; if (!this.f.visible) return;
    for (let i = 0; i < this.f.count; i++) { const y = (i + 1) * this.every + this.y0; if (Math.abs(y - this.H - 8) > 60 && this.seen) continue; const p = this.at(y); this.R.makeRotationY(0.35 * Math.sin(t * 3.1 + i * 1.7)); this.M.makeTranslation(p.x, y - d, p.z).multiply(this.R); this.f.setMatrixAt(i, this.M); } this.seen = true; this.f.instanceMatrix.needsUpdate = true; if (d) for (const s of this.signs) s.position.y -= this.v * dt;
  }
}

// Bits of straw that are thrown up and flutter down. off: what is taken from their height (a stage that climbs).
export class Straw {
  constructor(fx, max = 220) { this.g = fx.add(new Grains(fx, { max, stretch: 0.03, px: 1.4, order: 4, shine: 0, soft: 0.25 })); this.p = []; this.max = max; this.off = 0; }
  burst(x, y, z, n = 60, up = 7, wide = 4) { const C = [[0.96, 0.80, 0.40], [0.90, 0.70, 0.30], [0.98, 0.87, 0.55]]; for (let i = 0; i < n && this.p.length < this.max; i++) { const a = Math.random() * TAU, u = Math.random() * wide; this.p.push({ x: x + Math.cos(a) * 0.6, y, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * u, vz: Math.sin(a) * u, vy: up * (0.3 + 0.8 * Math.random()), a: Math.random() * TAU, w: (Math.random() - 0.5) * 9, t: 0, l: 1.7 + Math.random() * 1.5, r: 0.03 + Math.random() * 0.035, c: C[i % 3] }); } }
  update(dt) { let n = 0; for (const p of this.p) { p.t += dt; const k = Math.exp(-dt * 1.9); p.vx *= k; p.vz *= k; p.vy = p.vy * k - 6.5 * dt; if (p.y > 0.05 || p.vy > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; } else p.vx = p.vz = p.vy = 0; if (p.t < p.l) this.g.set(n++, p.x, p.y - this.off, p.z, p.r, Math.cos(p.a) * 7, Math.sin(p.a) * 7, 0, ...p.c, Math.min(1, (p.l - p.t) * 2.5), 0); } this.p = this.p.filter(p => p.t < p.l); this.g.count = n; this.g.sync(); }
}

// A small parachute of twelve gores, open: origin where its strings meet, the cloth above. pop(): it comes out and fills. swing by the page.
export class Chute {
  constructor(parent, { r = 1.7, up = 2.9, colors = ['#e2402f', '#fff4de'] } = {}) {
    const g = this.g = new THREE.Group(), c = this.c = new THREE.Group(); parent.add(g); g.add(c); c.position.y = up; const N = 12, M = 7, P = [], K = [], ix = [], cs = colors.map(x => new THREE.Color(x)); let v = 0;
    for (let i = 0; i < N; i++) for (let k = 0; k <= M; k++) for (let j = 0; j < 3; j++) { const e = k / M * 1.42, a = (i + j / 2) / N * TAU, puff = 1 + 0.05 * Math.sin(j / 2 * PI) * Math.sin(e), y = Math.cos(e) * r * 0.86 - r * 0.42 - (j === 1 ? 0 : 0.03), w = Math.sin(e) * r * puff; P.push(Math.cos(a) * w, y, Math.sin(a) * w); const q = cs[k === M ? 0 : i % 2]; K.push(q.r, q.g, q.b); if (k < M && j < 2) { const b = v; ix.push(b, b + 1, b + 3, b + 1, b + 4, b + 3); } v++; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); geo.setIndex(ix); geo.computeVertexNormals(); mesh(geo, matte('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), c); const rope = matte('#fff4de'), low = Math.cos(1.42) * r * 0.86 - r * 0.42 + up, w = Math.sin(1.42) * r;
    this.lines = Array.from({ length: N / 2 }, (_, i) => { const a = (i * 2) / N * TAU, d = V(Math.cos(a) * w, low, Math.sin(a) * w), l = d.length(), m = mesh(new THREE.CylinderGeometry(0.014, 0.014, l, 5).translate(0, l / 2, 0), rope, g, false); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; }); this.k = 0; this.on = false; g.visible = false; this.t = 0;
  }
  pop() { this.on = true; this.k = this.t = 0; this.v = 0; this.g.visible = true; } stow() { this.on = false; this.g.visible = false; }
  update(dt) { if (!this.on) return; this.t += dt; const n = Math.max(1, Math.ceil(dt / 0.012)), s = dt / n; for (let i = 0; i < n; i++) { this.v += ((1 - this.k) * 90 - this.v * 9) * s; this.k += this.v * s; } const k = Math.max(0.06, this.k); this.g.scale.set(k, 0.55 + 0.45 * Math.min(1, this.t * 5), k); this.c.scale.y = 1 + 0.05 * Math.sin(this.t * 3.1); }
}
