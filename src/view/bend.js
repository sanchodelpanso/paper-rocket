// Tiny-world curvature. The planet's physics radius is 6 km, but near the ground it is drawn as if it were much
// smaller: every vertex sinks with the square of its horizontal distance from the camera, so the horizon rounds
// away and things rise over it. The effect fades out with height, so the view from space is the true sphere.
// It only moves vertices on screen: physics, shadows and lighting are unchanged.
import * as THREE from 'three';
import { R } from '../sim/planet.js';

export const LOOK_R = 2600;                          // apparent radius near the ground, metres
const K = 0.5 * (1 / LOOK_R - 1 / R), LO = 150, HI = 900;
const f = x => x.toFixed(10);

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
  mvPosition.xyz -= upV * dot(flatP, flatP) * ${f(K)} * (1.0 - smoothstep(${f(LO)}, ${f(HI)}, camR - ${f(R)}));
}
#endif
gl_Position = projectionMatrix * mvPosition;`);
}

// For shaders that need to know how the drawn ground leans (the sea's mirror): add this to a normal. P: view space position.
export const BEND_GLSL = /* glsl */`
  vec3 bendLean(vec3 P) {
    vec3 c = viewMatrix[3].xyz; float r = length(c); vec3 u = -c / r;
    return (P - u * dot(P, u)) * ${f(2 * K)} * (1.0 - smoothstep(${f(LO)}, ${f(HI)}, r - ${f(R)}));
  }`;

const fade = alt => { const t = Math.min(1, Math.max(0, (alt - LO) / (HI - LO))); return 1 - t * t * (3 - 2 * t); };

// The same sink applied to a world point, for HUD markers that must sit on what is drawn.
export function bendPoint(v, camera) {
  const cr = camera.position.length(), ux = camera.position.x / cr, uy = camera.position.y / cr, uz = camera.position.z / cr;
  const dx = v.x - camera.position.x, dy = v.y - camera.position.y, dz = v.z - camera.position.z, up = dx * ux + dy * uy + dz * uz;
  const drop = (dx * dx + dy * dy + dz * dz - up * up) * K * fade(cr - R);
  v.x -= ux * drop; v.y -= uy * drop; v.z -= uz * drop; return v;
}

// Radius that decides where the horizon is, for hiding tiles beyond it.
export const horizonRadius = alt => 1 / (1 / R + 2 * K * fade(alt));
