// How trees, plants and houses come and go with distance, without a jump. Nothing appears at once: a thing grows out of the ground
// at the far end of its reach, over a fifth of the way, where it is a few pixels high. And where a model gives way to its lighter
// version, the two are blended pixel by pixel over a stretch of the way (painted leaf trees even turn into each other: anime/foliage.js).
//
// Each instance carries three distances in its tint, in steps of 8 m: tint + 8 × n (a tint itself stays under 8). An instance without them
// is always drawn. terrain.js writes them (codeTint) and hands each mesh what may be seen before it sorts again; the exact distance is
// worked out here, in the shader, for every picture. Read by mats.prop* (toy.js) and their painted twins (anime/materials.js).
//   red    reach: where it has shrunk to nothing. Over 700 m: measured along the ground, and it also shrinks high up (GONE_UP), where the near tiles end
//   green  until: from here on only the lighter version is drawn          blue  from: up to here only the fuller version is drawn
import { Vector3 } from '../../vendor/three/three.core.js';   // by its path: a worker knows no import map (tileWorker.js)
import { R } from '../sim/planet.js';

export const LOD_TREE = 230, LOD_FAR = 450;    // full tree → light tree → a crown of a few triangles (farTree.js), in metres
export const BLEND = 0.8;                      // the change takes the last fifth of the way
export const REACH = 1690;                     // trees and houses are drawn this far, along the ground
export const GONE_UP = [1350, 1750];           // seen from higher up than this, trees shrink away
export const reachLook = { uEye: { value: new Vector3(0, R, 0) } };   // where the camera is (in a shadow pass the shader's own camera is the sun)

const n8 = m => 8 * Math.min(255, Math.max(0, Math.round(m / 8)));
export function codeTint(arr, i, reach = 0, until = 0, from = 0) { arr[3 * i] += n8(reach); arr[3 * i + 1] += n8(until); arr[3 * i + 2] += n8(from); }

const f = x => x.toFixed(3);
export const REACH_GLSL = /* glsl */`
  uniform vec3 uEye;
  // The three distances in an instance's tint; what is left of it is the tint.
  vec3 metresOf(inout vec3 tint) { vec3 m = floor(tint / 8.0) * 8.0; tint -= m; return m; }
  // How tall a thing at this place stands, 0..1.
  float grown(vec3 at, float reach) {
    if (reach < 8.0) return 1.0;
    vec3 r = at - uEye; float d = length(r), k = 1.0;
    if (reach > 700.0) { float h = length(uEye); vec3 n = uEye / h; d = length(r - n * dot(r, n)); k = 1.0 - smoothstep(${f(GONE_UP[0])}, ${f(GONE_UP[1])}, h - ${f(R)}); }
    return k * (1.0 - smoothstep(reach * ${f(BLEND)}, reach, d));
  }
  // Which grains of the picture (0..1) an instance leaves out: those under x and those over y.
  vec2 grainsOf(vec3 at, vec3 m) { float d = distance(at, uEye); return vec2(m.y > 0.0 ? smoothstep(m.y * ${f(BLEND)}, m.y, d) : 0.0, m.z > 0.0 ? smoothstep(m.z * ${f(BLEND)}, m.z, d) : 1.0); }`;
export const GRAIN_GLSL = /* glsl */`
  void grain(vec2 k) { float g = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (g < k.x || g >= k.y) discard; }`;
