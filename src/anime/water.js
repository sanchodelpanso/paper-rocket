// The painted sea, on the same meshes as the classic one (terrain.js): each vertex carries its depth under the water.
// Flat bands of colour from the shore out, a bright foam edge with a second, broken line behind it, level brush strokes of
// reflected sky, white dashes for the sun, and pack ice near the poles.
import * as THREE from 'three';
import { PAINT, INFO_OUT, paintUniforms } from './glsl.js';
import { INLAND, WATERPAINT } from './ground.js';
import { inlandLook } from '../view/inlandWater.js';
import { land, water } from './palette.js';
import { EDGE_GLSL } from '../sim/ice.js';
import { SHORE_GLSL } from '../view/shoreGround.js';

const VERT = /* glsl */`
  #define LAMBERT
  attribute float depth; varying float vDepth; varying vec3 vW, vViewPosition;
  #include <common>
  #include <normal_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    vDepth = depth;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <normal_vertex>
    #include <begin_vertex>
    #include <project_vertex>
    vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vViewPosition = -mvPosition.xyz;
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
  }`;
const FRAG = /* glsl */`${INFO_OUT}
  #define LAMBERT
  uniform vec3 diffuse; uniform float opacity; uniform vec3 uSandWet;
  varying float vDepth; varying vec3 vW, vViewPosition;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <normal_pars_fragment>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${PAINT}${INLAND}${WATERPAINT}${EDGE_GLSL}${SHORE_GLSL}
  void main() {
    vec3 up = normalize(vW), V = normalize(vW - uCam); float px = 0.7 * length(fwidth(vW)), dist = length(vViewPosition), e = dot(up, uSun);
    float near = 1.0 - smoothstep(0.5, 2.6, px), mid = 1.0 - smoothstep(1.5, 7.0, px), farK = 1.0 - smoothstep(8.0, 40.0, px);
    vec3 key, shade; dayLight(e, key, shade);
    float n1 = aNoise(vW * 0.085 + 2.0), n2 = aNoise(vW * 0.27 + 5.0), n3 = aNoise(vW * 0.020 + 9.0), n4 = aNoise(vW * 0.0052 + 3.0);
    float di = inlandDist(up), side = smoothstep(0.0, 18.0, di);   // metres to a river's edge; side: 0 there … 1 along the open beach
    float d = vDepth, dd = d - (0.62 * n1 + 0.38 * n2) * 0.32 * mid * side;
    vec3 c = waterBands(clamp(dd / 9.0, 0.0, 1.0) * 0.86 + 0.02 + (n4 - 0.5) * 0.3 * smoothstep(3.0, 12.0, d), (n3 - 0.5) * farK);
    float plata = plataAt(uGeoA * up, n3 * 0.6 + n4 * 0.4); if (plata > 0.0) c = plataWater(c, plata, 1.0);
    c = waterPaint(c, vW, V, up, px, 1.0 - 0.45 * plata);

    // Foam: a full line at the edge, then broken ones rolling in behind it.
    float roll = fract(dd * 0.95 - uTime * -0.10 + (n1 - 0.5) * 0.7), bed = fwidth(d) / max(px, 1e-4);
    float wave = smoothstep(0.0, 0.05, roll) * (1.0 - smoothstep(0.10 + 0.18 * n3, 0.16 + 0.22 * n3, roll)) * smoothstep(0.44, 0.52, n2 * 0.5 + n3 * 0.5) * (1.0 - smoothstep(1.3, 2.4, dd)) * smoothstep(0.10, 0.25, dd) * smoothstep(0.02, 0.042, bed) * (1.0 - smoothstep(0.28, 0.5, bed));
    float rim = max((0.16 + 0.14 * n2) * mix(0.3, 1.0, side), px * 0.045), edge = dd / max(bed, 1e-3), foam = max((1.0 - smoothstep(rim * 0.8, rim, dd)) * (1.0 - smoothstep(3.0 + 1.5 * px, 6.0 + 3.0 * px, edge)), wave * mid * 0.9 * side);   // edge: metres from the water's edge, so that flat shallows do not turn white all over
    vec3 wind = normalize(vec3(0.62, 0.18, -0.76)), wq = vW - wind * dot(vW, wind) * 0.8 + wind * uTime * 0.9;
    foam = max(foam, smoothstep(0.80, 0.86, aNoise(wq * 0.17)) * smoothstep(0.55, 0.7, aNoise(vW * 0.011 + 4.0)) * smoothstep(4.0, 9.0, d) * mid * 0.8);

    // Pack ice.
    vec3 g = uGeoA * up; float floe = 0.0;
    if (abs(g.z) > 0.838) {   // 57 degrees
      float cover = iceCover(g, d, aNoise(vW * 0.006));
      if (cover > 0.001) {
        vec3 q = vW / 23.0, ip = floor(q), fp = fract(q), id = vec3(0.0); float F1 = 9.0, F2 = 9.0;
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec3 o = vec3(float(i), float(j), float(k)), hh = vec3(aHash(ip + o), aHash(ip + o + 31.0), aHash(ip + o + 67.0)), r = o + 0.15 + 0.7 * hh - fp; float a = dot(r, r);
          if (a < F1) { F2 = F1; F1 = a; id = ip + o; } else if (a < F2) F2 = a;
        }
        float edge = sqrt(F2) - sqrt(F1), on = step(aHash(id * 1.7 + 3.1), cover) * smoothstep(0.04, 0.07, edge);
        vec3 ice = mix(vec3(0.93, 0.95, 0.95), vec3(0.66, 0.82, 0.90), max(1.0 - smoothstep(0.09, 0.13, edge), 0.35 * aHash(id + 7.7)));
        floe = mix(cover * 0.8, on, mid); c = mix(c, ice, floe); foam *= 1.0 - floe;
      }
    }
    // The wavy edge, painted as wet sand like the ground beside it; it and the foam taper off toward a river's edge, and the mouth keeps the river's pale water.
    vec3 sand = shoreSand(uSandWet, shoreKind(g), vec3(0.72, 0.73, 0.74), 0.8);
    if (abs(g.z) > 0.86) sand = mix(sand, vec3(0.60, 0.80, 0.89), g.z > 0.0 ? smoothstep(-1.8, -0.5, iceNorth(g)) : smoothstep(0.866, 0.905, -g.z));   // beside ice: wet ice, not sand
    float mouth = 1.0 - smoothstep(-1.0, 14.0 + 20.0 * n3, di); c = mix(c, waterPaint(mouthWater(vW), vW, V, up, px, 1.0), mouth * (1.0 - smoothstep(0.6, 4.5, d)) * 0.95);
    float sandy = (1.0 - smoothstep(-0.02, 0.03, dd)) * step(-1.5, d) * (1.0 - floe); sandy *= smoothstep(-0.5 - 0.5 * px, 0.5 + 0.5 * px, di); foam *= smoothstep(-2.0, 0.5, di);
    c = mix(mix(c, uWaFoam, foam), sand, sandy);
    float sunAt = min(getShadowMask(), farShade(vW, up)) * cloudSun(vW, n3);
    vec3 o = c * mix(shade * 1.25, key, mix(0.25, 1.0, sunAt) * smoothstep(-0.03, 0.05, e));
    o += uWaFoam * key * sunDash(vW, V, up, px) * (1.0 - foam) * (1.0 - sandy) * (1.0 - floe) * 0.85 * sunAt;
    gl_FragColor = vec4(inAir(o, vW, dist, 0.0), 1.0);
    gInfo = info(normalize((viewMatrix * vec4(up, 0.0)).xyz), 0.0);
  }`;

export function waterMaterial() {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, paintUniforms, water, { uSandWet: land.uSandWet, uInlandMap: inlandLook.uInlandMap, uInlandBox: inlandLook.uInlandBox, uInlandAt: inlandLook.uInlandAt });
    sh.vertexShader = VERT; sh.fragmentShader = FRAG;
  };
  m.customProgramCacheKey = () => 'anime-water';
  return m;
}
