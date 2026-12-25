// The northern lights as they hang over Tromsø (game/trips/aurora.js): curtains of light that wander and fold, green below, violet above, and their shine on snow and sea.
import * as THREE from 'three';
import { R, WATER, ahead, at, cross, metres, toward, unit } from '../../game/trips/trip.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]);
export const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const NOISE = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`;
// aW: the place of the foot at rest · aS: the way across the curtain · aU: metres along it, its seed · aV: 0 at the foot … 1 at the top, how high it reaches, how high its foot hangs, how bright
const VERT = /* glsl */`
attribute vec3 aS; attribute vec2 aU; attribute vec4 aV; uniform float uT; varying vec3 vP; varying vec4 vC; varying float vFace, vEdge;
float fold(float u, float s) { return 74.0 * sin(u * 0.0046 + uT * 0.062 + s) + 34.0 * sin(u * 0.0125 - uT * 0.115 + s * 2.3) + 13.0 * sin(u * 0.034 + uT * 0.21 + s * 4.1) + 5.0 * sin(u * 0.081 - uT * 0.33); }
void main() {
  float u = aU.x, s = aU.y, d = fold(u, s), slope = (fold(u + 4.0, s) - d) * 0.25; vec3 up = normalize(normal), along = normalize(cross(aS, up));
  float lift = 16.0 * sin(u * 0.0071 - uT * 0.09 + s * 3.0) + 7.0 * sin(u * 0.023 + uT * 0.17);
  vec3 transformed = position + aS * (d + aV.x * 26.0 * sin(u * 0.009 + s)) + up * (aV.z + lift + aV.x * aV.y);
  vec4 w = modelMatrix * vec4(transformed, 1.0); vP = w.xyz; vC = vec4(u, aV.x, s, aV.w); vec3 n = normalize(aS - along * slope), e = normalize(cameraPosition - w.xyz); vFace = abs(dot(mat3(modelMatrix) * n, e)); vEdge = uv.x;
  #include <project_vertex>
}`;
const FRAG = /* glsl */`
uniform float uT, uOn; varying vec3 vP; varying vec4 vC; varying float vFace, vEdge; ${NOISE}
void main() {
  float u = vC.x, v = vC.y, s = vC.z * 17.0, slow = n2(vec2(u * 0.0052 + s, uT * 0.045)), tall = 0.34 + 0.80 * n2(vec2(u * 0.013 - uT * 0.05, s)), y = v / tall;
  // rays: strokes of a dry brush, straight up, each with a height and a light of its own
  float a = n2(vec2(u * 0.055 + uT * 0.10, s + 3.0)), b = n2(vec2(u * 0.19 - uT * 0.16, s + 9.0 + y * 0.4)), c = n2(vec2(u * 0.62, y * 1.3 + s)), ray = mix(0.42 + 0.9 * a, a * b * 2.7 + 0.22 * c, smoothstep(0.03, 0.55, y));
  float foot = smoothstep(0.0, 0.045 + 0.05 * b, v), body = exp(-y * 2.5) * (1.0 - smoothstep(0.62, 1.0, y)), I = foot * body * ray * smoothstep(0.24, 0.72, slow) * smoothstep(0.0, 0.14, vEdge) * smoothstep(1.0, 0.86, vEdge) * vC.w;
  I *= min(2.6, 0.62 / max(0.16, vFace)); I = mix(I, floor(I * 7.0 + 0.5 + (c - 0.5) * 0.9) / 7.0, 0.28);
  vec3 col = mix(vec3(0.42, 1.0, 0.52), vec3(0.10, 0.86, 0.50), smoothstep(0.0, 0.30, y)); col = mix(col, vec3(0.20, 0.52, 0.80), smoothstep(0.30, 0.60, y)); col = mix(col, vec3(0.66, 0.24, 0.82), smoothstep(0.48, 0.92, y)); col += vec3(0.45, 0.05, 0.22) * exp(-abs(v - 0.02) * 60.0);
  float k = I * uOn; if (k < 0.002) discard; gl_FragColor = vec4(col * k, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// ways: each a list of [metres along `way`, metres to the right] from a place, how high its foot hangs, how tall it is, how bright.
export function curtains(parent, home, way, ways) {
  const uT = { value: 0 }, uOn = { value: 0 }, right = cross(way, home), O = V(at(home, 0)), pos = [], nor = [], side = [], U = [], VV = [], uv = [], idx = [], rows = 9; let o = 0;
  const spot = (x, w) => unit(ahead(ahead(home, way, x), right, w));
  ways.forEach(({ pts, foot, tall, gain = 1 }, s) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, w]) => new THREE.Vector3(x, 0, w))), n = Math.round(curve.getLength() / 9), P = curve.getSpacedPoints(n), dirs = P.map(p => spot(p.x, p.z)); let u = 0;
    dirs.forEach((d, i) => { if (i) u += metres(dirs[i - 1], d); const to = i < n ? toward(d, dirs[i + 1]) : toward(dirs[i - 1], d), a = cross(to, d), q = V(at(d, 0)).sub(O); for (let j = 0; j < rows; j++) { const v = (j / (rows - 1)) ** 1.5; pos.push(q.x, q.y, q.z); nor.push(...d); side.push(...a); U.push(u, s * 1.7 + 0.4); VV.push(v, tall, foot, gain); uv.push(i / n, v); if (i && j) { const k = o + i * rows + j; idx.push(k - rows - 1, k - 1, k, k - rows - 1, k, k - rows); } } }); o += dirs.length * rows;
  });
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', pos, 3], ['normal', nor, 3], ['aS', side, 3], ['aU', U, 2], ['aV', VV, 4], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT, uOn }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, defines: { NO_BEND: 1 }, ...GLOW })); m.position.copy(O); m.frustumCulled = false; m.renderOrder = 5; parent.add(m);
  return { mesh: m, set(on, t) { m.visible = on > 0.004; uOn.value = on; uT.value = t % 5000; } };
}

// Their shine on the water round a place: broken streaks that come toward whoever looks, as under every light over the sea.
export function shine(parent, home, way, size = 1500) {
  const uT = { value: 0 }, uOn = { value: 0 }, right = cross(way, home), O = V(at(home, WATER)), n = 64, pos = [], nor = [], idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const d = unit(ahead(ahead(home, way, (i / n - 0.5) * size), right, (j / n - 0.5) * size)), p = V(at(d, WATER + 0.3)).sub(O); pos.push(p.x, p.y, p.z); nor.push(...d); if (i && j) { const k = i * (n + 1) + j; idx.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uT, uOn, uHalf: { value: size / 2 }, uA: { value: V(way) }, uB: { value: V(right) } }, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...GLOW,
    vertexShader: `varying vec3 vP, vN, vL;\nvoid main() { vec3 transformed = position; vL = position; vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal;\n#include <project_vertex>\n}`,
    fragmentShader: `uniform float uT, uOn, uHalf; uniform vec3 uA, uB; varying vec3 vP, vN, vL; ${NOISE}
void main() {
  vec3 to = vP - cameraPosition; float d = length(to); vec3 e = to / d, up = normalize(vN), flat3 = normalize(e - up * dot(e, up)); float graze = 1.0 - abs(dot(e, up));
  float az = atan(flat3.x, flat3.z); vec2 q = vec2(dot(vL, uA), dot(vL, uB));   // the ripples lie on the sea, not round the eye
  float wave = n2(q * vec2(0.11, 0.17) + uT * vec2(0.35, 0.22)) * 0.55 + n2(q * vec2(0.31, 0.24) - uT * vec2(0.3, 0.5)) * 0.45, fine = smoothstep(620.0, 90.0, d);
  float band = 0.30 + 1.1 * smoothstep(0.30, 0.75, n2(vec2(az * 5.0 + uT * 0.02, uT * 0.05 + 2.0))), I = band * mix(0.42, smoothstep(0.42, 0.78, wave), fine) * pow(graze, 3.0) * 0.30 * smoothstep(uHalf, uHalf * 0.6, length(vL)) * smoothstep(4.0, 40.0, d);
  gl_FragColor = vec4(vec3(0.16, 0.86, 0.46) * I * uOn, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })); m.position.copy(O); m.frustumCulled = false; m.renderOrder = 4; parent.add(m);
  return { mesh: m, set(on, t) { m.visible = on > 0.02; uOn.value = on; uT.value = t % 5000; } };
}
