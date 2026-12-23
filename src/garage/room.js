// The light inside the garage, for the painted look (anime/glsl.js adds it to every painted material): dim and warm, paler toward the
// open door, with a pool of lamp light under each lamp. The sun still comes in through door, windows and skylights by its own shadow map.
// uRoom is 0 whenever nobody is in the garage, and then nothing here changes a pixel.
import * as THREE from 'three';

const v3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
export const room = {
  uRoom: { value: 0 }, uRoomM: { value: new THREE.Matrix4() },   // how much of it is on · world → the garage's frame (place.js)
  uLamp: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 4.4, 0, 0)) },   // place, strength
  uRoomSun: v3(0, 1, 0), uRoomBox: { value: new THREE.Vector4(0, 2.5, 0, 12.5) }, uRoomOpen: { value: 6 }, uBack: { value: 0 },   // toward the sun · middle and size of the sun's shadow map · how far the door is open (all in the garage's frame) · how dark the back of the hall is, behind the stage (Lesson.dim)
  uRoomDim: v3(0.31, 0.265, 0.27), uRoomDoor: v3(0.56, 0.53, 0.52), uLampCol: v3(0.95, 0.60, 0.30),
};
export const indoor = { beam: 1 };   // how much of the sun's beams the camera sees: none while a wall or the roof is in between (anime/pipeline.js)
export const ROOM_GLSL = /* glsl */`
  uniform float uRoom; uniform mat4 uRoomM; uniform vec4 uLamp[5]; uniform vec3 uRoomDim, uRoomDoor, uLampCol, uRoomSun; uniform vec4 uRoomBox; uniform float uRoomOpen, uBack;
  // How dark it is at w because the light behind the stage is down: 0 … 1.
  float roomDark(vec3 w) { if (uRoom * uBack < 0.01) return 0.0; vec3 p = (uRoomM * vec4(w, 1.0)).xyz; return uBack * smoothstep(3.0, 2.6, p.z) * step(abs(p.x), 9.1) * step(-8.1, p.z); }
  // Changes the light of the shade at w, N: its normal. Returns 1 inside the garage, 0 outside.
  float roomLight(vec3 w, vec3 N, inout vec3 shade) {
    if (uRoom < 0.01) return 0.0; vec3 p = (uRoomM * vec4(w, 1.0)).xyz, n = mat3(uRoomM) * N;
    float k = uRoom * step(abs(p.x), 9.06) * step(-8.06, p.z) * smoothstep(9.4, 7.4, p.z) * step(p.y, 5.5 + (9.0 - abs(p.x)) * 0.356) * step(-0.06, p.y) * (1.0 - step(8.06, p.z) * smoothstep(0.1, 0.4, n.z)); if (k < 0.01) return 0.0;
    float door = smoothstep(-8.0, 8.5, p.z); vec3 c = mix(uRoomDim, uRoomDoor, door * door * (0.65 + 0.35 * n.z));
    for (int i = 0; i < 5; i++) { if (uLamp[i].w <= 0.0) continue; vec3 d = uLamp[i].xyz - p; float r2 = dot(d, d), nl = dot(n, d) / sqrt(r2 + 1e-4); c += uLampCol * uLamp[i].w * (0.62 * smoothstep(-0.10, 0.10, nl) + 0.38 * smoothstep(0.52, 0.60, nl)) / (1.0 + r2 * 0.20); }
    c *= 1.0 - 0.66 * roomDark(w); shade = mix(shade, c, k); return k;
  }
  // The sun in here: from its shadow map as far as that reaches, and beyond it worked out from the open door.
  float roomSun(vec3 w, float map) {
    if (uRoom < 0.01) return map; vec3 p = (uRoomM * vec4(w, 1.0)).xyz; if (abs(p.x) > 9.1 || abs(p.z) > 8.05 || p.y > 5.5 + (9.0 - abs(p.x)) * 0.356 || p.y < -0.06) return map;
    float door = 0.0; if (uRoomSun.z > 0.03) { vec3 q = p + uRoomSun * (8.0 - p.z) / uRoomSun.z; door = smoothstep(uRoomOpen + 0.05, uRoomOpen - 0.05, abs(q.x)) * smoothstep(4.95, 4.85, q.y); }
    vec3 d = p - uRoomBox.xyz; d -= uRoomSun * dot(d, uRoomSun); return mix(map, min(map, door), smoothstep(0.86, 0.96, length(d) / uRoomBox.w)) * (1.0 - 0.9 * roomDark(w));
  }`;
