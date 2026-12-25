// The banner behind a plane, drawn: the cloth, the rod with its lead weight, and the ropes. Every point stands where the cloth's own physics put it (sim/banner.js); here it only gets a smooth
// surface and its words. Used by Match Day (view/matchStage.js); any other flight can bring a drawing of its own.
import * as THREE from 'three';
import { TOW, FIRST, KNOT, COLS, ROWS, POINTS, at } from '../sim/banner.js';
import { clamp, smooth } from '../sim/planet.js';
import { space, sunDir } from '../sim/celestial.js';
import { mats, prep, merge } from './toy.js';
import { cord, mesh } from './missionStage.js';

const FINE = 2, C = (COLS - 1) * FINE + 1, ONE = C * ROWS, CW = 1536, CH = 308, ROPE = 9, HEMP = '#5b4a3a';   // FINE: how many drawn columns for each one of the physics; ROPE: points of the drawn rope
const SHADE = [0.44, 0.52, 0.76], SHINE = [1.14, 1.11, 1.04];   // the two flanks of a fold: turned away from the sun (cool, never black) and toward it
const A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// A smooth curve through b and d (Catmull-Rom); a and e are the points before and after them.
const curve = (a, b, d, e, u) => 0.5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u);
// Lays a cord (missionStage.js) along these points.
export function thread(m, pts) {
  const p = m.geometry.attributes.position, d = m.geometry.attributes.aDir;
  pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; A.subVectors(b, a).normalize(); for (let s = 0; s < 2; s++) { p.setXYZ(i * 2 + s, q.x, q.y, q.z); d.setXYZ(i * 2 + s, A.x, A.y, A.z); } }); p.needsUpdate = d.needsUpdate = true;
}

export class Cloth {
  // draw(g, words): paints the words on a canvas of 1536 × 308.
  constructor(parent, draw) {
    this.draw = draw; const n = ONE * 2, uv = new Float32Array(n * 2), idx = [];
    // Two sides, each with its own words: from the left of the plane one reads from the rod to the tail, from the right the other way.
    for (let f = 0; f < 2; f++) for (let i = 0; i < C; i++) for (let j = 0; j < ROWS; j++) { const k = f * ONE + i * ROWS + j, u = i / (C - 1); uv[k * 2] = f ? 1 - u : u; uv[k * 2 + 1] = j / (ROWS - 1); if (i && j) { const a = k - ROWS - 1, b = k - 1, c = k, d = k - ROWS; idx.push(...(f ? [a, d, c, a, c, b] : [a, b, c, a, c, d])); } }
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.col = new Float32Array(n * 3).fill(1);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH; this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.map, vertexColors: true, emissive: '#ffffff', emissiveMap: this.map, emissiveIntensity: 0.3 })); this.mesh.castShadow = true;
    // The rod with the lead that keeps the words upright, the rope, and the two ropes that hold the rod.
    const rod = [prep(new THREE.CylinderGeometry(0.07, 0.07, TOW.high + 0.3, 6), '#f7f3e8'), prep(new THREE.IcosahedronGeometry(0.27, 1).scale(1, 1.35, 1).translate(0, -TOW.high / 2 - 0.3, 0), '#4b5563')]; for (const o of rod) o.deleteAttribute('uv');
    this.rod = mesh(merge(rod), mats.toy); this.rope = cord(Array.from({ length: ROPE }, (_, i) => [i, 0, 0]), HEMP, 0.05); this.arms = [0, 1].map(() => cord([[0, 0, 0], [1, 0, 0]], HEMP, 0.04));
    this.group = new THREE.Group(); this.group.add(this.mesh, this.rod, this.rope, ...this.arms); this.group.traverse(o => { o.frustumCulled = false; }); parent.add(this.group);
    this.words = null; this.near = new Float32Array(POINTS * 3); this.line = Array.from({ length: ROPE }, () => new THREE.Vector3()); this.ends = [0, 1, 2].map(() => new THREE.Vector3());
  }
  write(words) { if (words === this.words) return; this.words = words; const go = () => { this.draw(this.canvas.getContext('2d'), words); this.map.needsUpdate = true; }; go(); document.fonts?.load(`700 100px Fredoka`).then(go, () => {}); }
  // Folds in clear tones, as a painter would set them: in the light of the sun alone such gentle waves would hardly show.
  folds() {
    const { pos, nor, col } = this, end = ((C - 1) * ROWS + (ROWS - 1) / 2) * 3, S = sunDir(space.t, this.sun ||= [0, 0, 0]); A.fromArray(pos, end).normalize(); let k = clamp((A.x * S[0] + A.y * S[1] + A.z * S[2]) * 3, -1, 1); if (Math.abs(k) < 0.6) k = k < 0 ? -0.6 : 0.6;   // along the cloth: does the sun stand toward its tail or its rod?
    for (let i = 0; i < nor.length; i += 3) { const d = (nor[i] * A.x + nor[i + 1] * A.y + nor[i + 2] * A.z) * k, dark = smooth(0.03, 0.09, -d), shine = smooth(0.04, 0.10, d); for (let j = 0; j < 3; j++) col[i + j] = 1 + (SHADE[j] - 1) * dark + (SHINE[j] - 1) * shine; }
  }
  // x: where all the points are (sim/banner.js), in metres from the middle of the Earth. They are drawn from the rod's middle, or the graphics chip could not tell centimetres apart.
  set(x) {
    const { pos, nor, near: q } = this, o = at(0, (ROWS - 1) / 2) * 3, X = x[o], Y = x[o + 1], Z = x[o + 2]; this.group.position.set(X, Y, Z); for (let i = 0; i < q.length; i += 3) { q[i] = x[i] - X; q[i + 1] = x[i + 1] - Y; q[i + 2] = x[i + 2] - Z; }
    for (let i = 0; i < C; i++) {
      const c = Math.min(COLS - 2, Math.floor(i / FINE)), u = i / FINE - c;
      for (let r = 0; r < ROWS; r++) { const a = at(Math.max(0, c - 1), r) * 3, b = at(c, r) * 3, d = at(c + 1, r) * 3, e = at(Math.min(COLS - 1, c + 2), r) * 3, p = (i * ROWS + r) * 3; for (let j = 0; j < 3; j++) pos[p + j] = pos[p + ONE * 3 + j] = curve(q[a + j], q[b + j], q[d + j], q[e + j], u); }
    }
    for (let i = 0; i < C; i++) for (let r = 0; r < ROWS; r++) {
      const a = ((i ? i - 1 : i) * ROWS + r) * 3, b = ((i < C - 1 ? i + 1 : i) * ROWS + r) * 3, d = (i * ROWS + (r ? r - 1 : r)) * 3, e = (i * ROWS + (r < ROWS - 1 ? r + 1 : r)) * 3, p = (i * ROWS + r) * 3, s = p + ONE * 3;
      const ax = pos[b] - pos[a], ay = pos[b + 1] - pos[a + 1], az = pos[b + 2] - pos[a + 2], bx = pos[e] - pos[d], by = pos[e + 1] - pos[d + 1], bz = pos[e + 2] - pos[d + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nor[s] = -(nor[p] = nx / l); nor[s + 1] = -(nor[p + 1] = ny / l); nor[s + 2] = -(nor[p + 2] = nz / l);
    }
    this.folds(); for (const k of ['position', 'normal', 'color']) this.geo.attributes[k].needsUpdate = true;
    const [low, high, knot] = this.ends; low.fromArray(q, at(0, 0) * 3); high.fromArray(q, at(0, ROWS - 1) * 3); knot.fromArray(q, KNOT * 3);
    this.rod.position.addVectors(low, high).multiplyScalar(0.5); this.rod.quaternion.setFromUnitVectors(UP, B.subVectors(high, low).normalize());
    this.line.forEach((v, i) => { const f = i / (ROPE - 1) * KNOT, k = Math.min(KNOT - 1, Math.floor(f)), [a, b, d, e] = [k - 1, k, k + 1, k + 2].map(j => clamp(j, 0, KNOT) * 3), along = j => curve(q[a + j], q[b + j], q[d + j], q[e + j], f - k); v.set(along(0), along(1), along(2)); });
    thread(this.rope, this.line); thread(this.arms[0], [knot, low]); thread(this.arms[1], [knot, high]);
  }
}
