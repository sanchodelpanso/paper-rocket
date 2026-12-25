// Paper ribbons that stream with a wind: the jet streams of Mission 3 (blue up, orange down) and the crosswind of Mission 7.
// A ribbon runs straight along the wind, over and over: it grows out of nothing, streams past and thins away. It always
// turns its flat side to the eye. An arrow head leads, so the way the wind blows can be read from a still picture.
import * as THREE from 'three';

const SEG = 14;
const VERT = /* glsl */`
attribute vec3 aWay; attribute vec4 aSeed; attribute vec2 aC; uniform float uT, uFlow, uRange, uSway, uWide; varying vec2 vC; varying float vL;
void main() {
  float ph = fract(aSeed.x + uFlow * aSeed.y / uRange), live = smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.78, 1.0, ph)) * (1.0 - smoothstep(850.0, 1200.0, length(cameraPosition - position)));   // far ones would be hairlines
  float y = (ph - 0.5) * uRange + (aC.y - 1.0) * aSeed.z;   // along the wind; aC.y 1 is the tip
  float body = smoothstep(0.0, 0.3, aC.y) * 0.62, arrow = aC.y > 0.795 ? (1.0 - aC.y) / 0.205 * 1.9 : body, w = aSeed.w * uWide * live * (aC.y > 0.795 ? arrow : body);
  vec3 mid = position + aWay * y, eye = cameraPosition - mid, side = cross(aWay, eye); side /= max(length(side), 1e-3);
  float bend = (sin(y * 0.055 + aSeed.x * 40.0) * 3.4 + sin(y * 0.13 + uT * 1.3 + aSeed.x * 17.0) * 0.8) * uSway;
  vec3 transformed = mid + side * (aC.x * w + bend);
  #include <project_vertex>
  vC = aC; vL = 0.86 + 0.14 * cos(y * 0.055 + aSeed.x * 40.0);
}`;
const FRAG = /* glsl */`
uniform vec3 uA, uB; uniform float uDay; varying vec2 vC; varying float vL;
void main() {
  float mid = 1.0 - smoothstep(0.2, 0.5, abs(vC.x)); vec3 c = mix(uA, uB, mid * (vC.y > 0.795 ? 0.0 : 0.85));
  gl_FragColor = vec4(c * vL * uDay * 1.05, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// good: a wind that helps (blue), or one to beware of (orange).
export const PUSH = { good: ['#4aa8ee', '#c9ebff'], bad: ['#f08a35', '#ffd9a6'] };

export class Ribbons {
  // list: [{ p: [x, y, z] in the world, way: where the wind blows (unit), phase: 0 … 1, pace: a little faster or slower than the rest, length, half: half its width (m) }]
  // range: how far one streams before it starts again (m) · sway: how much they snake
  constructor(list, colors, { range = 150, sway = 1, uT = { value: 0 } } = {}) {
    const base = [], way = [], seed = [], corner = [], idx = []; let v = 0;
    for (const o of list) {
      for (let i = 0; i <= SEG; i++) for (const c of [-1, 1]) { base.push(...o.p); way.push(...o.way); seed.push(o.phase, o.pace, o.length, o.half); corner.push(c, i / SEG); }
      for (let i = 0; i < SEG; i++) { const j = v + 2 * i; idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3); } v += 2 * (SEG + 1);
    }
    const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', base, 3], ['aWay', way, 3], ['aSeed', seed, 4], ['aC', corner, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(idx);
    this.u = { uT, uFlow: { value: 0 }, uRange: { value: range }, uSway: { value: sway }, uWide: { value: 1 }, uA: { value: new THREE.Color(colors[0]) }, uB: { value: new THREE.Color(colors[1]) }, uDay: { value: 1 } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide })); m.frustumCulled = false; m.matrixAutoUpdate = false;
  }
  // How far the wind has blown since the start (m).
  set flow(m) { this.u.uFlow.value = m; }
  get flow() { return this.u.uFlow.value; }
  set day(k) { this.u.uDay.value = k; }
  set wide(k) { this.u.uWide.value = k; }   // 0 thins them all away
  // Put ribbon i somewhere else (for a wind that travels with the plane).
  move(i, p, way) {
    const a = this.mesh.geometry.attributes, n = 2 * (SEG + 1); for (let j = i * n; j < (i + 1) * n; j++) { a.position.setXYZ(j, p[0], p[1], p[2]); a.aWay.setXYZ(j, way[0], way[1], way[2]); } a.position.needsUpdate = a.aWay.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
