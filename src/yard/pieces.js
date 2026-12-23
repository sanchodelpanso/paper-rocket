// The parts of the rocket as things in the hand: real ones (view/rocketView.js, shared shapes and paint), how big they are when they stand
// by themselves, and the clear glass shapes of the plan.
import * as THREE from 'three';
import { PARTS } from '../sim/parts.js';
import { stand } from '../sim/workshop.js';
import { Fire } from './fire.js';

export const LAY = 29;   // the layer of the unseen boxes that the pointer hits: no camera draws it
const V = new THREE.Vector3(), SIZE = {}, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Where the crane's four ropes hold a part: how far from its middle, and how far below its highest point.
const HOLD = { nose: [0.07, 0.03], fairing: [0.1, 0.04], capsule: [0.3, 0.02], glasssat: [0.8, 0.95], lander: [0.62, 0.62], probe: [0.5, 0.5], booster: [0.62, 0.9] };
export const holdOf = (id, r, k = 1) => { const q = HOLD[id]; return q ? { r: q[0] * k, deep: q[1] * k } : { r: Math.min(1.1, r * 0.8) * k, deep: 0 }; };

export function makeItem(view, id) {
  const it = view.make(id); it.flames = it.flames.map(f => { const n = new Fire(f.kind, f.r); n.group.position.copy(f.group.position); f.group.parent.add(n.group); f.group.removeFromParent(); for (const m of f.shells) for (const k of ['main', 'over']) m.userData[k].dispose(); return n; }); it.g.traverse(o => { if (!o.isMesh) return; o.userData.shared = true; if (!o.userData.flame) o.frustumCulled = true; }); it.state = 'new'; it.size = sizeOf(view, id); if (id === 'booster') it.pair = it.g.children.slice(0, 2); return it;
}
// foot, top: lowest and highest point over the part's own zero · r: half its width
export function sizeOf(view, id) {
  return SIZE[id] ||= (() => { const g = view.make(id, false).g, b = new THREE.Box3(), q = new THREE.Box3(); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); b.union(q.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }); return { foot: b.min.y, top: b.max.y, r: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z), h: PARTS[id].h }; })();
}
// Heights of a list as it is drawn: like stand(), with the fins where they are bolted on.
export function heights(list) {
  const r = stand(list), hang = i => { if (list[i] !== 'fins') return 0; const c = list.slice(i + 1).find(q => !PARTS[q].side), d = c && PARTS[c]; return !c || c === 'solid' ? 0.1 : d.engine && !d.rcs ? d.h : 0; };
  return { h: r.h, ys: r.ys.map((y, i) => y + hang(i)) };
}

// ---------- The plan: clear shapes with a bright edge ----------
const cyl = (r, h, ...more) => ({ p: [[r, 0], [r, h]], lines: [[r, 0], [r, h], ...more] });
const SHAPE = {
  nose: { p: [[1, 0], [0.98, 0.42], [0.88, 1], [0.66, 1.62], [0.34, 2.14], [0.01, 2.4]], lines: [[1, 0]] }, chutepack: cyl(1, 0.6), tank_s: cyl(1, 2.8), tank_l: cyl(1, 7, [1, 3.5]), decoupler: cyl(1, 0.35),
  engine_l: { p: [[0.72, 0], [0.6, 0.35], [0.42, 0.7], [0.28, 0.98], [0.6, 1.06], [0.68, 1.42], [1, 1.5], [1, 1.7]], lines: [[0.72, 0], [1, 1.5], [1, 1.7]] },
  engine_3: { p: [[0.9, 0.62], [1, 0.84], [1, 1.06]], lines: [[1, 0.84], [1, 1.06]], bells: [[0, 0.5], [-0.43, -0.25], [0.43, -0.25]] },
  engine_v: { p: [[0.95, 0], [0.86, 0.5], [0.62, 1.05], [0.36, 1.45], [0.25, 1.62], [0.58, 1.7], [0.64, 1.96], [0.95, 2.02], [0.95, 2.2]], lines: [[0.95, 0], [0.95, 2.02], [0.95, 2.2]] },
  solid: { p: [[0.6, 0], [0.42, 0.34], [0.32, 0.6], [1, 0.72], [1, 5.6]], lines: [[0.6, 0], [1, 0.72], [1, 5.6]] },
  booster: { p: [[0.32, 0], [0.2, 0.32], [0.55, 0.46], [0.55, 5.5], [0.4, 6.05], [0.02, 6.6]], lines: [[0.55, 0.46], [0.55, 5.5]], at: [-1.6, 1.6] },
  fairing_base: { p: [[1, 0], [1.25, 0.3], [1.25, 0.5]], lines: [[1, 0], [1.25, 0.5]] }, fairing: { p: [[1.25, 0], [1.25, 2.4], [1.1, 3.2], [0.76, 3.9], [0.34, 4.3], [0.01, 4.4]], lines: [[1.25, 0]] },
  glasssat: { p: [[0.56, 0], [0.56, 0.95], [0.78, 1.25], [0.3, 1.5], [0.02, 1.9]], lines: [[0.56, 0], [0.56, 0.95]] }, capsule: { p: [[0.94, 0], [1.05, 0.2], [0.42, 1.56], [0.3, 1.75], [0.01, 1.76]], lines: [[1.05, 0.2]] },
  service: { p: [[0.42, 0], [0.28, 0.4], [0.3, 0.7], [1, 0.74], [1, 2]], lines: [[1, 0.74], [1, 2]] }, lander: { p: [[0.75, 0.1], [1.2, 0.35], [1.2, 1.2], [0.8, 1.42], [0.8, 2.1], [0.4, 2.4], [0.01, 2.41]], lines: [[1.2, 0.35], [1.2, 1.2]] },
  probe: { p: [[0.35, 0], [0.6, 0.3], [0.6, 1.3], [0.3, 1.9], [0.01, 1.91]], lines: [[0.6, 0.3], [0.6, 1.3]] },
};
const GEO = {}, U = { uT: { value: 0 } };
function join(list) {   // [geometry, is it a line?]
  const pos = [], nor = [], line = [], ix = []; for (const [g, l] of list) { const n0 = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, k = g.index; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); line.push(l); } if (k) for (let i = 0; i < k.count; i++) ix.push(k.getX(i) + n0); else for (let i = 0; i < p.count; i++) ix.push(n0 + i); g.dispose?.(); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 1)); o.setIndex(ix); return o;
}
function ghostGeo(view, id) {
  return GEO[id] ||= (() => {
    if (id === 'fins') { const g = view.make('fins', false).g, out = []; g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh) out.push([o.geometry.clone().applyMatrix4(o.matrixWorld), 0]); }); return join(out); }
    const S = SHAPE[id], turn = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 36), hoop = (r, y) => new THREE.TorusGeometry(r, 0.032, 5, 40).rotateX(Math.PI / 2).translate(0, y, 0), out = [];
    for (const x of S.at || [0]) { out.push([turn(S.p).translate(x, 0, 0), 0], ...S.lines.map(l => [hoop(l[0], l[1]).translate(x, 0, 0), 1])); }
    for (const [x, z] of S.bells || []) out.push([turn([[0.36, 0], [0.3, 0.2], [0.17, 0.46], [0.13, 0.62]]).translate(x, 0, z), 0], [hoop(0.36, 0).translate(x, 0, z), 1]); return join(out);
  })();
}
const glass = (rim, body, k, a) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { ...U, uRim: { value: new THREE.Color(rim) }, uBody: { value: new THREE.Color(body) }, uBeat: { value: k }, uA: { value: a } },
  vertexShader: `attribute float aLine; varying vec3 vN, vE; varying float vL, vY; void main() { vec3 transformed = position; vL = aLine; vY = position.y; vN = normalize(normalMatrix * normal);
    #include <project_vertex>
    vE = -mvPosition.xyz; }`,
  fragmentShader: `uniform vec3 uRim, uBody; uniform float uT, uBeat, uA; varying vec3 vN, vE; varying float vL, vY;
    void main() { float f = abs(dot(normalize(vN), normalize(vE))), w = max(fwidth(f) * 2.6, 0.13), beat = 0.5 + 0.5 * sin(uT * 4.2), rim = max(vL, 1.0 - smoothstep(w, w * 1.9, f)), run = uBeat * smoothstep(0.12, 0.0, abs(fract(vY * 0.28 - uT * 0.45) - 0.5));
      float a = mix(uA * (0.24 + 0.26 * pow(1.0 - f, 1.5) + uBeat * (0.06 + 0.20 * beat) + 0.25 * run), uA * mix(1.0, 0.75 + 0.25 * beat, uBeat), rim); gl_FragColor = vec4(mix(uBody, uRim, max(rim, run * 0.6)), a);
      #include <colorspace_fragment>
    }`,
});
let calm = null, next = null, thin = null;
export const beat = dt => { U.uT.value = (U.uT.value + dt) % 1000; };
export function makeGhost(view, id) { calm ||= glass('#ffffff', '#a9dcff', 0, 0.95); next ||= glass('#ffe27a', '#ffd35c', 1, 1); const m = new THREE.Mesh(ghostGeo(view, id), calm); m.userData.shared = true; m.castShadow = m.receiveShadow = false; m.renderOrder = 3; m.scale.setScalar(1.004); return m; }
export const setNext = (m, on) => { m.material = on ? next : calm; m.renderOrder = on ? 4 : 3; };
// The glass makes room for the part that is just coming in (one at a time).
export const thinOut = (m, a) => { m.material = thin ||= glass('#ffffff', '#a9dcff', 0, 1); thin.uniforms.uA.value = 0.95 * a; };

// The big parachute of the flight, for the yard. set(f, t): how far it is open (0 a bundle … 1 round), and its flutter. Its lines meet in its zero.
export function canopy(view) {
  const m = view.lib.nodes.chute_main.clone(true), body = m.isMesh ? m : m.getObjectByProperty('isMesh', true), g = new THREE.Group(), w = body.morphTargetInfluences = [...(body.morphTargetInfluences || [])]; m.position.set(0, 0, 0); g.add(m); g.traverse(o => { o.userData = { ...o.userData, shared: true }; o.frustumCulled = false; });
  return { g, set(f, t) { const b = Math.sin(t * 2.3) * 0.5, k = clamp((f - 0.8) * 5, 0, 1); w[0] = clamp(1 - f / 0.12, 0, 1); w[1] = clamp(Math.min(f / 0.12, 1 - (f - 0.12) / 0.3), 0, 1); w[2] = clamp(Math.min((f - 0.12) / 0.3, 1 - (f - 0.42) / 0.5), 0, 1); w[3] = Math.max(0, b) * k; w[4] = Math.max(0, -b) * k; }, end() { g.removeFromParent(); } };
}

// An unseen box for the pointer.
export function grip(w, h, d, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); m.layers.set(LAY); m.position.y = h / 2; parent.add(m); return m; }
export { V };

// Parts that come in a ring or a pair. k: 0 where they belong, 1 far out, −1 huddled together (on the wagon).
export function spread(it, k) {
  if (it.wide === k) return; it.wide = k; const s = it.kidsAt ||= sides(it); if (!s) return; for (const q of s) q.o.position.copy(q.p).addScaledVector(q.d, k < 0 ? k * q.in : k * q.out);
}
function sides(it) {
  if (it.id === 'booster') return it.pair.map(o => ({ o, p: o.position.clone(), d: new THREE.Vector3(Math.sign(o.position.x), 0, 0), in: 0.98, out: 1.9 }));
  if (it.id !== 'fins') return null; const out = [], b = new THREE.Box3(), c = new THREE.Vector3(), q = new THREE.Quaternion(); it.g.updateMatrixWorld(true); const inv = it.g.matrixWorld.clone().invert(); for (let i = 0; i < 4; i++) { const o = it.kids[`fin_${i}`]; if (!o) continue; b.setFromObject(o).getCenter(c).applyMatrix4(inv).setY(0).normalize(); o.parent.getWorldQuaternion(q).premultiply(it.g.getWorldQuaternion(new THREE.Quaternion()).invert()).invert(); out.push({ o, p: o.position.clone(), d: c.clone().applyQuaternion(q), in: 0, out: 1.7 }); } return out;
}
export const mass = id => PARTS[id].dry + (PARTS[id].prop || 0);
