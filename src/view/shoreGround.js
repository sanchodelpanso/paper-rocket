// What the beaches are made of, for the sea and the ground in both looks: golden sand in warm lands, grey shingle in the cold (from 40 to 50 degrees
// of latitude; in Europe, which the Gulf Stream warms, from 54 to 61), and Iceland's black lava sand. planet.js has the same rule in shoreCol().
import { PER_DEG } from '../sim/size.js';
export const DEEP_GLSL = /* glsl */`
  // The dark, dense cloud forest round Bogotá (cloudForest in sim/southamerica.js says where it grows): 1 there, 0 from 1100 m on. And the forest along the Congo (the hand-made place of sim/places/afwest.js): 1 within 430 m of its middle, 0 from 820 m on.
  float deepWoods(vec3 g) { return max(smoothstep(0.98324, 0.99320, dot(g, vec3(0.30992, -0.94820, 0.06976))), 0.8 * smoothstep(0.99767, 0.99936, dot(g, vec3(0.93115, 0.36366, 0.02671)))); }`;
export const SHORE_GLSL = /* glsl */`
  vec3 shoreKind(vec3 g) {   // x: grey shingle, y: black sand, z: how much this is Europe. g: a place in the Earth's own axes, unit length
    float la = asin(clamp(g.z, -1.0, 1.0)) * 57.29578, lo = atan(g.y, g.x) * 57.29578;
    float eu = smoothstep(33.0, 36.0, la) * smoothstep(-13.0, -11.0, lo) * (1.0 - smoothstep(45.0, 60.0, lo));
    float isl = step(62.6, la) * (1.0 - step(67.3, la)) * step(-25.8, lo) * (1.0 - step(-12.3, lo));
    return vec3(smoothstep(mix(40.0, 54.0, eu), mix(50.0, 61.0, eu), abs(la)), isl, eu);
  }
  vec3 shoreSand(vec3 sand, vec3 k, vec3 grey, float much) {   // the sand's colour there; grey: how bright shingle is, much: how grey it gets
    sand = mix(sand, vec3(dot(sand, vec3(0.3, 0.55, 0.15))) * grey, k.x * much);
    return mix(sand, vec3(dot(sand, vec3(0.3, 0.55, 0.15))) * vec3(0.33, 0.33, 0.36), k.y);
  }
  // The brown water of the Río de la Plata along the quay of Buenos Aires: 1 at the shore there … 0 a few hundred metres out. n: soft noise 0 … 1.
  float plataAt(vec3 g, float n) {
    if (g.z > -0.545 || g.z < -0.682) return 0.0;
    vec2 p = vec2(atan(g.y, g.x) * 57.29578 + 58.457, asin(clamp(g.z, -1.0, 1.0)) * 57.29578 + 38.317) * vec2(${(PER_DEG * Math.cos(38.317 * Math.PI / 180)).toFixed(2)}, ${PER_DEG.toFixed(2)});   // metres east and north of the city's middle
    vec2 a = vec2(-117.0, -97.0), m = vec2(25.0, -85.0), b = vec2(157.0, 32.0), u = m - a, v = b - m; float far = min(length(p - a - u * clamp(dot(p - a, u) / dot(u, u), 0.0, 1.0)), length(p - m - v * clamp(dot(p - m, v) / dot(v, v), 0.0, 1.0)));
    return 1.0 - smoothstep(4.0, 165.0, far + (n - 0.5) * 120.0);
  }
  vec3 plataWater(vec3 c, float k, float lift) { return mix(c, mix(vec3(0.190, 0.310, 0.310), vec3(0.455, 0.288, 0.112), smoothstep(0.22, 0.80, k)) * lift, smoothstep(0.0, 0.40, k)); }   // blue, then grey, then brown
${DEEP_GLSL}`;
