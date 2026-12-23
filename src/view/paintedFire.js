// Fire as it is painted: a cream-white heart, yellow, orange, a ragged red rim, with edges as crisp as a brush's (like the fire in the lessons).
// The flames of the flights (flame.js) wear it in the painted look, the rockets of the yard (yard/fire.js) always.
import * as THREE from 'three';

export const TONES = {   // from the heart to the rim · a: how much it covers
  liquid: { c: ['#fff8dc', '#ffdc5e', '#ff9d2e', '#ee4f1c'], a: 1 }, solid: { c: ['#fffbe6', '#ffe277', '#ffac3a', '#f2601f'], a: 1 }, jet: { c: ['#fff6dc', '#ffd06a', '#ff983c', '#ea5a24'], a: 0.9 },
  vac: { c: ['#ffffff', '#cfe0ff', '#93b2ff', '#7d7bf0'], a: 0.86 }, ion: { c: ['#f1fcff', '#a4e2ff', '#5fb4ff', '#3f74f2'], a: 0.62 },
};
const VERT = `uniform float uLen, uR, uAir, uT; varying float vV, vG; varying vec3 vN, vE;
  float prof(float v) { float taper = pow(max(0.0, 1.0 - v), 0.5) * (1.0 + 0.30 * v) * (1.0 - 0.09 * sin(v * 19.0) * (1.0 - v)), wide = 1.0 + 3.4 * pow(v, 0.7); return mix(wide, taper, uAir); }
  void main() { float v = -position.y, a = atan(position.z, position.x), wob = (sin(a * 2.0 + uT * 23.0) * sin(v * 11.0 - uT * 31.0) + 0.6 * sin(v * 23.0 - uT * 52.0 + a)) * 0.07 * v, r = uR * (prof(v) + wob), e = 0.02, dr = uR * (prof(min(1.0, v + e)) - prof(max(0.0, v - e))) / (2.0 * e * uLen);
    vec3 d = vec3(cos(a), 0.0, sin(a)), transformed = vec3(d.x * r, -v * uLen, d.z * r); vV = v; vG = a; vN = normalize(normalMatrix * normalize(vec3(d.x, dr, d.z)));
    #include <project_vertex>
    vE = -mvPosition.xyz; }`;
const FRAG = `uniform vec3 uC[4]; uniform float uAir, uT, uPow, uA; varying float vV, vG; varying vec3 vN, vE;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() { float f = abs(dot(normalize(vN), normalize(vE))), q = sqrt(max(0.0, 1.0 - f * f)), n = n2(vec2(vG * 1.7 + 9.0, vV * 6.0 - uT * 9.0)) * 0.62 + n2(vec2(vG * 4.1, vV * 15.0 - uT * 21.0)) * 0.38;
    float heat = 1.02 - q * (0.62 + 0.42 * vV) - pow(vV, 1.25) * 0.86 + (n - 0.5) * (0.28 + 1.05 * vV) - (1.0 - uPow) * 0.35, w = fwidth(heat) * 0.9 + 0.004; if (heat < 0.0) discard;
    vec3 c = uC[3]; c = mix(c, uC[2], smoothstep(0.13 - w, 0.13 + w, heat)); c = mix(c, uC[1], smoothstep(0.32 - w, 0.32 + w, heat)); c = mix(c, uC[0], smoothstep(0.54 - w, 0.54 + w, heat));
    gl_FragColor = vec4(c, uA * smoothstep(0.0, w * 2.0, heat) * mix(0.35 + 0.65 * smoothstep(0.1, 0.6, heat) * (1.0 - 0.5 * vV), 1.0, uAir) * min(1.0, uPow * 3.0));
    #include <colorspace_fragment>
  }`;

// u: the numbers of the flame (uLen, uR, uAir, uT, uPow), shared with whoever sets them · project: other code for `project_vertex` (chunks.js)
export function paintedFire(kind, u, project = null) {
  const K = TONES[kind] || TONES.liquid; return new THREE.ShaderMaterial({ uniforms: { uLen: u.uLen, uR: u.uR, uAir: u.uAir, uT: u.uT, uPow: u.uPow, uA: { value: K.a }, uC: { value: K.c.map(c => new THREE.Color(c)) } }, vertexShader: project ? VERT.replace('#include <project_vertex>', project) : VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
}
