// A test bench for the gas streams (garage/stream.js), not a lesson: opened by hand with __lesson.G.open('jet', { def, kind, pa, pc, bell, n }).
import * as THREE from 'three';
import { Duct, rocketFlow, jetFlow } from '../../sim/duct.js';
import { JetEngine, pressureAt, squeezeHeat } from '../../sim/jetEngine.js';
import { Stream, FUEL, OX, AIR } from '../stream.js';
import { mesh, paint } from '../things.js';
import { Ring, Lamps, pole, Confetti } from '../fair.js';
const s = t => t * t * (3 - 2 * t);
export const contour = xe => { const P = []; for (let x = -1.5; x < -0.62; x += 0.11) P.push([x, 0, x < -1.42 ? 0.40 : 0.42]); for (let i = 0; i <= 10; i++) { const x = -0.62 + i * 0.062; P.push([x, 0, 0.18 + 0.24 * s(-x / 0.62)]); } for (let i = 1; i <= 24; i++) { const x = xe * i / 24; P.push([x, 0, 0.18 + 0.70 * x / (1 + 0.55 * x)]); } return P; };
export default {
  title: 'Bench', clear: true, models: ['engine_jet'], view: { at: [0.6, 2.35, 5.4], w: 9.4, h: 3.6, az: -4, el: 4, fov: 34 },
  build(L) {
    if (L.opts.kind === 'fair') { const C = L.fx.add ? new Confetti(L.fx) : null, X = 9, Z = 17, R = [[5, 1.6, 'y', 'hit'], [9, 1.6, 'y', 'next'], [13.5, 1.6, 'y', 'off']].map(([y, r, a, l]) => new Ring(L.set, { r, axis: a }).at(X, y, Z).light(l)), Q = new Ring(L.set, { r: 1.9, axis: 'x' }).at(1, 5, 20).light('next'); L.add(pole(20, { x: X + 3.4, z: Z })); let t = 0; return { update(dt) { t += dt; if (C && t > 2.1 && !this.b) { this.b = 1; C.burst(new THREE.Vector3(X, 5.4, Z), 90); } C?.update(dt); for (const r of [...R, Q]) r.update(dt); } }; }
    const o = L.opts, jet = o.kind === 'jet', at = new THREE.Vector3(jet ? -0.9 : -1.2, 2.35, 5.4); let S, D, step;
    if (jet) {
      const M = L.models.engine_jet, sc = 0.8; L.add(M.root); M.root.visible = true; M.root.position.copy(at); M.root.scale.setScalar(sc); M.nodes.shell_front.visible = false; const path = M.root.userData.path || M.nodes.engine_jet?.userData.path || Object.values(M.nodes).find(n => n.userData.path).userData.path;
      D = new Duct(path, { before: 1.7, after: 4.6 }); const e = new JetEngine(o.n ?? 1, true), P = { comp: [-2.7, -0.6], burn: [-0.35, 1.15], turb: [1.45, 1.95], squeeze: pressureAt, rise: squeezeHeat }; for (let i = 0; i < 200; i++) e.step(1 / 120, { throttle: (o.n ?? 1) > 0.8 ? 1 : 0 });
      jetFlow(D, e, P); const can = M.nodes.burner.userData.can, canR = x => { let i = 0; while (i < can.length - 2 && x > can[i + 1][0]) i++; const a = can[i], b = can[i + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; }, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const map = (m, x, q, f) => { const k = sm(-0.62, -0.22, x) * (1 - sm(1.12, 1.42, x)); if (k <= 0) return; const up = f < Math.PI / 2 ? 1 : -1, g = (up > 0 ? f : Math.PI - f) * 2, r = canR(x) * Math.sqrt(q) * 0.94; m[0] += (up * 0.276 + r * Math.cos(g) - m[0]) * k; m[1] += (-0.574 + r * Math.sin(g) - m[1]) * k; };
      S = new Stream(L.fx, D, { at, scale: sc, max: 4600, pace: 9, hot: [2.0, 4.6], bend: 0.5, fire: 0.16, blot: 0.12, map }); S.tune(); S.source({ kind: AIR, place: () => [D.x0, Math.random()] }); S.fill(); let a = 0;
      step = dt => { e.step(dt, { throttle: (o.n ?? 1) > 0.8 ? 1 : 0 }); jetFlow(D, e, P); S.step(dt, e.air); a += dt * e.n * 14; for (const k of ['fan', 'compressor', 'turbine', 'shaft']) M.nodes[k].rotation.x = a; };
    } else {
      const xe = o.bell ?? 1; D = new Duct(contour(xe), { after: 5.2 }); const pc = o.pc ?? 24.7, pa = o.pa ?? 1, sc = 1.05, info = rocketFlow(D, { pc, pa }); console.log('flow', JSON.stringify(info));
      const P = contour(xe), sh = new THREE.Shape([...P.map(p => new THREE.Vector2(p[0], p[2])), ...P.slice().reverse().map(p => new THREE.Vector2(p[0], p[2] + 0.06))]); for (const k of [1, -1]) { const b = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }), paint('#d5402e', { side: THREE.DoubleSide }), L.set); b.position.copy(at); b.position.z -= 0.04; b.scale.set(sc, sc * k, sc); }
      S = new Stream(L.fx, D, { at, scale: sc, max: 4600, pace: 9 }); S.turn = o.turn ?? 0; if (o.y) at.y = o.y; S.tune(); const q = k => [-1.46, ((k + 0.5) / 4 + (Math.random() - 0.5) * 0.06) ** 2]; let i = 0; S.source({ kind: FUEL, share: o.fuel ?? 0.42, place: () => q((i++ % 2) * 2) }); S.source({ kind: OX, share: o.ox ?? 0.58, place: () => q((i++ % 2) * 2 + 1) }); const G = S.fireGrid(-1.5, 0.05, 13, 7, 0.46); L.stream = S; let t = 0;
      step = dt => { t += dt; if (!o.cold && t > (o.light ?? 0.2) && t < (o.light ?? 0.2) + 0.5) S.sparkAt(-1.1, 0.0, 0.2); const k = Math.max(0.10, G.share * 1.2); L.k = (L.k ?? 0) + (Math.min(1, k) - (L.k ?? 0)) * Math.min(1, dt * 7); rocketFlow(D, { pc: 1 + (pc - 1) * L.k, pa, Tc: 1 + 9.5 * Math.min(1, G.share * 1.5) }); S.step(dt, 0.35 + 0.65 * L.k); };
    }
    return { S, update(dt) { step(dt); } };
  },
};
