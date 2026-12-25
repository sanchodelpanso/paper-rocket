// The sea: drawn per terrain tile on the same grid as the ground (see terrain.js), with each vertex carrying
// its depth below the water (WATER − ground height; negative under land). Because ground and water share the
// triangles, the interpolated depth is exactly zero on the visible shoreline, so shallows, surf and foam line up.
// Look targets: docs/reference/art-target-flight-hud.webp (surf, turquoise shallows, whitecaps) and the planet
// views (deep blue ocean, pale coastal shelves, pack ice around Antarctica).
import { BEND_GLSL } from './bend.js';
import { LOWSKY_GLSL } from './mountains.js';
import * as THREE from 'three';
import { GEO_BASIS } from '../sim/planet.js';
import { EDGE_GLSL } from '../sim/ice.js';
import { SHORE_GLSL } from './shoreGround.js';
import { placeGlsl, placeUniforms } from './placeGround.js';

export const seaTime = { value: 0 };
// Other modules can patch the sea shader too (inlandWater.js blends river mouths into it): each is called with the
// shader after the sea's own changes.
export const seaHooks = [];
const col = hex => ({ value: new THREE.Color(hex) });   // THREE.Color keeps linear values: right for the shader

const NOISE = /* glsl */`
  float sHash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  vec3 sHash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float sNoise(vec3 p) {   // value noise, 0..1
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sHash13(i), sHash13(i + vec3(1, 0, 0)), f.x), mix(sHash13(i + vec3(0, 1, 0)), sHash13(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(sHash13(i + vec3(0, 0, 1)), sHash13(i + vec3(1, 0, 1)), f.x), mix(sHash13(i + vec3(0, 1, 1)), sHash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // Gentle swell: a few long-crested waves, returned as the slope of the surface (world space).
  vec3 sSwell(vec3 p, float t) {
    vec3 g = vec3(0.0);
    const vec3 K0 = vec3(0.21, 0.05, 0.11), K1 = vec3(-0.07, 0.13, 0.19), K2 = vec3(0.33, -0.17, 0.05), K3 = vec3(-0.12, -0.31, 0.29);
    g += K0 * cos(dot(K0, p) + t * 1.1) * 0.55;
    g += K1 * cos(dot(K1, p) - t * 0.9) * 0.55;
    g += K2 * cos(dot(K2, p) + t * 1.7) * 0.22;
    g += K3 * cos(dot(K3, p) - t * 1.9) * 0.16;
    return g;
  }
`;

// The sea's look, live-tunable (landPanel.js, ?land). Depths are in metres below the water.
export const seaLook = {
  uDeep: col('#346e9a'), uMid: col('#4597be'), uShallow: col('#4abdbb'), uShore: col('#9be4d4'), uFoam: col('#f6fcff'),
  uShelf: { value: 0.6 },        // scales every colour depth: bigger = wider pale shelves
  uSurf: { value: 0.95 },        // surf crest lines rolling in to the beach
  uSurfReach: { value: 1.6 },    // how deep the crest lines reach (m)
  uSurfFreq: { value: 1.3 },     // crest lines per metre of depth
  uSurfWidth: { value: 0.22 },   // crest line thickness (share of the gap between lines; varies along a line)
  uLace: { value: 0.85 },        // lacy foam veins in the shallows and behind the crests
  uEdge: { value: 0.32 },        // how far the wavy shoreline wanders out over the water (m of depth)
  uWetSand: col('#d4bd86'),      // sand at the water's edge (the ground paints the same colour, toy.js)
  uSurfSlope: { value: 0.02 },   // surf breaks only where the seabed rises at least this steeply (m per m)
  uBand: { value: 0.3 },         // white foam rim at the waterline (m of depth)
  uCaps: { value: 0.6 },         // whitecaps out at sea
  uGlint: { value: 1.0 },        // sun sparkle
  uMirror: { value: 0.46 }, uSkyC: col('#b2cddb'),   // how much of the pale sky the water mirrors toward the horizon
};
export function seaMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const U = {
    uT: seaTime, uGeo: { value: new THREE.Matrix3().set(...GEO_BASIS) }, ...seaLook,
    uIce: col('#f3f9fd'), uIce2: col('#c9e1f2'), uWind: { value: new THREE.Vector3(0.62, 0.18, -0.76).normalize() },
  };
  m.userData.uniforms = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, placeUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float depth, bed;\nvarying float vDepth, vBed;\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = depth; vBed = bed;\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uT, uShelf, uSurf, uSurfReach, uSurfFreq, uSurfWidth, uSurfSlope, uBand, uCaps, uGlint, uLace, uEdge, uMirror; uniform mat3 uGeo; uniform vec3 uSkyC, uDeep, uMid, uShallow, uShore, uFoam, uIce, uIce2, uWind, uWetSand;
        varying float vDepth, vBed; varying vec3 vW;
        ${NOISE}${EDGE_GLSL}${SHORE_GLSL}${BEND_GLSL}${placeGlsl('sHash13', 'sNoise')}`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${LOWSKY_GLSL}`)
      .replace('#include <color_fragment>', `
        vec3 up = normalize(vW);
        float fw = length(fwidth(vW));                       // metres per pixel here
        float detail = 1.0 - smoothstep(1.2, 7.0, fw);       // fine waves and foam lines fade out from high up
        float d = vDepth;
        // Colour by depth: pale aqua at the shore, turquoise shelf, then blue, then deep blue.
        float sand = sNoise(vW * 0.018);
        vec3 water = mix(uShore, uShallow, smoothstep(0.0, (1.4 + sand * 0.8) * uShelf, d));
        water = mix(water, uMid, smoothstep(1.6 * uShelf, 7.0 * uShelf, d));
        water = mix(water, uDeep, smoothstep(6.5 * uShelf, 17.0 * uShelf, d));
        water *= 0.94 + 0.12 * sNoise(vW * 0.0045 + vec3(0.0, uT * 0.004, 0.0));   // big soft painterly patches

        { float plata = plataAt(normalize(uGeo * vW), sand * 0.6 + sNoise(vW * 0.0052 + 3.0) * 0.4); if (plata > 0.0) water = plataWater(water, plata, 1.6); }   // the brown river at Buenos Aires

        placeAt(normalize(uGeo * vW)); water = placeSea(water, vW, d, fw);   // reefs, sandbanks and the deep hole of a place built by hand

        // Pack ice around Antarctica and in the Arctic: organic warped drift floes with open leads and ice shelves.
        vec3 g = normalize(uGeo * vW);
        float iceZone = smoothstep(-0.866, -0.905, g.z) + smoothstep(0.93, 0.965, g.z);
        float floe = 0.0;
        if (abs(g.z) > 0.838) {   // 57 degrees
          float cover = iceCover(g, d, sNoise(vW * 0.006)) * (1.0 - gPcalm);
          if (cover > 0.001) {
            vec3 bend = (vec3(sNoise(vW * 0.024), sNoise(vW * 0.024 + 17.0), sNoise(vW * 0.024 + 37.0)) - 0.5) * 13.0
                      + (vec3(sNoise(vW * 0.095), sNoise(vW * 0.095 + 7.0), sNoise(vW * 0.095 + 19.0)) - 0.5) * 2.4;
            vec3 q = (vW + bend) / 29.0, ip = floor(q), fp = fract(q);
            float F1 = 9.0, F2 = 9.0; vec3 id1 = vec3(0.0);
            for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec3 o = vec3(float(i), float(j), float(k)), r = o + 0.12 + 0.76 * sHash33(ip + o) - fp;
              float dd = dot(r, r);
              if (dd < F1) { F2 = F1; F1 = dd; id1 = ip + o; } else if (dd < F2) F2 = dd;
            }
            float edge = sqrt(F2) - sqrt(F1) + (sNoise(vW * 0.085) - 0.5) * 0.045, rnd = sHash13(id1 * 1.7 + 3.1);
            float clus = clamp(cover + (sand - 0.5) * 0.28, 0.0, 1.0), gap = mix(0.10, 0.028, clus) + 0.03 * sHash13(id1 + 13.3);
            float present = step(rnd, clus) * smoothstep(gap, gap + 0.038, edge);
            vec3 ice = mix(uIce, uIce2, sHash13(id1 + 7.7) * 0.52) * mix(0.84, 1.0, smoothstep(gap + 0.03, gap + 0.14, edge)) * 1.24;   // as bright as the ice on land
            float far = 1.0 - detail;                          // too small to see from orbit: a soft white wash
            floe = mix(present, cover * 0.8, far);
            water = mix(water, mix(ice, uIce * 1.18, far), floe);
          }
        }

        // The shoreline: the water's edge wanders out over the water by noise (0..uEdge m of depth), painted as wet
        // sand like the ground beside it, so the coast is not a straight line along each ~25 m triangle.
        float open = 1.0 - floe;
        float wob = sNoise(vW * 0.035) - 0.5;
        float edgeN = (0.62 * sNoise(vW * 0.085 + 2.0) + 0.38 * sNoise(vW * 0.27 + 5.0)) * uEdge * detail;
        float dd = d - edgeN;                                  // depth below the wavy edge
        float sandy = (1.0 - smoothstep(-0.02, 0.03, dd)) * step(-1.5, d);
        vec3 sandCol = shoreSand(uWetSand, shoreKind(g), vec3(0.66, 0.66, 0.65), 0.85);                       // sand, shingle or lava, as on the land (toy.js)
        sandCol = mix(sandCol, uIce2, min(iceZone * 1.6, 1.0));
        // Lace: a net of thin foam veins (where a noise crosses its middle), drifting with the water.
        float l1 = 1.0 - abs(2.0 * sNoise(vW * 0.42 + vec3(uT * 0.11, 0.0, -uT * 0.08)) - 1.0);
        float l2 = 1.0 - abs(2.0 * sNoise(vW * 0.95 + vec3(-uT * 0.09, uT * 0.07, 3.0)) - 1.0);
        float lace = smoothstep(0.84, 0.96, max(l1, l2 * 0.98)) * detail;
        // Surf: a few broken crest lines rolling in where the seabed rises, each one lacy and thicker in places, with
        // a trail of lace behind it.
        float phase = d * uSurfFreq + uT * 0.35 + wob * 0.9 + (sNoise(vW * 0.11 + 7.0) - 0.5) * 0.7;
        float c = fract(phase);
        float cw = uSurfWidth * (0.45 + 0.9 * sNoise(vW * 0.05 + 9.0));
        float crest = smoothstep(0.0, 0.04, c) * (1.0 - smoothstep(0.04, 0.04 + cw, c)) * (0.5 + 0.5 * lace + 0.25 * smoothstep(0.6, 0.9, l1));
        crest = max(crest, (1.0 - smoothstep(0.05, 0.45, c)) * lace * 0.7);
        float bed = vBed * 1.2;                                // smooth vertex-averaged seabed slope (m per m)
        crest *= smoothstep(uSurfSlope * 0.4, uSurfSlope, bed) * (1.0 - smoothstep(0.28, 0.5, bed));   // no surf rings on flat shallow bays, nor along a fjord's steep walls
        crest *= (1.0 - smoothstep(uSurfReach * 0.37, uSurfReach, d)) * smoothstep(0.08, 0.2, dd) * smoothstep(0.42, 0.62, sNoise(vW * 0.04 + vec3(uT * 0.04)));
        crest *= 1.0 - gPcalm * smoothstep(0.25, 0.6, dd);
        // White foam at the waterline (thicker and thinner along the shore), then lace in the shallows behind it.
        float band = max(uBand * (0.55 + 0.9 * sNoise(vW * 0.16 + 1.0)), fw * 0.045);   // keep about a pixel of foam rim even from space
        float shore = (1.0 - smoothstep(band * 0.45, band, dd + wob * 0.1)) * (0.8 + 0.2 * sNoise(vW * 0.3));
        shore = max(shore, lace * uLace * (1.0 - smoothstep(0.12, 0.55 + 0.45 * sNoise(vW * 0.06 + 4.0), dd)));
        shore *= (1.0 - sandy) * (1.0 - smoothstep(4.0 + 1.5 * fw, 8.0 + 3.0 * fw, dd / max(bed, 1e-3)));   // metres from the water's edge: flat shallows do not turn white all over
        // Whitecaps: short streaks along the wind, out in open water.
        vec3 wq = vW + uWind * dot(vW, uWind) * -0.8 + uWind * uT * 0.9;
        float caps = smoothstep(0.8, 0.93, sNoise(wq * 0.16)) * smoothstep(0.55, 0.8, sNoise(vW * 0.011 + 4.0)) * smoothstep(4.0, 9.0, d);
        float foam = clamp(max(shore, max(crest * uSurf * detail, caps * uCaps * detail)), 0.0, 1.0) * open;
        water = mix(water, uFoam, foam);
        water = mix(water, sandCol, sandy * open);
        diffuseColor.rgb = water;
        float calm = open * (1.0 - foam) * detail * (1.0 - sandy);   // where the surface ripples and glints
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sl = sSwell(vW, uT) * 0.45 + (vec3(sNoise(vW * 0.45 + uT * 0.3), sNoise(vW * 0.45 + 17.0 - uT * 0.3), sNoise(vW * 0.45 + 31.0)) - 0.5) * 0.1;
          sl -= up * dot(sl, up);
          sl *= 1.0 - 0.8 * smoothstep(0.5, 2.6, fw);            // far off, the swell's long lines would read as rays of light
          normal = normalize(normal - (viewMatrix * vec4(sl * calm, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 V = normalize(vViewPosition);
          vec3 nb = normalize(normal + bendLean(-vViewPosition));   // as the drawn sea leans: at its horizon it mirrors the sky
          float fres = pow(1.0 - clamp(dot(nb, V), 0.0, 1.0), 3.0);
          // The far sea mirrors the sky that stands over its horizon: pale by day, salmon at dusk, dark at night.
          outgoingLight = mix(outgoingLight, outgoingLight * 0.35 + uSkyC * lowSky(-vViewPosition) / max(hemisphereLights[0].skyColor, vec3(1e-3)), fres * uMirror * open * (1.0 - sandy));
          #if NUM_DIR_LIGHTS > 0
            vec3 Hh = normalize(directionalLights[0].direction + V);
            float nh = max(dot(nb, Hh), 0.0);
            // A soft sheen along the sun's path, broken into small sparkles (no big mirror blobs).
            float path = pow(nh, 70.0);
            float streak = smoothstep(0.45, 0.75, sNoise(vW * 0.055 + uWind * uT * 0.05) * 0.6 + sNoise(vW * 0.14 - uWind * uT * 0.08) * 0.4) * (1.0 - smoothstep(4.0, 14.0, fw));
            float sheen = pow(nh, 14.0) * (0.03 + 0.22 * fres) * (0.55 + 1.1 * streak);         // the wide silver path toward the sun
            float glint = path * 0.18 + smoothstep(0.88, 0.97, sNoise(vW * 1.3 + vec3(uT * 0.9, -uT * 0.6, uT * 0.4))) * path * 1.6 * detail;
            // planetSunColor (planetLight.js): golden glint at sunset, none at night.
            outgoingLight += directionalLights[0].color * planetSunColor(planetSunElev(-vViewPosition, directionalLights[0].direction)) * (glint * calm + sheen * open * (1.0 - foam) * (1.0 - sandy)) * uGlint;
          #endif
        }
        #include <opaque_fragment>`);
    for (const f of seaHooks) f(sh);
  };
  return m;
}
