// Asia's special ground, painted in both looks (fields.js for the classic one, anime/ground.js): hills cut into steps for rice, whose edges follow the
// height of the ground like the lines on a map, and seas of sand with a light and a dark side to every dune and ripples up close.
// Where they lie comes from sim/asia.js (STEPS, DUNES), so ground, plants and paint agree. Pure GLSL; needs cropHash (cropGround.js).
import * as THREE from 'three';
import { STEPS, DUNES } from '../sim/asia.js';

const f1 = v => (Number.isInteger(v) ? v + '.0' : String(v));
const lin = hex => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const boxes = (name, list, e) => /* glsl */`
  float ${name}(vec2 p) {   // p: latitude, longitude in degrees
    const vec4 B[${list.length}] = vec4[${list.length}](${list.map(b => `vec4(${b.slice(0, 4).map(f1).join(', ')})`).join(', ')});
    const float K[${list.length}] = float[${list.length}](${list.map(b => f1(b[4] ?? 1)).join(', ')});
    float m = 0.0; for (int i = 0; i < ${list.length}; i++) { vec2 q = smoothstep(vec2(${f1(-e)}), vec2(${f1(e)}), vec2(min(p.x - B[i].x, B[i].y - p.x), min(p.y - B[i].z, B[i].w - p.y))); m = max(m, K[i] * q.x * q.y); } return m;
  }`;
// noise: the name of a smooth noise of a vec3 (0 … 1) in the shader around it.
export const asiaGlsl = noise => /* glsl */`${boxes('stepsAt', STEPS, 0.35)}${boxes('duneSea', DUNES, 0.9)}
  vec2 degAt(vec3 g) { return vec2(asin(clamp(g.z, -1.0, 1.0)), atan(g.y, g.x)) * 57.29578; }
  // Rice steps at height h (m): flooded ones that mirror the sky, fresh green, deep green and ripe ones, each behind its little wall of earth.
  vec3 stepsPaint(float h, vec3 w) {
    float z = (h + (${noise}(w * 0.045) - 0.5) * 2.2 + (${noise}(w * 0.19 + 7.0) - 0.5) * 0.5) / 1.75, id = floor(z), f = z - id, aa = clamp(fwidth(z), 0.002, 1.0);
    float t = ${noise}(w * 0.017 + id * 3.7) * 0.62 + cropHash(id) * 0.38;
    vec3 c = mix(${lin('#d9c25a')}, ${lin('#a9cf58')}, smoothstep(0.29, 0.32, t)); c = mix(c, ${lin('#74b04a')}, smoothstep(0.43, 0.46, t)); c = mix(c, ${lin('#a6d8dc')}, smoothstep(0.58, 0.61, t));
    c *= 0.93 + 0.14 * f; c = mix(c, c * 1.14, smoothstep(0.24, 0.15, f) * smoothstep(0.08, 0.14, f));
    c = mix(c, ${lin('#5d7a3c')}, (1.0 - smoothstep(0.09, 0.13 + aa, f)) * 0.9);
    return mix(c, ${lin('#8fb85e')}, smoothstep(0.35, 0.95, aa));
  }
  // Sand: s how much of a dune country it is, rel how far the ground turns to the sun (0 on the level), px metres per pixel.
  vec3 dunePaint(vec3 c, float s, vec3 w, vec2 q, float rel, float px) {
    float n = ${noise}(w * 0.06) - 0.5, dark = smoothstep(0.010, -0.070, rel + n * 0.045), light = smoothstep(0.015, 0.10, rel + n * 0.04);
    c = mix(c, c * vec3(0.76, 0.64, 0.60), dark * s); c = mix(c, c * vec3(1.10, 1.07, 1.0), light * s);
    float r = dot(q, vec2(0.80, 0.60)) + 7.0 * n + 2.4 * ${noise}(w * 0.2 + 3.0), rip = sin(r * 6.2832 / 2.7);
    return c * (1.0 + 0.055 * s * rip * (1.0 - smoothstep(0.25, 1.0, px)));
  }`;
