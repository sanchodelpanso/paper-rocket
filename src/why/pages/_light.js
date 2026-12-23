// A path made of light, for the ion ship's spiral: a crisp bright line in a soft glow. Its colour tells how far out it runs, waves of light run along it, and
// the end where the engine burns is white hot. Points are in the page's frame; laps: how many times round until here, k: 0 … 1 the colour, on: how strong.
import * as THREE from 'three';

const TONE = /* glsl */`
  vec3 tone(float k) { vec3 c = mix(vec3(0.50, 0.34, 1.0), vec3(0.27, 0.52, 1.0), smoothstep(0.0, 0.22, k)); c = mix(c, vec3(0.24, 0.84, 0.96), smoothstep(0.18, 0.5, k)); c = mix(c, vec3(0.68, 0.97, 0.78), smoothstep(0.48, 0.78, k)); return mix(c, vec3(1.0, 0.88, 0.52), smoothstep(0.76, 1.0, k)); }`;
export class Light {
  constructor(fx, { max = 2600, w = 42, glow = 270, px = 1.5 } = {}) {
    this.fx = fx; this.max = max; this.n = 0; this.P = new Float32Array(max * 6); this.T = new Float32Array(max * 6); this.I = new Float32Array(max * 6); const S = new Float32Array(max * 2), idx = new Uint32Array((max - 1) * 6);
    for (let i = 0; i < max; i++) { S[i * 2] = -1; S[i * 2 + 1] = 1; if (i < max - 1) { const a = i * 2, j = i * 6; idx[j] = a; idx[j + 1] = a + 1; idx[j + 2] = a + 2; idx[j + 3] = a + 1; idx[j + 4] = a + 3; idx[j + 5] = a + 2; } }
    const g = this.g = new THREE.BufferGeometry(), dyn = a => new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', dyn(this.P)); g.setAttribute('aT', dyn(this.T)); g.setAttribute('aI', dyn(this.I)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.u = { uT: { value: 0 }, uEnd: { value: 0 }, uHot: { value: 0 }, uA: { value: 1 }, uFlash: { value: 0 }, uGrey: { value: 0 } };
    const vert = `in vec3 aT, aI; in float aS; uniform float uW; out float vS, vThin; out vec3 vI;
      /*ribbon*/
      void main() { ribbon(position, aT, aS, uW); vS = aS; vI = aI; vThin = thin; }`, frag = main => `in float vS, vThin; in vec3 vI; uniform float uT, uEnd, uHot, uA, uFlash, uGrey; ${TONE}
      void main() { float e = abs(vS), wave = pow(0.5 + 0.5 * cos(6.28318 * (vI.x * 0.94 - uT * 0.42)), 7.0), hot = uHot * exp(-(uEnd - vI.x) * 11.0); vec3 c = mix(tone(vI.y), vec3(0.62, 0.70, 0.86), uGrey); ${main} }`;
    this.parts = [
      { order: 1, u: { uW: { value: glow }, uPx: { value: px * 3 } }, x: { blending: THREE.AdditiveBlending }, f: 'float a = uA * vI.z * exp(-e * e * 4.5) * smoothstep(1.0, 0.8, e) * (0.24 + 0.30 * wave + 0.8 * hot + 0.7 * uFlash) * (1.0 - uGrey) * seen(); if (a < 0.004) discard; col = shown(mix(c, vec3(0.55, 0.85, 1.0), hot), a);' },
      { order: 2, u: { uW: { value: w }, uPx: { value: px } }, x: {}, f: 'float a = uA * vI.z * smoothstep(1.0, 0.5, e) * mix(0.55, 1.0, vThin) * (0.8 + 0.2 * wave) * seen(); if (a < 0.01) discard; col = shown(mix(c, vec3(1.0, 0.99, 0.93), clamp(hot + (0.42 * wave + uFlash) * (1.0 - uGrey), 0.0, 1.0)), a);' },
    ].map(p => { const m = new THREE.Mesh(g, fx.material(vert, frag(p.f), { ...this.u, ...p.u }, p.x)); m.frustumCulled = false; m.renderOrder = p.order; return fx.add({ mesh: m, update() {}, dispose: () => m.material.dispose() }); });
  }
  put(i, x, y, z, laps, k, on) { const j = i * 6, { P, I } = this; P[j] = P[j + 3] = x; P[j + 1] = P[j + 4] = y; P[j + 2] = P[j + 5] = z; I[j] = I[j + 3] = laps; I[j + 1] = I[j + 4] = k; I[j + 2] = I[j + 5] = on; }
  aim(i) { const a = Math.max(0, i - 1) * 6, b = Math.min(this.n - 1, i + 1) * 6, { P, T } = this, j = i * 6; for (let c = 0; c < 3; c++) T[j + c] = T[j + 3 + c] = P[b + c] - P[a + c]; }
  // The end moves along with the ship; every `gap` laps a point stays behind.
  add(x, y, z, laps, k, on, gap = 0.008) { if (this.n >= this.max) return; if (this.n < 2 || laps - this.I[(this.n - 2) * 6] >= gap) this.n++; const i = this.n - 1; this.put(i, x, y, z, laps, k, on); if (i) this.aim(i - 1); this.aim(i); this.u.uEnd.value = laps; this.sync(); }
  sync() { const at = this.g.attributes; at.position.needsUpdate = at.aT.needsUpdate = at.aI.needsUpdate = true; this.g.setDrawRange(0, Math.max(0, this.n - 1) * 6); }
  at(i, out) { const j = i * 6; return out.set(this.P[j], this.P[j + 1], this.P[j + 2]); }
  end() { for (const p of this.parts) this.fx.remove(p); this.g.dispose(); }
}
