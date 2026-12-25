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
import { placeGlsl } from '../view/placeGround.js';

const VERT = /* glsl */`
  #define LAMBERT
  attribute float depth, bed; varying float vDepth, vBed; varying vec3 vW, vViewPosition;
  #include <common>
  #include <normal_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    vDepth = depth; vBed = bed;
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
  varying float vDepth, vBed; varying vec3 vW, vViewPosition;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <normal_pars_fragment>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${PAINT}${INLAND}${WATERPAINT}${EDGE_GLSL}${SHORE_GLSL}${placeGlsl('aHash', 'aNoise')}
  uniform float uSeaWave, uSeaFoam; uniform vec3 uWaStorm;
  float web(vec2 p) {   // foam lace: 0 on the threads of a net that never stands still
    vec2 i = floor(p), f = fract(p); float A = 9.0, B = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + 0.5 + 0.42 * sin(uTime * 0.6 + 6.2832 * aHash22(i + o)) - f; float a = dot(r, r); if (a < A) { B = A; A = a; } else if (a < B) B = a; }
    return sqrt(B) - sqrt(A);
  }
  void main() {
    vec3 up = normalize(vW), V = normalize(vW - uCam); float px = 0.7 * length(fwidth(vW)), dist = length(vViewPosition), e = dot(up, uSun);
    float near = 1.0 - smoothstep(0.5, 2.6, px), mid = 1.0 - smoothstep(1.5, 7.0, px), farK = 1.0 - smoothstep(8.0, 40.0, px);
    vec3 key, shade; dayLight(e, key, shade);
    float n1 = aNoise(vW * 0.085 + 2.0), n2 = aNoise(vW * 0.27 + 5.0), n3 = aNoise(vW * 0.020 + 9.0), n4 = aNoise(vW * 0.0052 + 3.0);
    float di = inlandDist(up), side = smoothstep(0.0, 18.0, di);   // metres to a river's edge; side: 0 there … 1 along the open beach
    float d = vDepth, dd = d - (0.62 * n1 + 0.38 * n2) * 0.32 * mid * side;
    vec3 c = waterBands(clamp(dd / 9.0, 0.0, 1.0) * 0.86 + 0.02 + (n4 - 0.5) * 0.3 * smoothstep(3.0, 12.0, d), (n3 - 0.5) * farK);
    float plata = plataAt(uGeoA * up, n3 * 0.6 + n4 * 0.4); if (plata > 0.0) c = plataWater(c, plata, 1.0);
    placeAt(uGeoA * up); c = placeSea(c, vW, d, px);   // reefs, sandbanks and the deep hole of a place built by hand
    // Waves: each side of a wave turned from the eye shows the sky, each side turned to it the deep water. Three tones with brushed edges between them.
    vec2 P = gridAt(vW), P2 = P + (vec2(n3, n4) - 0.5) * 60.0, g2; vec3 A3 = abs(up), T1 = A3.x >= max(A3.y, A3.z) ? vec3(0, 1, 0) : vec3(1, 0, 0), T2 = A3.z > max(A3.x, A3.y) ? vec3(0, 1, 0) : vec3(0, 0, 1);
    float gust = 0.45 + 1.1 * smoothstep(0.25, 0.80, aNoise(vW * 0.0075 + 7.0)), open = smoothstep(0.6, 7.0, d), wavy = uSeaWave * gust * mix(0.30, 1.0, open) * (1.0 - 0.5 * plata) * (1.0 - 0.7 * gPcalm);
    float hh = seaWaves(P2, px, g2); g2 *= 0.62 * wavy; vec3 N = normalize(up - (T1 - up * dot(T1, up)) * g2.x - (T2 - up * dot(T2, up)) * g2.y);
    float smallK = 1.0 - smoothstep(2.0, 9.0, px), lane = texture(uBrush, vec2(P.x * 0.76 + P.y * 0.65, P.y * 0.76 - P.x * 0.65) / vec2(760.0, 260.0)).g - 0.5, blot = texture(uBrush, P / 1300.0).b - 0.5, dab = texture(uBrush, P / vec2(47.0, 38.0)).g - 0.5;
    float fr = pow(1.0 - clamp(dot(N, -V) + 0.10, 0.0, 1.0), 4.0), tq = fr * 1.25 + dab * 0.10 * mid;
    float tone = mix(fr, smoothstep(0.08, 0.15, tq) * 0.26 + smoothstep(0.27, 0.36, tq) * 0.32 + smoothstep(0.52, 0.64, tq) * 0.42, 0.85 * smallK);
    c = mix(c, uWaDark, clamp(open * (0.16 + 0.75 * lane * farK + 0.55 * blot * (1.0 - smoothstep(6.0, 30.0, px))) + open * 0.34 * smoothstep(0.42, 0.16, hh) * smallK * wavy, 0.0, 0.62));   // darker lanes of wind, darker troughs
    vec3 skyR = skyToneAt(up, reflect(V, N), 0.34 + 0.4 * clamp(dot(-V, up), 0.0, 1.0)); c = mix(c, skyR, (0.05 + 0.60 * tone) * (1.0 - 0.45 * plata));
    c = mix(c, uWaShallow * 1.08, open * smallK * wavy * 0.55 * smoothstep(0.50, 0.72, hh) * smoothstep(0.55, 0.15, tone));   // light through the crests

    float storm = uStorm * (1.0 - smoothstep(850.0, 2100.0, uCamAlt)); if (storm > 0.0) c = mix(c, uWaStorm * (0.35 + 2.6 * dot(c, vec3(0.30, 0.59, 0.11))), 0.78 * storm);   // near a storm the sea is slate, too (view/standing.js)

    // Surf: waves come in along the beach. A wave stands up (dark in front), breaks, and leaves lace behind it; the last of it runs up the sand and back.
    vec2 Pw = P + (vec2(n2, aNoise(vW * 0.31 + 17.0)) - 0.5) * 5.0 + (px < 0.4 ? (vec2(aNoise(vW * 1.1), aNoise(vW * 1.1 + 9.0)) - 0.5) * 1.3 : vec2(0.0));   // so that no net looks knotted
    float bed = vBed * 1.2, beach = side * smoothstep(0.004, 0.013, bed) * (1.0 - smoothstep(0.30, 0.55, bed)) * (1.0 - gPcalm * smoothstep(0.05, 0.22, dd)), foam = 0.0, net = 1.0;
    float ph = dd * 0.62 + uTime * 0.085 + (n1 - 0.5) * 0.22 + (n3 - 0.5) * 1.3, u = fract(ph), id = floor(ph), sets = aNoise(vW * 0.016 + id * 7.3), big = smoothstep(0.34, 0.56, sets), zone = beach * mid * big;
    if (mid > 0.0 && d < 9.0) {
      float brk = 1.0 - smoothstep(2.2 + 1.4 * sets, 3.2 + 2.0 * sets, dd);   // 1 where the wave has broken
      net = web(Pw * 0.42); float fine = web(Pw * 1.15 + 3.0);
      c = mix(c, mix(uWaMid, uWaDark, 0.35), zone * smoothstep(0.80, 0.97, u) * smoothstep(0.3, 1.0, dd) * 0.62);
      c = mix(c, uWaShore, zone * (1.0 - smoothstep(0.0, 0.16, u)) * (1.0 - brk) * 0.75);
      float roller = (1.0 - smoothstep(0.05 + 0.07 * n2, 0.09 + 0.10 * n2, u)) * smoothstep(0.0, 0.012, u), torn = 0.03 + 0.42 * (1.0 - smoothstep(0.05, 0.62, u));
      foam = zone * brk * smoothstep(0.02, 0.2, dd) * max(roller, (1.0 - smoothstep(torn * 0.6, torn, min(net, fine + 0.10))) * (1.0 - smoothstep(0.45, 0.75, u)) * 0.92);
      foam = max(foam, zone * (1.0 - brk) * (1.0 - smoothstep(0.012, 0.03, abs(u - 0.02))) * smoothstep(0.52, 0.62, n2) * 0.8);
      c = mix(c, uWaFoam, side * near * (1.0 - plata) * 0.15 * (1.0 - smoothstep(0.03, 0.10, net)) * (1.0 - smoothstep(1.2, 3.4, d)) * smoothstep(0.15, 0.6, dd));   // the net of light on the sand below
    }
    float run = 0.5 + 0.5 * sin(6.2832 * (uTime * 0.085 + (n3 - 0.5) * 1.3)), rim = max((0.10 + 0.13 * n2 + 0.17 * run * beach) * mix(0.3, 1.0, side), px * 0.045), edge = dd / max(bed, 1e-3);
    float rimK = (1.0 - smoothstep(rim * 0.8, rim, dd)) * (1.0 - smoothstep(3.0 + 1.5 * px, 6.0 + 3.0 * px, edge)); foam = max(foam, rimK * (near > 0.0 && d < 9.0 ? mix(1.0, max(1.0 - smoothstep(0.10, 0.30, net), 1.0 - smoothstep(rim * 0.30, rim * 0.45, dd)), near * 0.8) : 1.0));   // edge: metres from the water's edge, so that flat shallows do not turn white all over
    // Whitecaps out at sea: on the highest crests, where the wind blows hardest, with a torn streak behind them.
    float capK = mid * open * uSeaFoam * smoothstep(0.62, 1.15, gust + 0.30 * storm) * (1.0 - 0.8 * gPcalm); if (capK > 0.0) { float cap = smoothstep(0.60, 0.68, hh + (n2 - 0.5) * 0.16); if (cap > 0.0) { float lace = web(Pw * 0.55), thick = 0.30 * smoothstep(0.66, 0.80, hh) - 0.10 * (1.0 - cap); if (px < 0.3) lace = min(lace, web(Pw * 1.7 + 5.0) + 0.10 + 0.3 * px); foam = max(foam, capK * cap * (1.0 - smoothstep(0.10, 0.26, lace - thick))); } }

    // Pack ice: warped organic drift floes of varied sizes with open leads and submerged ice rims.
    vec3 g = uGeoA * up; float floe = 0.0;
    if (abs(g.z) > 0.838) {   // 57 degrees
      float cover = iceCover(g, d, aNoise(vW * 0.006)) * (1.0 - gPcalm);
      if (cover > 0.001) {
        vec3 bend = (vec3(aNoise(vW * 0.024), aNoise(vW * 0.024 + 17.0), aNoise(vW * 0.024 + 37.0)) - 0.5) * 13.0
                  + (vec3(aNoise(vW * 0.095), aNoise(vW * 0.095 + 7.0), aNoise(vW * 0.095 + 19.0)) - 0.5) * 2.4;
        vec3 q = (vW + bend) / 29.0, ip = floor(q), fp = fract(q), id = vec3(0.0); float F1 = 9.0, F2 = 9.0;
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec3 o = vec3(float(i), float(j), float(k)), hh = vec3(aHash(ip + o), aHash(ip + o + 31.0), aHash(ip + o + 67.0)), r = o + 0.12 + 0.76 * hh - fp; float a = dot(r, r);
          if (a < F1) { F2 = F1; F1 = a; id = ip + o; } else if (a < F2) F2 = a;
        }
        float edge = sqrt(F2) - sqrt(F1) + (n1 - 0.5) * 0.045, rnd = aHash(id * 1.7 + 3.1), clus = clamp(cover + (n3 - 0.5) * 0.28, 0.0, 1.0);
        float gap = mix(0.10, 0.028, clus) + 0.03 * aHash(id + 13.3);
        float on = step(rnd, clus) * smoothstep(gap, gap + 0.032, edge);
        float shelf = step(rnd, clus) * smoothstep(max(gap - 0.045, 0.0), gap + 0.01, edge) * (1.0 - on);
        c = mix(c, vec3(0.46, 0.76, 0.84), shelf * mid * 0.55);   // submerged turquoise ice shelf around floe rims
        vec3 ice = mix(vec3(0.93, 0.95, 0.95), vec3(0.68, 0.83, 0.91), max(1.0 - smoothstep(gap + 0.03, gap + 0.09, edge), 0.32 * aHash(id + 7.7)));
        floe = mix(cover * 0.8, on, mid); c = mix(c, ice, floe); foam *= 1.0 - floe;
      }
    }
    // The wavy edge, painted as wet sand like the ground beside it; it and the foam taper off toward a river's edge, and the mouth keeps the river's pale water.
    vec3 sand = shoreSand(uSandWet, shoreKind(g), vec3(0.72, 0.73, 0.74), 0.8);
    if (abs(g.z) > 0.86) sand = mix(sand, vec3(0.60, 0.80, 0.89), g.z > 0.0 ? smoothstep(-1.8, -0.5, iceNorth(g)) : smoothstep(0.866, 0.905, -g.z));   // beside ice: wet ice, not sand
    float mouth = 1.0 - smoothstep(-1.0, 14.0 + 20.0 * n3, di); c = mix(c, waterPaint(placeWater(mouthWater(vW), clamp(-di / 20.0, 0.0, 1.0)), vW, V, up, px, 1.0), mouth * (1.0 - smoothstep(0.6, 4.5, d)) * 0.95);
    float sandy = (1.0 - smoothstep(-0.02, 0.03, dd)) * step(-1.5, d) * (1.0 - floe); sandy *= smoothstep(-0.5 - 0.5 * px, 0.5 + 0.5 * px, di); foam *= smoothstep(-2.0, 0.5, di);
    c = mix(mix(c, uWaFoam, foam), sand, sandy);
    float sunAt = min(getShadowMask(), farShade(vW, up)) * cloudSun(vW, n3);
    vec3 o = c * mix(shade * 1.25, key, mix(0.25, 1.0, sunAt) * smoothstep(-0.03, 0.05, e));
    vec3 Hs = normalize(uSun - V); float glint = pow(max(dot(Hs, normalize(mix(up, N, 0.8))), 0.0), 240.0) * smallK;
    vec3 glintC = uWaFoam * key * mix(vec3(1.0, 0.74, 0.44), vec3(1.0), smoothstep(0.02, 0.25, e));
    o += glintC * max(sunDash(vW, V, up, px), smoothstep(0.30, 0.42, glint)) * (1.0 - 0.95 * gPcalm) * (1.0 - foam) * (1.0 - sandy) * (1.0 - floe) * 0.85 * (1.0 - 0.75 * storm) * sunAt * smoothstep(-0.02, 0.06, e);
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
