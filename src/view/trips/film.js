// A long exposure, for real: every picture the game draws while the shutter is open is added up, as light adds up on a film. What moves is drawn as a trace, and whoever shakes the camera has the shake in the picture.
import * as THREE from 'three';

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Film {
  constructor() {
    this.cam = new THREE.Camera(); const quad = m => { const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; }, off = { depthTest: false, depthWrite: false };
    this.add = new THREE.ShaderMaterial({ ...off, uniforms: { tNow: { value: null }, uK: { value: 0 } }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: FULL, fragmentShader: 'varying vec2 vUv; uniform sampler2D tNow; uniform float uK; void main() { vec3 c = texture2D(tNow, vUv).rgb; gl_FragColor = vec4(pow(c, vec3(2.2)) * uK, uK); }' });
    this.look = new THREE.ShaderMaterial({ ...off, uniforms: { tSum: { value: null } }, vertexShader: FULL, fragmentShader: 'varying vec2 vUv; uniform sampler2D tSum; void main() { vec3 c = texture2D(tSum, vUv).rgb; c = 1.0 - exp(-c * 1.15); float g = dot(c, vec3(0.3, 0.6, 0.1)); c = mix(vec3(g), c, 1.12); gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }' });
    this.a = quad(this.add); this.b = quad(this.look); this.size = new THREE.Vector2(); this.light = 0;
  }
  // Called after the world has been drawn. light: how much there is on the film now (0 … 1), start: a new one; then the film is shown instead of the world.
  run(r, light, start, gain = 2.0) {
    const { width: w, height: h } = r.getDrawingBufferSize(this.size), auto = r.autoClear; if (!this.sum || this.sum.width !== w || this.sum.height !== h) { this.free(); this.sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); this.now = new THREE.FramebufferTexture(w, h); this.now.minFilter = this.now.magFilter = THREE.LinearFilter; start = true; this.light = light > 0.99 ? 0 : light; }
    r.autoClear = false;
    if (start) { r.setRenderTarget(this.sum); const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.setClearColor(c, a); r.setRenderTarget(null); this.light = 0; }
    const more = light - this.light; if (more > 0) { r.copyFramebufferToTexture(this.now); this.add.uniforms.tNow.value = this.now; this.add.uniforms.uK.value = more * gain; r.setRenderTarget(this.sum); r.render(this.a, this.cam); r.setRenderTarget(null); this.light = light; }
    this.look.uniforms.tSum.value = this.sum.texture; r.render(this.b, this.cam); r.autoClear = auto;
  }
  free() { this.sum?.dispose(); this.now?.dispose(); this.sum = this.now = null; }
}
