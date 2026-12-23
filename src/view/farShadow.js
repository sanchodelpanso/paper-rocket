// Shadows of the land itself: mountains and hills cast long shadows over the valleys. The sun's own shadow map (world3d.js)
// only covers the ±80 m around the plane; this is a second one, about 1.6 km wide and wider from high up, holding only the
// ground. It is drawn again a few times a second, since the sun and the camera's surroundings move slowly. The ground, the
// sea and the props read it in their shaders (FAR_GLSL, farShade).
import * as THREE from 'three';

export const LAND_LAYER = 5;       // terrain tiles are on this layer too, so this camera sees nothing else
const SIZE = 2048;
export const farUniforms = {
  uFarMap: { value: null }, uFarMat: { value: new THREE.Matrix4() },
  uFarOn: { value: 0 },            // 0 off (night, no map yet) … 1
  uFarStep: { value: 1 },          // metres per texel
};
export const FAR_GLSL = /* glsl */`
  uniform highp sampler2DShadow uFarMap; uniform mat4 uFarMat; uniform float uFarOn, uFarStep;
  // How much sun reaches a place on the ground, 0..1. n: the surface's normal, both in world space.
  float farShade(vec3 wp, vec3 n) {
    if (uFarOn < 0.01) return 1.0;
    vec3 s = (uFarMat * vec4(wp + n * uFarStep * 1.6, 1.0)).xyz * 0.5 + 0.5;
    vec2 e = abs(s.xy - 0.5) * 2.0; float edge = max(e.x, e.y); if (edge > 0.99 || s.z > 1.0 || s.z < 0.0) return 1.0;
    float t = 1.0 / ${SIZE.toFixed(1)}, v = 0.0; s.z -= 0.0004;
    v += texture(uFarMap, s) * 2.0;
    v += texture(uFarMap, vec3(s.xy + vec2(-1.1, -0.6) * t, s.z)) + texture(uFarMap, vec3(s.xy + vec2(0.6, -1.1) * t, s.z));
    v += texture(uFarMap, vec3(s.xy + vec2(1.1, 0.6) * t, s.z)) + texture(uFarMap, vec3(s.xy + vec2(-0.6, 1.1) * t, s.z));
    return mix(1.0, v / 6.0, uFarOn * (1.0 - smoothstep(0.85, 0.98, edge)));
  }
  // How open a place is, averaged over some metres around it: the soft dark ground under trees and beside walls.
  float farSoft(vec3 wp) {
    if (uFarOn < 0.01) return 1.0;
    vec3 s = (uFarMat * vec4(wp + normalize(wp) * 1.4, 1.0)).xyz * 0.5 + 0.5;
    vec2 e = abs(s.xy - 0.5) * 2.0; float edge = max(e.x, e.y); if (edge > 0.99 || s.z > 1.0 || s.z < 0.0) return 1.0;
    float r = 4.6 / uFarStep / ${SIZE.toFixed(1)}, v = 0.0;
    v += texture(uFarMap, vec3(s.xy + vec2(1.0, 0.2) * r, s.z)) + texture(uFarMap, vec3(s.xy + vec2(-0.2, 1.0) * r, s.z));
    v += texture(uFarMap, vec3(s.xy + vec2(-1.0, -0.2) * r, s.z)) + texture(uFarMap, vec3(s.xy + vec2(0.2, -1.0) * r, s.z));
    v += texture(uFarMap, vec3(s.xy + vec2(1.5, -1.5) * r, s.z)) + texture(uFarMap, vec3(s.xy + vec2(-1.5, 1.5) * r, s.z));
    v += texture(uFarMap, vec3(s.xy + vec2(1.5, 1.5) * r, s.z)) + texture(uFarMap, vec3(s.xy + vec2(-1.5, -1.5) * r, s.z));
    return mix(1.0, v / 8.0, uFarOn * (1.0 - smoothstep(0.85, 0.98, edge)) * (1.0 - smoothstep(1.5, 3.0, uFarStep)));
  }`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class FarShadow {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10); this.cam.layers.set(LAND_LAYER);
    this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true, generateMipmaps: false });
    const d = this.rt.depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.last = 0; this.at = new THREE.Vector3(1e9, 0, 0); this.mid = new THREE.Vector3(); this.half = 0;
    // Made at once, lit all over: a game that starts at night has no map to draw yet, and WebGL draws nothing at all with a
    // material whose shadow map does not exist (the whole land was missing).
    renderer.initRenderTarget(this.rt); const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.rt); renderer.clear(false, true, false); renderer.setRenderTarget(old);
    farUniforms.uFarMap.value = d;
  }
  // Call once a frame before the scene is drawn. sun: direction to the sun; R: the planet's radius.
  update(camera, sun, now, R) {
    const p = camera.position, r = p.length(), alt = r - R, elev = sun.dot(p) / r;
    farUniforms.uFarOn.value = smooth(-0.02, 0.05, elev);
    if (elev < -0.02) return;
    const half = Math.min(4200, 800 + Math.max(0, alt - 150) * 1.1);
    if (now - this.last < 0.35 && p.distanceTo(this.at) < 40 && Math.abs(half / this.half - 1) < 0.15) return;
    this.last = now; this.at.copy(p); this.half = half;
    // The middle: the ground ahead of the camera, so most of the map covers what is in view.
    const up = this.mid.copy(p).divideScalar(r).clone(), f = camera.getWorldDirection(new THREE.Vector3()); f.addScaledVector(up, -f.dot(up)); if (f.lengthSq() > 1e-4) f.normalize();
    const mid = up.clone().multiplyScalar(R).addScaledVector(f, half * 0.6 * (1 - smooth(1500, 6000, alt))).normalize().multiplyScalar(R + 20);
    const c = this.cam, step = 2 * half / SIZE, z = sun.clone().normalize(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    mid.set(Math.round(mid.dot(x) / step) * step, Math.round(mid.dot(y) / step) * step, mid.dot(z));   // whole texels, so edges do not crawl
    const m = new THREE.Vector3().addScaledVector(x, mid.x).addScaledVector(y, mid.y).addScaledVector(z, mid.z), D = half * 1.5 + 400;
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 0; c.far = 2 * D; c.up.copy(y); c.position.copy(m).addScaledVector(z, D); c.lookAt(m); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    farUniforms.uFarMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); farUniforms.uFarStep.value = step;
    const R3 = this.renderer, old = R3.getRenderTarget(), over = this.scene.overrideMaterial, auto = R3.shadowMap.autoUpdate, bg = this.scene.background;
    this.scene.overrideMaterial = this.mat; this.scene.background = null; R3.shadowMap.autoUpdate = false; R3.setRenderTarget(this.rt); R3.clear(true, true, false); R3.render(this.scene, c);
    R3.setRenderTarget(old); this.scene.overrideMaterial = over; this.scene.background = bg; R3.shadowMap.autoUpdate = auto;
  }
}
