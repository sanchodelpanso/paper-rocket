// Tiny-world curvature. The planet's physics radius is 12 km, but near the ground it is drawn as if it were much
// smaller: every vertex sinks with the square of its horizontal distance from the camera, so the horizon rounds
// away and things rise over it. The effect fades out with height, so the view from space is the true sphere.
// It fades like 1 / (1 + height / H0): that way the horizon sinks with every metre one climbs (8° at 30 m, 15° at 150, 22° at 600, 28° at 1200).
// Before (25 Dec 2026) it was taken back between 150 and 900 m, just where the jet climbs, and the horizon stood still there: no feeling of height.
// It only moves vertices on screen: physics, shadows and lighting are unchanged.
import * as THREE from 'three';
import { R } from '../sim/planet.js';

export const LOOK_R = 2600;                          // apparent radius near the ground, metres
const K = 0.5 * (1 / LOOK_R - 1 / R), H0 = 150, LO = 3000, HI = 12000;   // LO … HI: what is left of it melts away on the way into space
const f = x => x.toFixed(10);

// How much of the bend is left h metres up, for shaders and for numbers.
export const BEND_SHARE = h => `((1.0 - smoothstep(${f(LO)}, ${f(HI)}, ${h})) / (1.0 + max(${h}, 0.0) / ${f(H0)}))`;
export const bendShare = alt => { const t = Math.min(1, Math.max(0, (alt - LO) / (HI - LO))); return (1 - t * t * (3 - 2 * t)) / (1 + Math.max(alt, 0) / H0); };

// Patch the shared projection step once, before any material is compiled. Materials that must not bend
// (the far-away sun) set defines.NO_BEND.
export function installBend() {
  // Not in the sun's shadow pass (its camera is orthographic): there the "camera" is the sun, ~400 m off to the side,
  // and the sink would drop every tree and house below the ground, so nothing cast a shadow unless the sun was high.
  // (The test is three.js's isPerspectiveMatrix written out: some shader materials leave out the chunk defining it.)
  THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace('gl_Position = projectionMatrix * mvPosition;', `
#ifndef NO_BEND
if (projectionMatrix[2][3] == -1.0) {
  vec3 centre = viewMatrix[3].xyz;
  float camR = length(centre);
  vec3 upV = -centre / camR;
  vec3 flatP = mvPosition.xyz - upV * dot(mvPosition.xyz, upV);
  mvPosition.xyz -= upV * dot(flatP, flatP) * ${f(K)} * ${BEND_SHARE(`(camR - ${f(R)})`)};
}
#endif
gl_Position = projectionMatrix * mvPosition;`);
}

// For shaders that need to know how the drawn ground leans (the sea's mirror): add this to a normal. P: view space position.
export const BEND_GLSL = /* glsl */`
  vec3 bendLean(vec3 P) {
    vec3 c = viewMatrix[3].xyz; float r = length(c); vec3 u = -c / r;
    return (P - u * dot(P, u)) * ${f(2 * K)} * ${BEND_SHARE(`(r - ${f(R)})`)};
  }`;

// The same sink applied to a world point, for HUD markers that must sit on what is drawn.
export function bendPoint(v, camera) {
  const cr = camera.position.length(), ux = camera.position.x / cr, uy = camera.position.y / cr, uz = camera.position.z / cr;
  const dx = v.x - camera.position.x, dy = v.y - camera.position.y, dz = v.z - camera.position.z, up = dx * ux + dy * uy + dz * uz;
  const drop = (dx * dx + dy * dy + dz * dz - up * up) * K * bendShare(cr - R);
  v.x -= ux * drop; v.y -= uy * drop; v.z -= uz * drop; return v;
}

// Radius that decides where the horizon is, for hiding tiles beyond it.
export const horizonRadius = alt => 1 / (1 / R + 2 * K * bendShare(alt));
