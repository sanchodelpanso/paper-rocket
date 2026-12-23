// Engine flames. A flame is a soft glowing shell whose shape follows the air outside: near the ground the air squeezes it
// into a slim cone with bright diamonds; in empty space nothing holds it and it opens into a wide, faint bell.
// Colours are premultiplied, so a flame covers a bright sky and still glows on a dark one. In the painted look flames that burn in air
// are drawn as painted fire instead (userData.painted, see anime/materials.js), without the core; the wide bells of light in space stay as they are.
import * as THREE from 'three';
import { PLAIN } from './chunks.js';
import { paintedFire } from './paintedFire.js';

const KINDS = {   // hot core, body, edge · len: flame length per exit radius in air · cover: how solid it looks · slim: stays a narrow beam in space (0 to 1)
  liquid: { a: '#fff6dc', b: '#ffb63a', c: '#ff5a1c', len: 11, cover: 0.9, gain: 2.4 },
  solid: { a: '#fffbe8', b: '#ffcf52', c: '#ff7a1a', len: 14, cover: 1, gain: 2.9 },
  vac: { a: '#f3f6ff', b: '#a9c4ff', c: '#7f7bff', len: 9, cover: 0.45, gain: 1.5 },
  ion: { a: '#d8f4ff', b: '#62b8ff', c: '#3a6cff', len: 10, cover: 0.08, gain: 0.6, slim: 0.66 },
  jet: { a: '#fff3d6', b: '#ffae55', c: '#ff6a2a', len: 6, cover: 0.55, gain: 1.6 },
};
const VERT = proj => /* glsl */`
uniform float uLen, uR, uAir, uT, uPow, uIn; varying float vV, vG; varying vec3 vN, vE;
float prof(float v) {
  float taper = pow(max(0.0, 1.0 - v), 0.62) * (1.0 + 0.16 * v) * (1.0 - 0.10 * sin(v * 21.0) * (1.0 - v));   // squeezed by air
  float wide = 1.0 + 4.2 * pow(v, 0.62);                                                                        // free in space
  return mix(wide, taper, uAir);
}
void main() {
  float v = -position.y, a = atan(position.z, position.x), wob = sin(a * 3.0 + uT * 31.0) * sin(v * 17.0 - uT * 43.0) * 0.05 * v;
  float r = uR * uIn * (prof(v) + wob), e = 0.02, dr = uR * uIn * (prof(min(1.0, v + e)) - prof(max(0.0, v - e))) / (2.0 * e * uLen);
  vec3 d = vec3(cos(a), 0.0, sin(a)), transformed = vec3(d.x * r, -v * uLen, d.z * r); vV = v; vG = a;
  vN = normalize(normalMatrix * normalize(vec3(d.x, dr, d.z)));
  ${proj}
  vE = -mvPosition.xyz;
}`;
const FRAG = /* glsl */`
uniform vec3 uA, uB, uC; uniform float uAir, uT, uPow, uIn, uGain, uCover, uDia; varying float vV, vG; varying vec3 vN, vE;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float face = abs(dot(normalize(vN), normalize(vE))), n = n2(vec2(vG * 2.0 + 7.0, vV * 9.0 - uT * 14.0)) * 0.6 + n2(vec2(vG * 5.0, vV * 22.0 - uT * 30.0)) * 0.4;
  float soft = pow(face, mix(1.5, 0.8, uAir)), tail = 1.0 - smoothstep(mix(0.05, 0.45, uAir), 1.0, vV + (n - 0.5) * 0.35);
  float dia = uDia * pow(0.5 + 0.5 * cos(vV * 34.0 / max(0.4, uIn)), 6.0) * uAir * exp(-vV * 3.0) * 0.9;
  float heat = clamp((1.0 - vV * 1.15) * 0.75 + soft * 0.35 + dia - (n - 0.5) * 0.35, 0.0, 1.0);
  vec3 col = mix(uC, uB, smoothstep(0.12, 0.55, heat)); col = mix(col, uA, smoothstep(0.55, 0.95, heat));
  float a = clamp(soft * tail * (0.75 + 0.5 * n), 0.0, 1.0) * uPow * mix(0.5 * exp(-vV * 1.6) + 0.12, 1.0, uAir);
  gl_FragColor = vec4(col * a * uGain * (1.0 + dia), a * uCover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const shell = new THREE.CylinderGeometry(1, 1, 1, 30, 26, true).translate(0, -0.5, 0), NONE = new THREE.MeshBasicMaterial({ visible: false }), PAINTED = ['liquid', 'solid', 'jet'];

// One flame: an outer shell and a hot core. r: exit radius of the bell (m). It burns along -y from its origin.
export class Flame {
  constructor(kind = 'liquid', r = 0.5, { plain = false } = {}) {
    const K = KINDS[kind]; this.K = K; this.r = r; this.kind = kind; this.group = new THREE.Group(); this.group.visible = false; this.shells = [];
    for (const inner of [1, 0.55]) {
      const u = { uLen: { value: 1 }, uR: { value: r }, uAir: { value: 1 }, uT: { value: 0 }, uPow: { value: 0 }, uIn: { value: inner }, uGain: { value: K.gain * (inner < 1 ? 1.25 : 1) }, uCover: { value: K.cover * (inner < 1 ? 1 : 0.7) }, uDia: { value: K.slim ? 0 : 1 }, uA: { value: new THREE.Color(K.a) }, uB: { value: new THREE.Color(inner < 1 ? K.a : K.b) }, uC: { value: new THREE.Color(inner < 1 ? K.b : K.c) } };
      const make = proj => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT(proj), fragmentShader: FRAG, transparent: true, depthWrite: false, side: inner < 1 ? THREE.FrontSide : THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      const m = new THREE.Mesh(shell, null); m.userData.main = make('#include <project_vertex>'); m.userData.over = make(PLAIN.project_vertex); if (!PAINTED.includes(kind)) { /* as it is */ } else if (inner === 1) { m.userData.main.userData.painted = paintedFire(kind, u); m.userData.over.userData.painted = paintedFire(kind, u, PLAIN.project_vertex); } else m.userData.main.userData.painted = m.userData.over.userData.painted = NONE; m.material = m.userData[plain ? 'over' : 'main']; m.frustumCulled = false; m.renderOrder = inner < 1 ? 6 : 5; m.castShadow = m.receiveShadow = false; m.userData.flame = true; this.shells.push(m); this.group.add(m);
    }
  }
  // power 0..1, air 0..1 (outside pressure against the ground's), t seconds
  set(power, air, t) {
    this.group.visible = power > 0.01; if (power <= 0.01) return; const K = this.K, a = K.slim ?? Math.pow(Math.min(1, air), 0.5), flick = 1 + Math.sin(t * 47) * 0.03 + Math.sin(t * 71 + 1) * 0.025;
    for (const m of this.shells) { const u = m.material.uniforms, i = u.uIn.value; u.uT.value = t % 100; u.uAir.value = a; u.uPow.value = Math.min(1, power * 1.6); u.uLen.value = this.r * K.len * (0.35 + 0.65 * power) * (a * 1 + (1 - a) * 1.5) * (i < 1 ? 0.62 : 1) * flick; }
  }
  over(on) { for (const m of this.shells) m.material = m.userData[on ? 'over' : 'main']; }
}
