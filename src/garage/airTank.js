// A slice of the sky as a glass box: from the ground up to where the jet has no air for its fire any more (ROOF). The balls are the air, as thick at every height as it is in the flights (sim/reach.js), and a toy plane sits in it that can be pulled up and down.
//   const t = new AirTank(parent, { at: [x, y, z], w, h }) · t.y(h) height in metres → y in the parent's frame · t.metres(y) back · t.update(dt, h, v): where the plane is and how fast the air streams past it (m/s)
// A row of fair clouds drifts low in the box, where the clouds of the flights are: over them the racer gives up, and from the jet's height they lie far below.
//   t.storms([{ s, w, top }]) towers of thunder · t.scroll = metres flown
import * as THREE from 'three';
import { airAt, OUT } from '../sim/reach.js';
import { AIR } from '../sim/size.js';
import { Lightning, glow } from '../sim/lightning.js';
import { mesh, matte, paint } from './things.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TOP = 750 * AIR, N = 210, HS = 420 * AIR, BALL = 0.026, FAIR = [118, 285];   // FAIR: from where to where the clouds of a fair day reach (anime/clouds.js)
export const ROOF = TOP;
const soft = m => { m.userData.ink = 0.12; return m; };   // clouds have hardly any ink between their heads, or they look like stones
export const PACE = 5000;   // metres of the way that fit into the box: how fast the storms come
export class AirTank {
  constructor(parent, { at = [0, 0.6, 0], w = 1.35, h = 2.45 } = {}) {
    Object.assign(this, { w, h, x: at[0], y0: at[1], z: at[2], t: 0, run: 0, scroll: 0, mark: 0, M: new THREE.Matrix4() }); const g = this.g = new THREE.Group(); g.position.fromArray(at); parent.add(g);
    // The sky behind: darker and darker, as it is up there, in flat bands; green hills at the bottom, a ruler at the side.
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'), Hc = c.height, Y = m => Hc * (1 - this.f(m)), bands = ['#2d6fa3', '#28639a', '#23568d', '#1e4a7f', '#1a3f71', '#163563', '#122c55', '#0f2448', '#0c1d3c']; bands.forEach((b, i) => { x.fillStyle = b; x.fillRect(0, 0, 512, Y((i * 0.118 - 0.06) * TOP) + 1); });
    x.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) { const a = Math.sin(i * 91.7) * 0.5 + 0.5, b = Math.sin(i * 47.3 + 1) * 0.5 + 0.5; x.globalAlpha = 0.3 + 0.5 * a; x.beginPath(); x.arc(a * 512, b * Y(TOP * 0.80), 1.6 + b * 1.4, 0, 7); x.fill(); } x.globalAlpha = 1;
    const hill = (y, a, f, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, Hc); for (let i = 0; i <= 512; i += 8) x.lineTo(i, Y(0) - y - a * Math.sin(i * f + y)); x.lineTo(512, Hc); x.fill(); }; hill(14, 10, 0.016, '#5d9a4a'); hill(2, 7, 0.024, '#79b455');
    const tex = this.tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this.panel = mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, -0.17), matte('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 }), g, false);
    const wood = matte('#a8683a'), box = (a, b, d, px, py, pz, m = wood) => mesh(new THREE.BoxGeometry(a, b, d), m, g).position.set(px, py, pz), q = 0.055; for (const s of [-1, 1]) { box(q, h + q, 0.40, s * (w / 2 + q / 2), h / 2, 0); box(w + 2 * q, q, 0.40, 0, s > 0 ? h + q / 2 : -q / 2, 0); } box(w * 0.9, 0.05, 0.5, 0, -at[1] + 0.085, 0, matte('#7c4a2a')); for (const s of [-1, 1]) box(0.08, at[1] - 0.1, 0.10, s * w * 0.32, -at[1] / 2 + 0.03, 0);
    // The ruler on the left post.
    const r = document.createElement('canvas'); r.width = 128; r.height = 1024; const k = r.getContext('2d'); k.fillStyle = '#f7eedb'; k.fillRect(0, 0, 128, 1024); k.fillStyle = '#26323f'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = '600 38px Fredoka, sans-serif'; for (let m = 0; m <= TOP; m += 50) { const y = 1024 * (1 - this.f(m)), big = m % 250 === 0; if (!big || !m || m === TOP) k.fillRect(0, y - (big ? 4 : 2), big ? 40 : 18, big ? 8 : 4); if (big && m && m < TOP) k.fillText(`${m} m`, 64, y); }
    const rt = this.rt = new THREE.CanvasTexture(r); rt.colorSpace = THREE.SRGBColorSpace; mesh(new THREE.PlaneGeometry(0.26, h).translate(-w / 2 - q - 0.14, h / 2, 0.06), matte('#ffffff', { map: rt, emissive: '#ffffff', emissiveMap: rt, emissiveIntensity: 0.12 }), g, false); mesh(new THREE.BoxGeometry(0.28, h + 0.02, 0.03).translate(-w / 2 - q - 0.14, h / 2, 0.042), matte('#7c4a2a'), g);
    // The balls: spread evenly, and squeezed together towards the ground as the air is.
    const all = 1 - Math.exp(-TOP / HS); this.balls = Array.from({ length: N }, (_, i) => { const u = (i * 0.7548777 + 0.31) % 1, v = (i * 0.5698403 + 0.17) % 1; return { x: u, h: -HS * Math.log(1 - v * all), z: ((i * 0.37) % 1 - 0.5) * 0.14, p: i * 2.4, dy: 0 }; });
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), paint('#a6defc', { roughness: 0.35, emissive: '#7cc8f5', emissiveIntensity: 0.35 }), N); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = false; g.add(this.m);
    // Where the fire goes out: a dashed line, once somebody has found it.
    this.edge = new THREE.Group(); this.edge.visible = false; g.add(this.edge); const red = matte('#ff8a5c', { emissive: '#ff8a5c', emissiveIntensity: 0.6 }); for (let i = 0; i < 9; i++) mesh(new THREE.BoxGeometry(w / 9 * 0.6, 0.016, 0.016), red, this.edge, false).position.set((i + 0.5) / 9 * w - w / 2, this.f(OUT) * h, 0.17); this.clouds = [];
    // The clouds of a fair day: little heaps of cotton on a flat foot, behind the plane. x, size: shares of the box's width.
    const lo = this.f(FAIR[0]) * h, hi = this.f(FAIR[1]) * h, HEAP = [[-0.62, 0.30, 0.34], [-0.22, 0.46, 0.52], [0.22, 0.62, 0.58], [0.62, 0.34, 0.38], [0.02, 0.24, 0.50]]; this.fair = [0.06, 0.38, 0.63, 0.87].flatMap((u, i) => HEAP.map(([x, y, r]) => ({ u, x: x * (hi - lo) * [1, 0.7, 1.15, 0.8][i], y: lo + y * (hi - lo) * [0.95, 0.7, 1, 0.75][i], r: r * (hi - lo) * [0.8, 0.6, 0.9, 0.65][i] })));
    this.cotton = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), soft(matte('#ffffff', { emissive: '#dfe7f4', emissiveIntensity: 0.30 })), this.fair.length); this.cotton.frustumCulled = false; this.cotton.castShadow = this.cotton.receiveShadow = false; g.add(this.cotton);
  }
  f(m) { return 0.05 + 0.93 * m / TOP; }
  y(m) { return this.y0 + this.f(m) * this.h; }
  metres(y) { return clamp(((y - this.y0) / this.h - 0.05) / 0.93 * TOP, 0, TOP); }
  // Towers of thunder: s metres along the way, w metres wide, top metres high.
  storms(list) {
    for (const c of this.clouds) c.g.removeFromParent(); const ball = new THREE.SphereGeometry(1, 16, 12); this.sky = new Lightning(Math.random, list.length);   // one conductor for all of them: soft swells, one at a time (sim/lightning.js)
    this.clouds = list.map((d, q) => { const g = new THREE.Group(), hi = (this.f(d.top) - 0.05) * this.h, wide = d.w / PACE * this.w; g.position.y = 0.05 * this.h; this.g.add(g); { const n = Math.max(4, Math.round(hi / 0.13)), blob = (x, y, r, m, flat = 0.9, z = 0.05) => { const o = mesh(ball, m, g, false); o.scale.set(r, r * flat, r * 0.62); o.position.set(x, y, z); };
      // A mountain of soft round heads, as in the flight (view/trips/sf.js): a broad dark foot, shoulders, a white dome on top.
      var tone = [['#7f8dab', '#5d6b8a'], ['#b4c1d8', '#8b9ab8'], ['#eff2f8', '#c4cfe2']].map(([a, b]) => soft(matte(a, { emissive: b, emissiveIntensity: 0.2 })));
      for (let i = 0; i < n; i++) { const u = i / (n - 1), r = Math.min(0.34 * hi, wide * (0.42 - 0.12 * u + 0.05 * Math.sin(i * 2.3 + q))), y = Math.min(hi - r * 0.9, 0.02 + u * hi), m = tone[u < 0.22 ? 0 : u < 0.5 ? 1 : 2], out = wide * (0.34 - 0.16 * u); blob(0, y, r, m); blob((i % 2 ? 1 : -1) * out, y + 0.03, r * 0.72, m, 0.9, 0.09); blob((i % 2 ? -1 : 1) * out * 1.1, y - 0.02, r * 0.60, m, 0.9, 0.08); } }
      const z = new THREE.Shape(); [[0, 0.24], [0.07, 0.24], [0.03, 0.13], [0.08, 0.13], [-0.03, -0.06], [0.0, 0.08], [-0.05, 0.08]].forEach(([a, b], i) => z[i ? 'lineTo' : 'moveTo'](a, b)); const bolt = mesh(new THREE.ShapeGeometry(z), new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0, depthWrite: false }), g, false); bolt.position.set(0.02, hi * 0.35, 0.20); bolt.visible = false; return { ...d, g, bolt, tone }; });
  }
  hit(s, h) { return this.clouds.find(c => Math.abs(s - c.s) < c.w * 0.42 && h < c.top); }
  update(dt, h, v = 0, plane = 0.3, px = 0) {   // px: where the plane sits, to the side of the middle
    this.t += dt; this.run += dt * v * 0.0052; const { M, w } = this, py = this.f(h) * this.h; let i = 0;
    for (const b of this.balls) { const u = ((b.x - this.run) % 1 + 1) % 1, x = (u - 0.5) * w, y0 = Math.max(0.05, this.f(b.h)) * this.h + Math.sin(this.t * 1.1 + b.p) * 0.008, d = y0 - py, near = Math.exp(-(d * d) / 0.012) * Math.exp(-((x - px) ** 2) / (plane * plane * 0.8)), to = (d < 0 ? -1 : 1) * 0.11 * near; b.dy += (to - b.dy) * Math.min(1, dt * 14); const s = BALL * Math.min(1, u * 14, (1 - u) * 14); this.m.setMatrixAt(i++, M.makeScale(s, s, s).setPosition(x, y0 + b.dy, b.z)); } this.m.instanceMatrix.needsUpdate = true;
    i = 0; for (const b of this.fair) { const c = (((b.u - this.run * 0.45) % 1 + 1) % 1 - 0.5) * (w + 0.3), k = clamp((w / 2 - Math.abs(c)) / 0.14, 0, 1); this.cotton.setMatrixAt(i++, M.makeScale(b.r * k, b.r * 0.86 * k, b.r * 0.4 * k).setPosition(clamp(c + b.x * k, -w / 2 + b.r * k, w / 2 - b.r * k), b.y, -0.09)); } this.cotton.instanceMatrix.needsUpdate = true;
    this.sky?.step(this.t, i => (this.clouds[i].g.visible ? this.clouds[i].g.scale.x : 0));
    for (const [i, c] of this.clouds.entries()) { const x = (c.s - this.scroll) / PACE * w + px, half = 0.70 * c.w / PACE * w, a = Math.max(-w / 2, x - half), b = Math.min(w / 2, x + half), k = Math.max(0, b - a) / (2 * half); c.g.visible = k > 0.01; c.g.position.x = (a + b) / 2; c.g.scale.set(Math.max(k, 0.01), 1, 1); const f = this.sky.i === i ? glow(this.sky.age(this.t)) : 0; c.bolt.material.opacity = f; c.bolt.visible = f > 0.01; c.tone.forEach((m, j) => { m.emissiveIntensity = 0.2 + f * (0.75 - 0.2 * j); }); }
  }
  dispose() { this.tex.dispose(); this.rt.dispose(); this.m.dispose(); this.cotton.dispose(); }
}
