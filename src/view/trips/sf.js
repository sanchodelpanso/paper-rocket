// The thunderheads of "The High Road" (game/trips/sf.js): four rows of them at the equator. The clouds themselves are built and drawn in view/standing.js; here is
// what goes with them: rain, the dark sea under it, lightning (when and where: sim/lightning.js) and thunder that comes later the farther away it struck.
import * as THREE from 'three';
import { R, WATER, smooth } from '../../sim/planet.js';
import { Lightning, glow, sheet } from '../../sim/lightning.js';
import { rng } from '../toy.js';
import { PAINT, paintUniforms } from '../../anime/glsl.js';
import { ROW, ROWS, TOWERS, WAY_ON, beside } from '../../game/trips/sf.js';
import { heads, raise, standWith, standing, thunderhead } from '../standing.js';

const BASE = 126, RAIN_H = BASE + 44, WIDE = ROWS.map(r => r[1]);   // metres above the sea: the clouds' feet · where the rain begins, inside the cloud

// ---------- Under a thunderhead ----------
// A curtain of rain: it begins inside the cloud, the wind bends it, and near the sea it spreads.
function rainGeo(rTop, rBot, h, windX, windZ, segs) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 14, true);
  g.translate(0, h / 2, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const f = 1 - y / h;   // 0 up in the cloud … 1 at the sea
    const flare = 1 + 0.24 * Math.pow(Math.max(0, (f - 0.58) / 0.42), 2);
    const curve = f * f;
    pos.setXYZ(i, x * flare + windX * curve * 48, y, z * flare + windZ * curve * 28);
  }
  g.computeVertexNormals();
  return g;
}

const both = (vertexShader, fragmentShader, uniforms, o = {}) => {   // one shader, two looks: PAINTED adds the air between (the clouds in front are put in by anime/materials.js)
  const m = (defines, extra) => new THREE.ShaderMaterial({ uniforms: { ...extra, ...uniforms }, defines, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o }), mat = m({}, {}); mat.userData.painted = m({ PAINTED: 1 }, paintUniforms); return mat;
};
const LOOK = `#include <common>
#ifdef PAINTED
${PAINT}
vec3 seen(vec3 c, vec3 w) { vec3 key, shade; dayLight(dot(normalize(w), uSun), key, shade); return inAir(c * mix(shade * 1.5, key, 0.50), w, distance(uCam, w), max(length(w) - RP, 0.0)); }
#else
vec3 seen(vec3 c, vec3 w) { return c; }
#endif
float h1(float x) { return fract(sin(x * 91.7) * 4375.5); }
float n1(float x, float n) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, n)), h1(mod(i + 1.0, n)), f); }   // comes round again after n`;
const PLACE = `varying vec2 vUv; varying vec3 vN, vW; void main() { vec3 transformed = position; vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal;
  #include <project_vertex>
}`;
// Rain: folds of a grey curtain, falling streaks in it, spray where it meets the sea.
const RAIN = `varying vec2 vUv; varying vec3 vN, vW; uniform float uT, uSeed, uHot;
${LOOK}
void main() {
  vec3 up = normalize(vW), E = cameraPosition - vW, F = normalize(E - up * dot(E, up)); float face = abs(dot(normalize(vN), F)), far = length(E), y = vUv.y;
  float slant = (1.0 - y) * 0.055;
  float x = vUv.x + slant;
  float fold = n1(x * 7.0 + uSeed, 7.0) * 0.55 + n1(x * 19.0 + uSeed * 3.1, 19.0) * 0.30 + n1(x * 41.0 + uSeed * 5.7, 41.0) * 0.15;
  float c = floor(x * 155.0), k = h1(c + uSeed), fall = fract(y * (1.8 + k * 1.4) + uT * (1.25 + 0.65 * k) + k * 9.0);
  float streak = smoothstep(0.0, 0.42, fall) * smoothstep(1.0, 0.65, fall) * (1.0 - abs(fract(x * 155.0) - 0.5) * 2.0) * smoothstep(1900.0, 480.0, far);
  float spray = smoothstep(0.32, 0.0, y) * (0.45 + 0.55 * n1(vUv.x * 13.0 - uT * 0.12 + uSeed, 13.0));
  float topFade = smoothstep(1.0, 0.72, y), botFade = smoothstep(0.0, 0.12, y);
  float body = smoothstep(0.18, 0.78, fold) * 0.56 + 0.14 + 0.28 * streak + 0.18 * spray;
  float a = smoothstep(0.08, 0.82, face) * body * topFade * mix(0.65, 1.0, botFade);
  if (a < 0.006) discard;
  vec3 rainCol = mix(vec3(0.055, 0.082, 0.142), vec3(0.24, 0.30, 0.42), 0.40 * streak + 0.32 * (1.0 - fold) + 0.32 * spray);
  vec3 lit = seen(rainCol, vW) + vec3(0.20, 0.27, 0.46) * uHot * (0.30 + 0.70 * fold + 0.35 * streak) * face * smoothstep(0.0, 0.9, y);   // lit from above, by the cloud
  gl_FragColor = vec4(lit, clamp(a, 0.0, 0.88));
}`;
// The sea under a tower: its shadow, splashes in the rain, rings of foam that the falling air drives outward.
const DARK = `varying vec2 vUv; varying vec3 vN, vW; uniform float uT, uSeed, uHot;
${LOOK}
void main() {
  vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x) / 6.2832 + 0.5;
  float w = n1(a * 11.0 + uSeed, 11.0) * 0.58 + n1(a * 29.0 + uSeed, 29.0) * 0.42;
  float edge = r + (w - 0.5) * 0.26, wet = smoothstep(0.58, 0.24, edge);
  float ring = smoothstep(0.56, 0.36, edge) * smoothstep(0.18, 0.38, edge) * (0.5 + 0.5 * sin(r * 28.0 - uT * 2.6 + w * 6.0));
  float q = h1(floor(p.x * 95.0) + 57.0 * floor(p.y * 95.0) + floor(uT * 6.0) * 0.37);
  float splash = step(0.76, q) * smoothstep(0.44, 0.10, length(fract(p * 95.0) - 0.5)) * smoothstep(1100.0, 260.0, distance(cameraPosition, vW));
  float foam = wet * (0.28 + 0.72 * splash) + ring * 0.34;
  float k = smoothstep(0.95, 0.56, edge) * 0.68; if (k < 0.006) discard;
  vec3 seaCol = mix(vec3(0.024, 0.062, 0.125), vec3(0.42, 0.52, 0.64), clamp(foam * 0.52, 0.0, 0.82));
  vec3 outCol = seen(seaCol, vW) + vec3(0.13, 0.19, 0.34) * uHot * (0.24 + 0.68 * wet + 0.30 * ring);
  gl_FragColor = vec4(outCol, k);
}`;
// A bolt: ribbons that always face the eye, white in the middle, violet round it.
const BOLT_V = `attribute vec3 aDir, aC; varying float vS, vA; void main() { vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position; float w = max(aC.y, length(eye) * 0.00125 * aC.y) * 8.0; vec3 transformed = position + normalize(cross(aDir, eye)) * aC.x * w; vS = aC.x; vA = aC.z;
  #include <project_vertex>
}`;
const BOLT_F = `varying float vS, vA; uniform float uHot;
${LOOK}
void main() {
  float r = abs(vS);
  float core = exp(-r * r * 46.0) * 2.1, halo = pow(max(1.0 - r, 0.0), 2.2) * 0.68;
  float a = (core + halo) * vA * uHot;
  if (a < 0.004) discard;
  vec3 col = vec3(1.0, 0.99, 1.0) * core + vec3(0.50, 0.64, 1.06) * halo;
  gl_FragColor = vec4(col * vA * uHot, 0.0);
}`;
const ADD = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

// From the cloud to the sea, with branches; it leaves the cloud on the side of the gap, where one sees it.
function bolt(r, H, W, out) {
  const pos = [], dir = [], c = [], idx = [], d = new THREE.Vector3();
  const way = (a, n, step, drop, w, depth) => {
    const p = a.clone(), slant = new THREE.Vector3((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8);
    for (let i = 0; i < n; i++) {
      const q = p.clone().addScaledVector(slant, step).add(new THREE.Vector3((r() - 0.5) * step * 1.45, -drop * (0.65 + 0.65 * r()), (r() - 0.5) * step * 1.45));
      d.copy(q).sub(p).normalize();
      const j = pos.length / 3, k0 = w * (1 - 0.55 * i / n), k1 = w * (1 - 0.55 * (i + 1) / n);
      const first = depth === 2 ? Math.min(1, i / 4) : 1 - i / n, last = depth === 2 ? Math.min(1, (i + 1) / 4) : 1 - (i + 1) / n;
      for (const [e, s, k, a_] of [[p, -1, k0, first], [p, 1, k0, first], [q, -1, k1, last], [q, 1, k1, last]]) { pos.push(e.x, e.y, e.z); dir.push(d.x, d.y, d.z); c.push(s, k, a_); }
      idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      if (depth > 0 && i > 1 && r() < (depth === 2 ? 0.46 : 0.32)) way(q, 4 + Math.floor(r() * 4), step * 1.15, drop * 0.52, w * 0.52, depth - 1);
      p.copy(q); if (depth === 2 && p.y < 0) break;
    }
  };
  way(new THREE.Vector3(-out * W * (0.18 + 0.32 * r()), H, (r() - 0.5) * W * 0.72), 54, 7.2, 8.0, 1.75, 2);
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['aDir', dir, 3], ['aC', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx); return g;
}

// From one head to the next, high up, where the plane flies.
function sheetBolt(r, yMin, yMax, W, out) {
  const pos = [], dir = [], c = [], idx = [], d = new THREE.Vector3();
  const way = (a, lead, n, step, w, fork) => {
    const p = a.clone();
    for (let i = 0; i < n; i++) {
      const q = p.clone().addScaledVector(lead, step).add(new THREE.Vector3((r() - 0.5) * step * 1.4, (r() - 0.5) * step * 0.9, (r() - 0.5) * step * 1.4));
      d.copy(q).sub(p).normalize();
      const j = pos.length / 3, fade0 = Math.sin((i / n) * Math.PI), fade1 = Math.sin(((i + 1) / n) * Math.PI);
      const k0 = w * (0.55 + 0.45 * fade0), k1 = w * (0.55 + 0.45 * fade1);
      for (const [e, s, k, a_] of [[p, -1, k0, fade0], [p, 1, k0, fade0], [q, -1, k1, fade1], [q, 1, k1, fade1]]) { pos.push(e.x, e.y, e.z); dir.push(d.x, d.y, d.z); c.push(s, k, a_); }
      idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      if (fork && i > 2 && i < n - 3 && r() < 0.36) {
        const sub = lead.clone().add(new THREE.Vector3((r() - 0.5) * 1.1, (r() - 0.4) * 0.9, (r() - 0.5) * 1.1)).normalize();
        way(q, sub, 4 + Math.floor(r() * 4), step * 0.95, w * 0.52, false);
      }
      p.copy(q);
    }
  };
  const y0 = yMin + (yMax - yMin) * r(), start = new THREE.Vector3(-out * W * 0.45 + (r() - 0.5) * W * 0.4, y0, (r() - 0.5) * W * 0.9);
  const lead = new THREE.Vector3(out * (0.65 + 0.35 * r()), (r() - 0.35) * 0.55, (r() - 0.5) * 0.9).normalize();
  way(start, lead, 20 + Math.floor(r() * 10), 15, 1.6, true);
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['aDir', dir, 3], ['aC', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx); return g;
}

export function dress(m, { trip, play }) {
  const L = new Lightning(rng(77), TOWERS.length); let clouds = null, free = null, hit = -1;
  const build = () => {   // where they stand and what they are made of: the same every time
    clouds = TOWERS.map((T, i) => {
      const r = rng(31 + i * 7), [Z, X] = WAY_ON(T.at);
      // Their heads lean away from the gap on both sides, so that nothing roofs the way through.
      const lean = [T.out * 0.10, 0.24];
      const puffs = thunderhead(r, { W: T.r, H: T.top - BASE - 12, out: T.out, lean, dome: [0.74, 1.08] });   // the jet flies through at about 0.8 of their height: there they have to be as wide as the rule says
      return Object.assign(raise(r, puffs, { at: T.at, base: BASE, X, Z }), { puffs });
    });
    // Lower clouds beside the rows, so that it is a front and not a few towers.
    ROW.forEach((o, i) => {
      for (const s of [-1, 1]) {
        const specs = [
          [o.d - 290, 690, 190, 420],
          [o.d + 120, 1010, 226, 640],
          [o.d + 480, 640, 178, 490],
          [o.d + 850, 850, 212, 550],
        ];
        specs.forEach(([dd, ww, baseW, baseH], k) => {
          const r = rng(400 + i * 19 + k * 3 + s);
          const at = beside(dd + 190 * r(), WIDE[i] + s * (ww + 170 * r()));
          const [Z, X] = WAY_ON(at);
          clouds.push(raise(r, thunderhead(r, { W: baseW + 50 * r(), H: baseH + 240 * r() * r(), out: s, lean: [s * 0.08, 0.20], big: false }), { at, base: BASE - 6 + 14 * r(), X, Z }));
        });
      }
    });
    free = []; for (let k = -2; k <= ROW.length; k++) for (const u of [0, 0.5]) { const a = ROW[Math.min(ROW.length - 1, Math.max(0, k))].at, b = ROW[Math.min(ROW.length - 1, Math.max(0, k + 1))].at, p = new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), u).normalize().multiplyScalar(R + 260); free.push({ c: p, r: 340 }); }
    free.push({ c: new THREE.Vector3(...ROW[1].at).lerp(new THREE.Vector3(...ROW[2].at), 0.5).normalize().multiplyScalar(R + 200), r: 3100 });   // the front stands alone: a small fair cloud between its feet would be as black as they are
  };
  trip(m, { goods: [{ what: 'crate', field: 'sf', out: 'box' }], extras: [G => {
    if (!clouds) build(); const uT = { value: 0 }, all = new THREE.Group(), mid = new THREE.Vector3(...ROW[1].at).multiplyScalar(R + 850); G.add(all);
    const rowPts = ROW.map(o => new THREE.Vector3(...o.at).multiplyScalar(R + 850));
    const list = TOWERS.map((T, i) => {
      const r = rng(900 + i), g = new THREE.Group(), at = new THREE.Vector3(...T.at), W = T.r, uHot = { value: 0 }, uSeed = { value: i * 1.7 }, [Z, X] = WAY_ON(T.at); g.position.copy(at).multiplyScalar(R + WATER); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...X), at, new THREE.Vector3(...Z).negate())); all.add(g);
      const body = heads(clouds[i].puffs.map(([x, y, z, ...o]) => [x, y, -z, ...o]), T.top - BASE, { storm: 1 }); body.position.y = BASE - WATER; g.add(body);
      const wx = T.out * 0.65, wz = -0.55;
      const wet = new THREE.Mesh(rainGeo(W * 0.94, W * 0.78, RAIN_H, wx, wz, 40), both(PLACE, RAIN, { uT, uSeed, uHot }));
      const core = new THREE.Mesh(rainGeo(W * 0.54, W * 0.42, RAIN_H, wx * 0.85, wz * 0.85, 28), both(PLACE, RAIN, { uT, uSeed: { value: i * 2.9 + 4 }, uHot }));
      wet.position.x = core.position.x = T.out * W * 0.12;
      const dark = new THREE.Mesh(new THREE.CircleGeometry(W * 2.15, 48).rotateX(-Math.PI / 2).translate(T.out * W * 0.34, 2.4, -18), both(PLACE, DARK, { uT, uSeed, uHot }, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); dark.renderOrder = -1; g.add(dark, core, wet);
      const bolts = [0, 1, 2].map(() => { const b = new THREE.Mesh(bolt(r, BASE + 88, W, T.out), both(BOLT_V, BOLT_F, { uHot }, ADD)); b.frustumCulled = false; b.visible = false; b.renderOrder = 6; g.add(b); return b; });
      const sheets = [0, 1].map(() => { const b = new THREE.Mesh(sheetBolt(r, BASE + 150, T.top - BASE - 90, W, T.out), both(BOLT_V, BOLT_F, { uHot }, ADD)); b.frustumCulled = false; b.visible = false; b.renderOrder = 6; g.add(b); return b; });
      return { T, g, at, body, bolts, sheets, uHot, d: 1e9, inside: new THREE.Vector3(0, 200, 0), light: new THREE.Vector3() };
    });
    const booms = [], ahead = new THREE.Vector3(), to = new THREE.Vector3();
    return { group: all, at: mid, far: 12000, state: () => 'open', step: (dt, t, plane, camera) => {
      uT.value = t % 1000; let near = 1e9; for (const p of rowPts) near = Math.min(near, camera.position.distanceTo(p)); standing.storm = 1 - smooth(1700, 4600, near);
      for (const o of list) { o.d = o.g.position.distanceTo(camera.position); o.g.visible = o.d < 6800; }
      // Lightning: near ones more often, and rather where one looks. A tower somebody flies into answers at once.
      camera.getWorldDirection(ahead); const want = i => { const o = list[i]; return o.g.visible ? (to.subVectors(o.g.position, camera.position).dot(ahead) > 0 ? 1 : 0.2) / (500 + o.d) : 0; };
      if (hit >= 0 ? L.strike(t, hit) : L.step(t, want)) {
        const o = list[L.i], k = L.count, high = k % 3 === 2 && hit < 0, up = high ? 620 + (k * 0.618 % 1) * 340 : 210 + (k * 0.618 % 1) * 270, a = k * 2.4;
        o.inside.set(Math.cos(a) * o.T.r * 0.42 + o.T.out * o.T.r * 0.10, Math.max(25, up - (BASE - WATER)), Math.sin(a) * o.T.r * 0.42); o.light.copy(o.inside).setY(up).applyQuaternion(o.g.quaternion).add(o.g.position);
        for (const q of list) { q.bolts.forEach((b, j) => { b.visible = q === o && !high && j === k % 3; }); q.sheets.forEach((b, j) => { b.visible = q === o && high && j === k % 2; }); }
        if (o.d < 2500 && hit < 0) booms.push({ t: t + o.d / 343, d: o.d });   // sound takes 3 s for a kilometre
      }
      hit = -1; const age = L.age(t), hot = glow(age);
      list.forEach((o, i) => { const h = i === L.i ? hot : 0, u = o.body.material.userData; o.uHot.value = h; if (h < 0.01) for (const b of [...o.bolts, ...o.sheets]) b.visible = age < 0.1 && b.visible; if (u.uHot) u.uHot.value = h; if (u.uFlashPos) u.uFlashPos.value.copy(o.inside); });
      const o = list[L.i], f = standing.flash[0]; if (o && hot > 0) f.set(o.light.x, o.light.y, o.light.z, hot); else f.w = 0; standing.boltFlash = o ? 0.34 * sheet(age) * (1 - smooth(950, 3300, o.d)) : 0;
      while (booms.length && (t > booms[0].t || t < booms[0].t - 20)) { const b = booms.shift(), v = 1 - Math.max(0, b.d - 500) / 2200; play('whoomph', 0.55 * v, 0.36); play('crash', 0.10 * v * v, 0.4); }
    } };
  }] });
  standWith(m.view, () => { if (!clouds) build(); return [clouds, free, 1]; });
  m.clouds = -0.35;
  m.on((type, d) => { if (type === 'storm') { hit = TOWERS.indexOf(d); play('crash', 0.35, 0.55); play('whoomph', 0.8, 0.5); } if (type === 'unload') play('paper', 0.7); });
}
