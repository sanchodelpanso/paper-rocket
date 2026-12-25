// The parts tray: a toy train on a narrow track that runs round the pad. One flat wagon per kind of part, with a wooden name board and the
// real parts standing on it. It rolls sideways under the finger, runs on a little and settles with one wagon in the middle.
import * as THREE from 'three';
import { GROUPS } from '../sim/workshop.js';
import { NAME } from './words.js';
import { t as tongue } from '../story/lang.js';
import { makeItem, grip, spread } from './pieces.js';

export const RT = 21, PLANKS = 0.95;   // radius of the track round the pad; height of the wagons' floor over the rails
const SEEN = 1.75, STEP = 2.15, GAP = 0.34, END = 165 * Math.PI / 180, COLOR = { points: '#5aa3e0', tanks: '#f0a03a', engines: '#e0523f', sides: '#58a86a', special: '#8f7fd0' };   // SEEN: how far round the bend parts are drawn (radians)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), S0 = {}, S1 = {};

export class Train {
  constructor(yard, nodes) {
    this.yard = yard; this.nodes = nodes; this.g = new THREE.Group(); yard.root.add(this.g); this.scroll = 0; this.v = 0; this.goal = null; this.held = false; this.wagons = []; this.mid = -1; this.run = 0; this.away = false; this.level(); this.track();
    const inst = (name, n) => { const m = new THREE.InstancedMesh(nodes[name].geometry, nodes[name].material, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.userData.shared = true; this.g.add(m); return m; };
    this.bodies = [1, 2, 3].map(n => { const m = inst(`wagon_${n}`, n === 1 ? 18 : 10); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); return m; }); this.wheels = inst('wheels', 48);
    this.loco = new THREE.Mesh(nodes.loco.geometry, nodes.loco.material); this.loco.castShadow = this.loco.receiveShadow = true; this.loco.userData.shared = true; this.g.add(this.loco); this.boards(); this.puffT = 0;
    this.light = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.24, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.85, depthWrite: false })); this.light.renderOrder = 2; this.g.add(this.light);
    this.band = new THREE.Group(); this.g.add(this.band); for (let i = -4; i <= 4; i++) { const a = i * 0.19, b = grip(4.2, 4.4, 0.2, this.band); b.position.set(Math.sin(a) * (RT + 0.6), 1.2, Math.cos(a) * (RT + 0.6)); b.rotation.y = a; }   // behind the wagons, so that a swipe between them rolls the train too
    this.band.userData.drag = this.hands(null);
  }
  // Height of the rails: the ground, without its small bumps.
  level() { const n = 132, y = [...Array(n + 1)].map((_, i) => { const a = -END + i / n * 2 * END; return this.yard.ground(Math.sin(a) * RT, Math.cos(a) * RT); }); this.hy = y.map((_, i) => { let s = 0, w = 0; for (let k = -6; k <= 6; k++) { const q = y[clamp(i + k, 0, n)], g = 7 - Math.abs(k); s += q * g; w += g; } return s / w + 0.46; }); }
  y(a) { const u = clamp((a + END) / (2 * END), 0, 1) * (this.hy.length - 1), i = Math.min(Math.floor(u), this.hy.length - 2); return this.hy[i] + (this.hy[i + 1] - this.hy[i]) * (u - i); }
  // A place along the train (metres from what is in the middle), across it and over the rails → the yard's frame.
  at(s, across = 0, up = 0, out = new THREE.Vector3()) { const a = s / RT; return out.set(Math.sin(a) * (RT + across), this.y(a) + up, Math.cos(a) * (RT + across)); }

  track() {
    const pos = [], col = [], ix = [], N = 200, put = (a, r, y, c) => { pos.push(Math.sin(a) * r, y, Math.cos(a) * r); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; }, strip = (rows, c) => { for (let i = 0; i <= N; i++) { const a = -END + i / N * 2 * END, y = this.y(a); for (const [r, h] of rows) put(a, RT + r, h === null ? this.yard.ground(Math.sin(a) * (RT + r), Math.cos(a) * (RT + r)) - 0.05 : y + h, c); } const k = rows.length, n0 = pos.length / 3 - (N + 1) * k; for (let i = 0; i < N; i++) for (let j = 0; j < k - 1; j++) { const p = n0 + i * k + j; ix.push(p, p + 1, p + k, p + k, p + 1, p + k + 1); } };
    strip([[1.75, null], [1.22, -0.2], [-1.22, -0.2], [-1.75, null]], new THREE.Color('#b8a98a')); for (const s of [-0.8, 0.8]) strip([[s + 0.075, -0.16], [s + 0.05, 0], [s - 0.05, 0], [s - 0.075, -0.16]], new THREE.Color('#77869a'));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.receiveShadow = true; m.frustumCulled = false; this.g.add(m); this.bed = m;
    const n = Math.floor(2 * END * RT / 0.82), t = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.13, 2.3), new THREE.MeshLambertMaterial({ color: '#8a6242' }), n); for (let i = 0; i < n; i++) { const a = -END + (i + 0.5) / n * 2 * END; M4.compose(P.set(Math.sin(a) * RT, this.y(a) - 0.2, Math.cos(a) * RT), Q.setFromAxisAngle(UP, a + Math.sin(i * 7.3) * 0.02), S); t.setMatrixAt(i, M4); t.setColorAt(i, C.set('#ffffff').multiplyScalar(0.86 + 0.14 * Math.abs(Math.sin(i * 3.7)))); } t.receiveShadow = t.castShadow = true; t.frustumCulled = false; this.g.add(t); this.ties = t;
  }
  // All name boards are one mesh with one picture of all the names.
  boards() {
    const ids = Object.keys(NAME), cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128 * Math.ceil(ids.length / 2); const c = cv.getContext('2d'); c.fillStyle = '#f7ecd2'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#3b2b20'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ids.forEach((id, i) => { let z = 78; do { c.font = `600 ${z}px Fredoka, "Arial Rounded MT Bold", sans-serif`; z -= 3; } while (c.measureText(tongue(NAME[id])).width > 474); c.fillText(tongue(NAME[id]), 256 + (i % 2) * 512, 66 + (i >> 1) * 128); }); this.ids = ids;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const g = new THREE.BufferGeometry(), n = 18, ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 8), 2)); for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); g.setIndex(ix);
    this.board = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex })); this.board.frustumCulled = false; this.board.receiveShadow = true; this.g.add(this.board);
  }

  // left: { id: how many of it }, Infinity: it never runs out
  load(left) {
    this.clear(); const view = this.yard.view; let s = 0; this.wagons = []; for (const gr of GROUPS) for (const id of gr.parts) { const n = left[id]; if (!n) continue; const more = n === Infinity, k = more ? 1 : Math.min(3, n), L = 0.9 + STEP * k, w = { id, gr: gr.id, n: k, more, L, s: s + L / 2, items: [], box: new THREE.Group(), i: this.wagons.length, hop: 0 }; s += L + GAP; this.g.add(w.box); w.grip = grip(L, 1.2, 2.9, w.box); w.box.userData.drag = this.hands(w); for (let j = 0; j < k; j++) this.seat(w, makeItem(view, id), j); this.wagons.push(w); }
    this.long = s; const uv = this.board.geometry.attributes.uv; this.wagons.forEach((w, i) => { const k = this.ids.indexOf(w.id), rows = Math.ceil(this.ids.length / 2), u = (k % 2) / 2 + 0.008, v = 1 - ((k >> 1) + 1) / rows; for (const [j, x, y] of [[0, 0, 0], [1, 1, 0], [2, 1, 1], [3, 0, 1]]) uv.setXY(i * 4 + j, u + x * 0.484, v + (0.03 + y * 0.94) / rows); }); uv.needsUpdate = true; this.board.geometry.setDrawRange(0, this.wagons.length * 6);
    const count = [0, 0, 0]; for (const w of this.wagons) { w.k = count[w.n - 1]++; this.bodies[w.n - 1].instanceColor.setXYZ(w.k, ...C.set(COLOR[w.gr]).toArray()); } this.bodies.forEach((m, i) => { m.count = count[i]; m.instanceColor.needsUpdate = true; }); this.wheels.count = this.wagons.length * 2; for (const w of this.wagons) w.tall = Math.max(...w.items.map(q => q.size.top - q.size.foot)) + 1.5;
  }
  clear() { for (const w of this.wagons) { w.box.removeFromParent(); for (const q of w.items) q?.g.removeFromParent(); } this.wagons = []; }
  seat(w, item, j) { item.state = 'train'; item.wagon = w; item.seat = j; item.spin = 0; w.items[j] = item; spread(item, item.id === 'booster' ? -1 : 0); this.yard.root.add(item.g); return item; }
  wagonOf(id) { return this.wagons.find(w => w.id === id); }
  freeSeat(w) { for (let j = 0; j < w.n; j++) if (!w.items[j]) return j; return -1; }
  // The part to take next: the one that stands nearest to the middle of the picture.
  next(id) { const w = this.wagonOf(id); return w ? w.items.filter(q => q && q.state === 'train').sort((a, b) => Math.abs(this.x(w, a.seat)) - Math.abs(this.x(w, b.seat)))[0] || null : null; }
  x(w, j) { return w.s - this.scroll + (j - (w.n - 1) / 2) * STEP; }
  take(item) { const w = item.wagon; w.items[item.seat] = null; if (w.more) { w.items[item.seat] = null; const f = this.seat(w, makeItem(this.yard.view, w.id), item.seat); f.grow = 0; f.wait = 0.35; } this.dirty = true; }
  // Where a part would stand: { p, a } (its zero, its turn)
  seatAt(w, j, size, out = { p: new THREE.Vector3(), a: 0 }) { const s = this.x(w, j); this.at(s, 0, PLANKS - size.foot, out.p); out.a = s / RT; return out; }

  // ---------- Rolling ----------
  roll(id, sec) { const w = typeof id === 'number' ? this.wagons[clamp(id, 0, this.wagons.length - 1)] : this.wagonOf(id); if (!w) return; if (this.still) this.began = { t: performance.now(), s: this.scroll }; this.goal = w.s; this.pace = sec; this.slow = null; return w; }
  step(k) { const i = clamp((this.goal === null ? this.mid : this.near(this.goal)) + k, 0, this.wagons.length - 1); this.roll(i); }
  near(s) { let b = 0; this.wagons.forEach((w, i) => { if (Math.abs(w.s - s) < Math.abs(this.wagons[b].s - s)) b = i; }); return b; }
  get still() { return !this.held && (this.goal === null || Math.abs(this.goal - this.scroll) < 0.25) && Math.abs(this.v) < 0.7; }
  // The part a finger means: the one whose picture lies nearest to it, at most `reach` pixels off. { q, out: how many pixels beside it }
  // If the train has only just begun to roll by itself, the finger was aimed at where things stood a moment ago.
  under(e, reach) {
    const Y = this.yard, from = this.began && performance.now() - this.began.t < 320 ? this.began.s : this.scroll; let best = null, least = 1e9;
    for (const w of this.wagons) for (const q of w.items) {
      if (!q || q.state !== 'train' || !q.g.visible) continue; const s = w.s - from + (q.seat - (w.n - 1) / 2) * STEP; if (Math.abs(s) > RT * SEEN) continue;
      const tall = q.size.top - q.size.foot, a = Y.screen(this.at(s, 0, PLANKS, P), S0), b = Y.screen(this.at(s, 0, PLANKS + tall, P), S1), h = Math.max(5, (a.y - b.y) / 2), r = h * 2 / tall * Math.min(q.size.r, 1.15), dx = Math.abs(e.clientX - a.x), dy = Math.abs(e.clientY - (a.y + b.y) / 2), out = Math.hypot(Math.max(0, dx - r), Math.max(0, dy - h));
      if (a.z > 1 || out > reach) continue; const d = out + 12 * Math.hypot(dx / r, dy / h); if (d < least) { least = d; best = { q, out }; }
    }
    return best;
  }
  hands(w) {
    const T = this, Y = this.yard; let far = 0, mode = 0, item = null, x0 = 0, y0 = 0, px = 0, py = 0;
    return { can: () => Y.canRoll(), start(p) { far = px = py = 0; mode = 0; item = T.meant || (w ? w.items.filter(q => q && q.state === 'train').sort((a, b) => Math.abs(T.x(w, a.seat) - p.x) - Math.abs(T.x(w, b.seat) - p.x))[0] : null); T.meant = null; x0 = p.x; y0 = p.y; T.held = true; T.goal = null; T.v = 0; },
      move(p, dx, dy) {
        px += dx; py += dy; far += Math.hypot(dx, dy); if (mode === 2) return Y.work.carry(p); if (item && (!mode && far > 8 && -py > Math.abs(px) * 0.55 || mode === 1 && -py > 52) && Y.work.grab(item, p)) { mode = 2; T.held = false; T.goal = null; T.v = 0; return; } if (!mode && far > 8) mode = 1;
        if (mode === 1) { const d = p.x - x0; x0 = p.x; T.push(-d); } },
      end(p, tap) { T.held = false; if (mode === 2) return Y.work.release(p); if (tap || !mode) { if (item) Y.pick(item); else if (w) Y.empty(w); return; } T.goal = T.wagons[T.near(T.scroll + clamp(T.v * 0.22, -9, 9))].s; } };
  }
  push(d) { this.yard.calm = true; const lo = -1.2, hi = this.long, s = this.scroll + d * (this.scroll < 0 && d < 0 || this.scroll > this.wagons.at(-1)?.s && d > 0 ? 0.35 : 1); this.scroll = clamp(s, lo - 2, hi + 2); this.moved = (this.moved || 0) + d; }

  update(dt, t) {
    const s0 = this.scroll; if (this.held) { this.v += ((this.moved || 0) / Math.max(dt, 1e-3) - this.v) * Math.min(1, dt * 14); this.moved = 0; } else if (this.goal !== null) { const w = this.pace || 7.5, e = this.goal - this.scroll, a = w * w * e - 2 * w * this.v; this.v += a * dt; const top = this.top || 60; this.v = clamp(this.v, -top, top); this.scroll += this.v * dt; if (Math.abs(e) < 0.03 && Math.abs(this.v) < 0.12) { this.scroll = this.goal; this.v = 0; this.goal = null; this.pace = 0; } }
    const ds = this.scroll - s0; this.run += ds; if (Math.floor(this.run / 2.2) !== Math.floor((this.run - ds) / 2.2)) { const y = this.yard.page; y?.play('tick', 0.16, 0.72); setTimeout(() => y && !y.dead && y.play('tick', 0.1, 0.62), 70); }
    if (ds || this.dirty || this.fresh !== this.wagons) { this.lay(); this.dirty = false; this.fresh = this.wagons; }
    const mid = this.wagons.length ? this.near(this.scroll) : -1; if (mid !== this.mid) { this.mid = mid; this.yard.middle?.(this.wagons[mid]); }
    for (const w of this.wagons) for (let j = 0; j < w.n; j++) { const q = w.items[j]; if (!q || q.state !== 'train') continue; const on = (w.i === mid || q === this.over) && !this.away, f = this.seatAt(w, j, q.size, this.tmp ||= { p: new THREE.Vector3(), a: 0 }), show = Math.abs(f.a) < SEEN; q.g.visible = show; if (q.wait > 0) { q.wait -= dt; q.g.visible = false; continue; } if (q.grow !== undefined && q.grow < 1) q.grow = Math.min(1, q.grow + dt * 3.2); if (!show) continue; const e = q.up = (q.up || 0) + ((on ? 1 : 0) - (q.up || 0)) * Math.min(1, dt * 7), k = q.grow ?? 1, pop = k < 1 ? k * k * (3 - 2 * k) * (1 + 0.35 * Math.sin(k * Math.PI)) : 1; if (on && w.n === 1 && w.i === mid) q.spin = ((q.spin || 0) + dt * 0.35) % (Math.PI * 2); else { if (q.spin > Math.PI) q.spin -= Math.PI * 2; q.spin = (q.spin || 0) * Math.exp(-dt * 5); } q.g.position.copy(f.p); q.g.position.y += e * (0.16 + 0.07 * Math.sin(t * 2.3 + j)); q.g.rotation.set(0, f.a + q.spin, 0); q.g.scale.setScalar(pop); }
    const m = this.wagons[mid], on = m && !this.away && this.still; this.light.visible = !!on && this.yard.canRoll(); if (this.light.visible) { const f = this.next(m.id), j = f ? f.seat : 0; this.at(this.x(m, j), 0, PLANKS + 0.03, this.light.position); this.light.rotation.y = 0; const r = (f ? Math.min(1.35, Math.max(0.75, f.size.r * 0.85)) : 1) * (1 + 0.03 * Math.sin(t * 4)); this.light.scale.set(r, 1, r); this.light.material.opacity = 0.65 + 0.25 * Math.sin(t * 4); }
    this.smoke(dt, Math.abs(this.v));
  }
  // Wagons, wheels, boards and boxes where they belong now.
  lay() {
    const r = this.scroll / 0.36, pos = this.board.geometry.attributes.position, nor = this.board.geometry.attributes.normal, lean = 14 * Math.PI / 180; let n = 0;
    this.wagons.forEach((w, i) => {
      const s = w.s - this.scroll, a = s / RT; this.at(s, 0, 0, P); Q.setFromAxisAngle(UP, a); M4.compose(P, Q, S); this.bodies[w.n - 1].setMatrixAt(w.k, M4); w.box.position.copy(P); w.box.rotation.y = a; w.box.visible = Math.abs(a) < 1.1;
      for (const e of [-1, 1]) { const q = s + e * (w.L / 2 - 0.66), b = q / RT; this.at(q, 0, 0.36, P); Q.setFromAxisAngle(UP, b).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), r)); M4.compose(P, Q, S); this.wheels.setMatrixAt(n++, M4); }
      const c = Math.cos(a), d = Math.sin(a), y0 = this.y(a); for (const [j, x, y] of [[0, -1.2, -0.27], [1, 1.2, -0.27], [2, 1.2, 0.27], [3, -1.2, 0.27]]) { const Y = 0.52 + y * Math.cos(lean) + 0.053 * Math.sin(lean), Z = 1.38 - y * Math.sin(lean) + 0.053 * Math.cos(lean); pos.setXYZ(i * 4 + j, Math.sin(a) * RT + x * c + Z * d, y0 + Y, Math.cos(a) * RT - x * d + Z * c); nor.setXYZ(i * 4 + j, d * Math.cos(lean), Math.sin(lean), c * Math.cos(lean)); }
    });
    for (const m of this.bodies) m.instanceMatrix.needsUpdate = true; this.wheels.instanceMatrix.needsUpdate = true; pos.needsUpdate = nor.needsUpdate = true; const s = -this.scroll - 2.75, a = s / RT; this.at(s, 0, 0, this.loco.position); this.loco.rotation.y = a; this.loco.visible = Math.abs(a) < END;
  }
  smoke(dt, v) { if (!this.loco.visible) return; this.puffT -= dt * (0.5 + Math.min(4, v * 0.5)); if (this.puffT > 0) return; this.puffT = 0.62; const a = this.loco.rotation.y; P.set(-1.55, 2.95, 0).applyAxisAngle(UP, a).add(this.loco.position); this.yard.puff(P, 0.2, 0.9 + Math.random() * 0.5, -0.4, 0.34, 1.7, '#ffffff', 2.4); }
  dispose() { this.clear(); this.g.removeFromParent(); }
}
