// The cut-open jet engine at work in its lesson: the model engine_jet, the air that streams through it, the shaft that turns, the blades that glow. It runs on
// sim/jetEngine.js; while the engine is still being put together there is no engine to compute, so a plain motor (`demo`) turns the shaft and the air streams as far as there are parts.
//
//   const J = new JetRig(L); J.at: where the engine's middle is (garage's frame) · J.turn: tipped by so much (radians; +: nose down) · every frame J.update(dt, { throttle, … })
//   J.pos(x, y, z, out)   a place of the engine (its own units: x along the gas, y up, z toward you) in the garage's frame
//   J.demo = { n, gas }   shaft speed and heat of the fire (°C over the air) wanted while it is being built; null: the real engine J.e
//   J.air = false         no air is drawn at all · J.glow = 0: the turbine keeps its colour, however hot it is
//   J.stop = [a, b]       the air gets lost between these two places, because there is nothing built behind them
//   J.fuel = true         fuel comes out of the nozzles; J.sparks(): sparks in the cans · J.hold = true: somebody else steps the engine J.e
import * as THREE from 'three';
import { Duct, jetFlow } from '../sim/duct.js';
import { JetEngine, pressureAt, squeezeHeat } from '../sim/jetEngine.js';
import { AIR, FUEL, HOT, Stream } from './stream.js';
import { mesh, paint } from './things.js';
import { LUG } from './jetStage.js';

const PI = Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SC = 0.8, phone = () => Math.min(innerWidth, innerHeight) < 520;
export const PARTS = {   // mid: where the part's middle sits along the engine · w: its length · r: its radius
  fan: { mid: -2.70, w: 0.52, r: 0.86 }, compressor: { mid: -1.32, w: 1.45, r: 0.85 }, burner: { mid: 0.30, w: 1.76, r: 0.88, with: ['fuelring'] }, turbine: { mid: 1.70, w: 0.55, r: 0.87 }, nozzle: { mid: 2.744, w: 1.11, r: 0.976 },
};
const FLOW = { comp: [-2.7, -0.6], burn: [-0.35, 1.15], turb: [1.45, 1.95], squeeze: pressureAt, rise: squeezeHeat };

export class JetRig {
  constructor(L) {
    const M = L.models.engine_jet; if (!M) throw new Error('no jet engine model'); this.L = L; this.N = M.nodes; this.root = M.root; const g = this.g = new THREE.Group(); L.add(g); g.add(M.root); M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0, 0); M.root.scale.setScalar(SC); M.root.visible = true; this.at = g.position; this.turn = 0; this.a = 0; this.t = 0;
    this.home = Object.fromEntries(Object.entries(M.nodes).map(([k, o]) => [k, { p: o.position.clone(), r: o.rotation.clone(), v: o.visible }]));
    // The eyes the chains hold on to.
    const iron = paint('#3b4550', { roughness: 0.5 }), eye = new THREE.TorusGeometry(0.055, 0.02, 8, 18), foot = new THREE.CylinderGeometry(0.075, 0.095, 0.06, 16); this.eyes = [-1, 1].map(s => { const e = mesh(eye, iron, g); e.position.set(s * LUG, 0.82, -0.02); mesh(foot, iron, g).position.set(s * LUG, 0.775, -0.05); return e; });
    // The turbine's own paint, so that it can glow.
    this.hot = []; M.nodes.turbine.traverse(o => { if (!o.isMesh) return; const was = o.material, m = was.clone(); m.userData = { ...was.userData, shared: false }; m.emissive = new THREE.Color('#000'); o.material = m; this.hot.push({ o, was, m }); });
    // Air.
    const path = M.root.userData.path || M.nodes.engine_jet?.userData.path || Object.values(M.nodes).find(n => n.userData.path).userData.path, can = M.nodes.burner.userData.can; this.spray = M.nodes.burner.userData.spray.filter(p => p[2] > 0.5); this.plugs = M.nodes.burner.userData.spark; const D = this.D = new Duct(path, { before: 1.35, after: 4.6 });
    const canR = x => { let i = 0; while (i < can.length - 2 && x > can[i + 1][0]) i++; const a = can[i], b = can[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * t; };
    const map = (m, x, q, f) => {
      const k = soft(-0.62, -0.22, x) * (1 - soft(1.12, 1.42, x)); if (k > 0) { const up = f < PI / 2 ? 1 : -1, w = (up > 0 ? f : PI - f) * 2, r = canR(x) * Math.sqrt(q) * 0.94; m[0] += (up * 0.276 + r * Math.cos(w) - m[0]) * k; m[1] += (-0.574 + r * Math.sin(w) - m[1]) * k; }
      const s = this.stop; if (s && x > s[0]) { const o = (x - s[0]) * 0.55; m[0] *= 1 + o; m[1] *= 1 + o; }   // nothing guides it here: it spreads
    };
    const S = this.S = new Stream(L.fx, D, { at: this.at, scale: SC, max: phone() ? 2700 : 4600, pace: 9, hot: [2.0, 4.6], bend: 0.5, fire: 0.16, blot: 0.12, map }); this.e = new JetEngine(1, true); jetFlow(D, this.e, FLOW); S.tune(); this.wind = S.source({ kind: AIR, place: () => [D.x0, Math.random()] }); this.e.reset(0, false); jetFlow(D, this.e, FLOW); 
    this.hold = false; this.glow = 1; this.air = true; this.demo = null; this.d = { n: 0, air: 0, gas: 15 }; this.stop = null; this.fuel = false; this.fuelK = 0; this.owe = 0; this.vol = 1; this.tint = new THREE.Color();
  }
  pos(x, y, z, out = new THREE.Vector3()) { const c = Math.cos(this.turn), s = Math.sin(this.turn); return out.set((x * c - y * s) * SC, (x * s + y * c) * SC, z * SC).add(this.at); }
  // ---------- Its parts ----------
  // Puts a part's middle at p (garage's frame), or where it belongs (null). tip: turned about its own upright axis, to show its face.
  part(id, p = null, turn = 0) { const P = PARTS[id]; for (const k of [id, ...P.with || []]) { const o = this.N[k], h = this.home[k].p; o.position.copy(h); if (p) { o.position.x += (p.x - this.at.x) / SC - P.mid; o.position.y += (p.y - this.at.y) / SC; o.position.z += (p.z - this.at.z) / SC; } o.visible = true; } }
  seat(id, out = new THREE.Vector3()) { return this.pos(PARTS[id].mid, 0, 0, out); }
  // ---------- Sparks, puffs ----------
  sparks(n = 26) { for (const p of this.plugs) this.S.burst(p[0], p[1], n, { speed: 2.4, life: 0.24, r: 0.014, c: [0.88, 0.96, 1], z: -p[2] - 0.05 }); }
  soot(n = 40, c = [0.24, 0.23, 0.26]) { this.S.burst(3.35, 0, n, { speed: 3.2, life: 1.5, r: 0.085, c, spread: 0.7, dir: 0, glow: 0, drag: 1.5, z: -0.2 }); }
  shower(n = 30) { this.S.burst(1.75, (Math.random() - 0.5) * 1.2, n, { speed: 5.5, life: 0.7, r: 0.017, c: [1, 0.78, 0.30], spread: 1.7, dir: 0, glow: 0.95, drag: 1.3, z: -0.8 }); }
  // ---------- Every frame ----------
  update(dt, o = {}) {
    this.t += dt; const S = this.S, e = this.e; let f = e;
    if (this.demo) { f = this.d; f.n += (this.demo.n - f.n) * Math.min(1, dt * (this.demo.n > f.n ? 2.2 : 1.1)); f.air = f.n; const to = 15 + squeezeHeat(f.n) + (this.demo.gas || 0); f.gas += (to - f.gas) * Math.min(1, dt * 7); f.temp = f.gas; } else if (dt > 0 && !this.hold) e.step(dt, o);
    jetFlow(this.D, f, FLOW); const lit = this.demo ? this.demo.gas > 200 : e.lit; this.f = f; this.lit = lit;
    // Fuel leaves the nozzles as a golden mist. Where it burns it turns to fire, otherwise it flies on, out of the back.
    this.fuelK += ((this.fuel ? 1 : 0) - this.fuelK) * Math.min(1, dt * 8); if (this.fuelK > 0.05) { this.owe += dt * (phone() ? 150 : 240) * this.fuelK * (0.35 + 0.65 * Math.min(1, f.air * 2)); while (this.owe > 1) { this.owe--; const up = Math.random() < 0.5, i = S.born(FUEL, -0.2 + 0.03 * Math.random(), 0.02, up ? Math.random() * PI / 2 : PI - Math.random() * PI / 2); if (i >= 0) { S.w[i] = 0.5 + Math.random() * 1.3; S.a[i] = 0.7; } } }
    this.wind.on = this.air; S.turn = this.turn; S.step(dt, f.air); const { x, kind, live, a, q, w } = S, st = this.stop, k = Math.exp(-dt * 46);
    for (let i = 0; i < S.max; i++) { if (!live[i]) continue; if (!this.air && (a[i] *= k) < 0.05) { S.drop(i); continue; } if (kind[i] === FUEL && x[i] > (lit ? 0.02 : 9)) { kind[i] = HOT; S.burn[i] = 1; S.T[i] = 5; } if (st && x[i] > st[0]) { a[i] *= k; if (x[i] > st[1]) S.drop(i); } }
    // Shaft and blades.
    this.a += dt * f.n * 14; for (const k of ['fan', 'compressor', 'turbine', 'shaft']) if (!this.still?.includes(k)) this.N[k].rotation.x = this.a; this.g.rotation.z = this.turn;
    const T = f.temp ?? 15, g = clamp((T - 640) / 380, 0, 1.25), c = this.tint; c.setRGB(1, 0.10 + 0.55 * g * g, 0.02 + 0.30 * Math.max(0, g - 0.75)); for (const h of this.hot) { h.m.emissive.copy(c); h.m.emissiveIntensity = (0.4 + 8.6 * g) * soft(0, 0.35, g) * this.glow * (this.L.fx.u.uOver.value ? 1 : 0.15); }
    if (this.over > 0) { this.over -= dt; if (Math.random() < dt * 14) this.shower(6); }
    this.sound(f, lit, o);
  }
  sound(f, lit, o) { const L = this.L, n = f.n, hush = 0.4 + 0.6 * Math.sqrt(clamp(o.density ?? 1, 0, 1)), v = this.vol; L.loop('fan', n > 0.02 ? (0.05 + 0.16 * n * n) * hush * v : 0, 0.35 + 1.35 * n, 0.12); L.loop('jet', lit ? (0.10 + 0.30 * (this.demo ? 0.5 : this.e.thrust)) * hush * v : 0, 0.58 + 0.5 * n, lit ? 0.14 : 0.05); }
  dispose() { for (const h of this.hot) { h.o.material = h.was; h.m.dispose(); } for (const [k, h] of Object.entries(this.home)) { const o = this.N[k]; o.position.copy(h.p); o.rotation.copy(h.r); o.visible = h.v; } this.root.removeFromParent(); this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1); }
}
