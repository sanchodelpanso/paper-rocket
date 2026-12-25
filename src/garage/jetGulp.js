// Gulps of air on their way through the cut-open jet engine: balls big enough to count. They are shut in a room that gets smaller (each ball shrinks as its air is squeezed, and warms up), wait in a golden gate
// before the fire, burn, grow, shoot over the wheel and out at the back; or they run back, or burst out at the front. How far a gulp is comes from sim/jetBreath.js.
//   const G = new Gulps(parent, J, camera) · camera(out): where the camera stands, in the parent's frame (the balls lie in front of all blades, but where they belong in the picture)
//   G.gulp(n)    a new gulp of n balls, still outside · g.more(n) lets more in · g.k = 0 … 1.42: how far it is squeezed · g.go('wait' | 'fire' | 'back' | 'burp' | 'mouth')
//   G.gate(on, k)  shows the gate and how it takes a gulp at k · G.update(dt)
import * as THREE from 'three';
import { mesh, matte, paint } from './things.js';
import { SC } from './jetRig.js';
import { BURST, GATE } from '../sim/jetBreath.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, MAX = 90, R0 = 0.088, FRONT = -2.95, DOOR = [-0.80, -0.26];
const COOL = new THREE.Color('#8fd3fb'), CREAM = new THREE.Color('#fff1c4'), WARM = new THREE.Color('#ffa94a'), RED = new THREE.Color('#ff6a4a'), FIRE = [new THREE.Color('#fff0a8'), new THREE.Color('#ffb93a'), new THREE.Color('#ff8a3a')];
// Where the middle of a gulp is when it is squeezed to k.
export const along = k => k < GATE[0] ? mix(FRONT, DOOR[0], (k / GATE[0]) ** 0.9) : k < GATE[1] ? mix(DOOR[0], DOOR[1] - 0.12, (k - GATE[0]) / (GATE[1] - GATE[0])) : DOOR[1] - 0.12;

class Gulp {
  constructor(own, n) { Object.assign(this, { own, k: 0, state: 'mouth', t: 0, x: FRONT, balls: [], seq: 0 }); if (n) this.more(n); }
  more(n) { for (let i = 0; i < n; i++) { const s = this.seq++ % 2 ? -1 : 1; this.balls.push({ s, x: FRONT - 1.1 - Math.random() * 1.1, y: s * (0.25 + Math.random() * 0.9), vx: 0, vy: 0, r: 0, ph: Math.random() * 6.3, late: Math.random() * 0.12 }); } return this; }
  go(state) { this.state = state; this.t = 0; if (state === 'burp') for (const b of this.balls) { b.vx = -5 - Math.random() * 5; b.vy = b.s * (0.3 + Math.random() * 1.6); } return this; }
  get gone() { return (this.state === 'fire' && this.t > 0.8) || (this.state === 'burp' && this.t > 0.75) || (this.state === 'back' && this.t > 0.7); }
}

export class Gulps {
  constructor(parent, J, camera) {
    Object.assign(this, { J, camera, all: [], t: 0, eye: new THREE.Vector3(), p: new THREE.Vector3(), M: new THREE.Matrix4(), c: new THREE.Color(), shut: 0, on: false, gk: 0, flash: 0 }); const g = this.g = new THREE.Group(); parent.add(g);
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), paint('#ffffff', { roughness: 0.3, emissive: '#6fbbe8', emissiveIntensity: 0.3 }), MAX); this.m.setColorAt(0, COOL); this.m.count = 0; this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = false; g.add(this.m);
    // The gate: a golden frame in the upper and in the lower half of the channel.
    this.gm = matte('#ffd24a', { emissive: '#ffb21a', emissiveIntensity: 3 }); const w = (DOOR[1] - DOOR[0]) * SC, D = J.D, i = Math.round(((DOOR[0] + DOOR[1]) / 2 - D.x0) / D.h); this.gy = (D.hub[i] + D.out[i]) / 2; const h = (D.out[i] - D.hub[i]) * SC + 0.05, R = 0.09, s = new THREE.Shape(), ring = (q, x, y, r) => { q.moveTo(-x + r, -y); q.lineTo(x - r, -y); q.quadraticCurveTo(x, -y, x, -y + r); q.lineTo(x, y - r); q.quadraticCurveTo(x, y, x - r, y); q.lineTo(-x + r, y); q.quadraticCurveTo(-x, y, -x, y - r); q.lineTo(-x, -y + r); q.quadraticCurveTo(-x, -y, -x + r, -y); return q; };
    ring(s, w / 2 + 0.05, h / 2 + 0.05, R); s.holes.push(ring(new THREE.Path(), w / 2 + 0.005, h / 2 + 0.005, R * 0.7)); const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 6 }); this.gates = [1, -1].map(q => { const o = mesh(geo, this.gm, g, false); o.userData.q = q; o.visible = false; return o; });
  }
  gulp(n = 0) { const g = new Gulp(this, n); this.all.push(g); return g; }
  clear() { this.all.length = 0; }
  gate(on, k = 0) { this.on = on; this.gk = k; }
  // A place of the engine, brought in front of its blades on the line to the camera. Returns how much smaller things have to be there to look the same.
  front(x, y, out) { this.J.pos(x, y, 0, out); const d = out.distanceTo(this.eye), l = Math.min(0.92, d * 0.4) / d; out.lerp(this.eye, l); return 1 - l; }
  room(x) { const D = this.J.D, g = clamp((x - D.x0) / D.h, 0, D.n - 1.001), i = g | 0, r = g - i; return [mix(D.hub[i], D.hub[i + 1], r), mix(D.out[i], D.out[i + 1], r)]; }
  update(dt) {
    this.t += dt; this.camera(this.eye).sub(this.was || this.J.at).add(this.J.at); (this.was ||= new THREE.Vector3()).copy(this.J.at); let n = 0;   /* the camera rides along with the engine, but moves after us */ const { p, c, M, t } = this;
    for (const g of this.all) {
      g.t += dt; const S = g.state, sq = S === 'mouth' ? 0 : S === 'fire' ? 0.6 : g.k, squeezed = 1 + 2.4 * sq, late = clamp((g.k - GATE[1]) / (BURST - GATE[1]), 0, 1); let r = R0 * squeezed ** (-1 / 3), heat = clamp(sq / GATE[0], 0, 1), pull = 16;
      if (S === 'mouth') g.x += (FRONT - g.x) * Math.min(1, dt * 9); else if (S === 'run') { g.x = along(g.k); pull = 30; } else if (S === 'wait') { g.x += (0.36 - g.x) * Math.min(1, dt * 9); r *= 1.05; pull = 22; }
      else if (S === 'fire') { const u = g.t; g.x = u < 0.13 ? mix(DOOR[1], 0.5, soft(u / 0.13)) : 0.5 + (u - 0.13) * 8.5 + (u - 0.13) ** 2 * 6; r = R0 * mix(0.75, 1.35, clamp((u - 0.05) / 0.12, 0, 1)); pull = 60; } else if (S === 'back') { g.x = mix(g.x, FRONT - 2.4, Math.min(1, dt * 5)); pull = 14; }
      const [hub, out] = this.room(g.x), H = out - hub - 0.02, half = [0, 0], tot = [0, 0]; for (const b of g.balls) tot[b.s > 0 ? 0 : 1]++; const rows = clamp(Math.floor(H / (2.02 * r)), 1, S === 'wait' ? 2 : 3);
      for (const b of g.balls) {
        const e = b.s > 0 ? 0 : 1, i = half[e]++, col = Math.floor(i / rows), cols = Math.ceil(tot[e] / rows), row = i % rows, inRow = Math.min(rows, tot[e] - col * rows), jit = (0.010 + 0.016 * heat + 0.05 * late) * (S === 'fire' ? 1.5 : 1);
        const tx = g.x + (cols / 2 - 0.5 - col) * 2.06 * r + Math.sin(t * (9 + 20 * late) + b.ph) * jit, ty = b.s * (hub + 0.01 + H * (row + 0.5 + (col % 2 && inRow === rows && rows > 1 ? 0.12 : 0)) / inRow) + Math.cos(t * (11 + 23 * late) + b.ph * 2) * jit;
        let al = 1; if (S === 'burp') { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= Math.exp(-dt * 2.2); al = 1 - soft((g.t - 0.35) / 0.4); } else { const q = Math.min(1, dt * pull * (g.t < 0.35 && S === 'mouth' ? 0.4 : 1)); b.x += (tx - b.x) * q; b.y += (ty - b.y) * q; if (S === 'fire') al = 1 - soft((b.x - 3.4) / 2.2); else if (S === 'back') al = 1 - soft((FRONT - 0.3 - b.x) / 1.2); }
        b.r += (r * al - b.r) * Math.min(1, dt * 18); if (al <= 0) b.r = 0; if (n >= MAX || b.r < 0.004) continue;
        const f = this.front(b.x, b.y, p); M.makeScale(b.r * SC * f, b.r * SC * f, b.r * SC * f).setPosition(p); this.m.setMatrixAt(n, M);
        if (S === 'fire' && g.t > 0.05 + b.late * 0.5) c.copy(FIRE[b.x < 1.6 ? 0 : b.x < 3 ? 1 : 2]); else { const w = S === 'burp' || S === 'mouth' || S === 'back' ? 0 : heat; if (w < 0.5) c.copy(COOL).lerp(CREAM, w * 2); else c.copy(CREAM).lerp(WARM, w * 2 - 1); if (late || S === 'burp') c.lerp(RED, S === 'burp' ? 0.9 : 0.35 + 0.65 * late); } this.m.setColorAt(n++, c);
      }
    }
    this.all = this.all.filter(g => !g.gone); this.m.count = n; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
    // The gate glows as soon as the gulp is in, and turns red when it is held there too long.
    this.shut = clamp(this.shut + (this.on ? dt : -dt) * 5, 0, 1); this.flash = Math.max(0, this.flash - dt * 3); const k = this.gk, inn = k >= GATE[0], late = inn && k > GATE[1], pu = 0.5 + 0.5 * Math.sin(t * (late ? 40 : 16)); this.gm.color.set(late ? '#ff5a3a' : inn ? '#ffe27a' : '#e2a92e'); this.gm.emissive.set(late ? '#ff3a1a' : '#ffb21a'); this.gm.emissiveIntensity = late ? 4 + 5 * pu : inn ? 6 + 4 * pu : 1.2 + 6 * this.flash;
    for (const o of this.gates) { o.visible = this.shut > 0.02; if (!o.visible) continue; const f = this.front((DOOR[0] + DOOR[1]) / 2, o.userData.q * this.gy, o.position); o.rotation.z = this.J.turn; o.scale.setScalar(f * soft(this.shut) * (1 + (inn ? 0.05 + 0.04 * pu : 0) + 0.16 * this.flash)); }
  }
  dispose() { this.m.dispose(); }
}
