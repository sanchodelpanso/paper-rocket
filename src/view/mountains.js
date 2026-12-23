// How the mountains are painted and lit in the ground shader (toy.js), after docs/reference/art-target-andes.webp.
// Paint: every rock facet has one tone of its own with faint painted strokes laid along its slope (assets/textures/rock.jpg);
// dark, taupe and red-brown layers with thin pale seams run through the walls and break at every facet; snow with ragged
// painted edges on the summits, on ledges and in the gullies; golden grass, loose stones under the walls and footpaths on the
// valley floors. Light: strong warm sun, soft neutral shade that thins out in the gullies (the baked shading bytes in
// `relief`), warm light bounced up from the valley, and the land's own shadows (farShadow.js).
import * as THREE from 'three';
import { iceGlsl, ICE_SNOW } from './iceGround.js';
import { canyonGlsl } from './canyonGround.js';

const tex = (file, raw) => {   // a neutral grey until the picture is in, and for good if it is missing; raw: numbers, not a painting
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1), u = { value: t }; t.needsUpdate = true;
  new THREE.TextureLoader().load(`assets/textures/${file}`, x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (raw) x.flipY = false; u.value = x; }, undefined, () => {}); return u;
};
const col = h => ({ value: new THREE.Color(h) });
// The air between: distant land, trees and houses grow paler and a little bluer. Near the ground only; the sky has its own.
export const hazeLook = { uHaze: { value: 0.6 }, uHazeM: { value: 700 }, uHazeC: col('#e6eef6') };
// The colour of the sky low over the horizon, looking toward P (view space): pale by day, salmon toward the evening sun and
// violet away from it, dim blue at night. The haze and the far sea take their colour from it, so they follow the sky.
export const LOWSKY_GLSL = /* glsl */`
  #if NUM_HEMI_LIGHTS > 0
    vec3 lowSky(vec3 P) {
      vec3 u = planetUpView(P), k = planetSkyIrradiance(hemisphereLights[0], u, P);
      #if NUM_DIR_LIGHTS > 0
        vec3 s = directionalLights[0].direction, h = P - u * dot(P, u); float e = dot(u, s), dusk = exp(-pow((e + 0.02) / 0.16, 2.0));
        float to = 0.5 + 0.5 * dot(h / max(length(h), 1e-3), normalize(s - u * e + 1e-4));
        k *= mix(vec3(1.0), mix(vec3(0.75, 0.85, 1.1), vec3(1.75, 1.05, 0.62), to * to), dusk);
      #endif
      return k;
    }
  #endif`;
export const HAZE_GLSL = R => /* glsl */`${LOWSKY_GLSL}
  uniform float uHaze, uHazeM; uniform vec3 uHazeC;
  float hazeAt(vec3 P) { return uHaze * (1.0 - exp(-max(length(P) - 262.0, 0.0) / uHazeM)) * exp(-max(length(viewMatrix[3].xyz) - ${R.toFixed(1)}, 0.0) / 500.0); }   // P: view space position
  #if NUM_HEMI_LIGHTS > 0
    vec3 hazeCol(vec3 P) { return lowSky(P) * uHazeC; }
  #endif`;
const { uHaze, uHazeM, uHazeC } = hazeLook;
export const mountainLook = {
  uRockScale: { value: 52 },      // m covered by the rock painting
  uRockPaint: { value: 0.12 },    // how strongly its strokes show
  uShardM: { value: 74 }, uShardTilt: { value: 1.05 }, uShardTone: { value: 0.6 }, uCalm: { value: 0.85 },   // chips of rock on every face (tools/shards.py): m covered by the map, how far they lean, how much their tones differ
  uFacetTilt: { value: 0.4 },    // each facet catches the light at a slightly different angle
  uFacetTone: { value: 0.3 },    // how much light and dark differ from facet to facet
  uGrassScale: { value: 19 },     // m covered by the dry grass painting
  uGrassPaint: { value: 0.4 },
  uStrata: { value: 0.85 },       // how strong the rock's layers are
  uLayerM: { value: 11 },          // their thickness (m)
  uRockAt: { value: 0.115 },      // slope where grass turns to rock (1 − cos: 0.115 ≈ 28°)
  uSnowSlide: { value: 100 },      // how much steepness raises the snow line (m)
  uSnowGully: { value: 46 },      // how far snow runs down the gullies, and how far the ribs between them stay bare (m)
  uSnowLow: { value: -12 },        // snow reaches this much further down than snowLine says (m)
  uTrail: { value: 2.1 },         // half the width of a footpath (m)
  uSunK: { value: 1.9 },         // sunlight on mountain rock and snow, against the rest of the world
  uSunLand: { value: 1.22 },      // … on the rest of the land
  uSunG: { value: 1.95 },         // … and on the valley grass
  uShadeC: col('#ccdcff'), uShadeK: { value: 1.08 },   // the sky's light, the only light in the shade: blue, so warm tan rock turns slate there and snow steel blue
  uFill: { value: 0.35 },         // facets in the shade differ by which way they face
  uSnowShade: { value: 1.45 }, uSnowTint: col('#f1fcfb'),   // snow scatters more of it: steel blue in the shade
  uHaze, uHazeM, uHazeC,
  uGrassRelief: { value: 1.1 },   // the valley floor's lumps and hollows, stronger in the light than they are
  uBounce: { value: 0.3 },        // warm light from the sunlit valley onto the walls
  uRkDark: col('#85766a'), uRkMid: col('#9c8a74'), uRkTan: col('#b8a384'), uRkPale: col('#d6c7ae'), uRkCool: col('#8f8e8f'),   // rock in sunlight; the shade does the rest
  uRkRed: col('#a0634a'), uRkRed2: col('#bd8465'), uSnowC: col('#f6f8fa'), uIceC: col('#b4d6e6'),
  uGold: col('#ac884f'), uGold2: col('#86603c'), uRust: col('#9a6440'), uStraw: col('#cbb283'), uOlive: col('#7f7856'), uPath: col('#ae8f73'), uSoil: col('#725139'),
};
export const mountainTextures = () => ({ uRockTex: tex('rock.jpg'), uShardTex: tex('shards.png', true), uScreeTex: tex('scree.jpg'), uDryTex: tex('drygrass.jpg') });

export const MOUNTAIN_PARS = /* glsl */`
  uniform sampler2D uRockTex, uShardTex, uScreeTex, uDryTex;
  uniform float uSunLand, uRockScale, uRockPaint, uShardM, uShardTilt, uShardTone, uCalm, uFacetTilt, uFacetTone, uGrassScale, uGrassPaint, uStrata, uLayerM, uRockAt, uSnowSlide, uSnowGully, uSnowLow, uTrail, uSunK, uSunG, uShadeK, uFill, uSnowShade, uBounce, uGrassRelief;
  uniform vec3 uShadeC, uRust, uSnowTint, uRkDark, uRkMid, uRkTan, uRkPale, uRkCool, uRkRed, uRkRed2, uSnowC, uIceC, uGold, uGold2, uStraw, uOlive, uPath, uSoil;
  vec3 gTilt = vec3(0.0);
  float gRockW = 0.0, gSnowW = 0.0, gIce = 0.0, gRel = 0.0, gWet = 0.0;   // set below; gWet by inlandWater.js: lakes keep their own light
  ${ICE_SNOW}`;
export const ICE_PARS = iceGlsl('gHash', 'gNoise') + canyonGlsl('gHash', 'gNoise');   // after the noise functions

// Runs in the colour part, where c is the ground's colour so far and up0 the local up (view space).
export const MOUNTAIN_PAINT = R => /* glsl */`
  if (vRock.x > 0.01) {
    float mw = smoothstep(0.02, 0.3, vRock.x);   // rock and snow end sooner than the golden grass at the range's edge
      // vRock: how much this is mountain, grey granite, the snow line, the valley floor's height
    vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition), fnV = normalize(cross(dpx, dpy));
    float fw = max(length(dpx), length(dpy)), hR = length(vGW) - ${R.toFixed(1)}, rel = hR - vRock.w, sl = 1.0 - clamp(dot(fnV, up0), 0.0, 1.0);
    vec3 upW = normalize(vGW), fnW = normalize((vec4(fnV, 0.0) * viewMatrix).xyz), tY = normalize(upW - fnW * dot(upW, fnW) + vec3(1e-4)), tX = cross(tY, fnW);
    vec3 dwx = -(vec4(dpx, 0.0) * viewMatrix).xyz, dwy = -(vec4(dpy, 0.0) * viewMatrix).xyz;
    float fa = vFacet, fb = fract(vFacet * 13.7), fc = fract(vFacet * 5.13);   // three random numbers per facet
    vec2 ruv = vec2(dot(vGW - vFlatAt, tX), dot(vGW - vFlatAt, tY)) / uRockScale + vec2(fa * 7.31, fb), gx = vec2(dot(dwx, tX), dot(dwx, tY)) / uRockScale, gy = vec2(dot(dwy, tX), dot(dwy, tY)) / uRockScale;
    float soften = 5.0 - 3.0 * smoothstep(0.25, 0.04, fw);                                              // broad brushwork only: the finest strokes read as fur
    vec3 rt = textureGrad(uRockTex, ruv, gx * soften, gy * soften).rgb * 2.0; rt *= rt;                  // painted strokes, about 1
    vec2 suv = ruv * (uRockScale / uShardM); vec3 sh = (textureGrad(uShardTex, suv, gx * (uRockScale / uShardM), gy * (uRockScale / uShardM)).rgb * 2.0 - 1.0) * (1.0 - 0.72 * clamp(-vRock.y - 0.75, 0.0, 1.0));   // chips: their lean sideways and up, their tone
    float lum = dot(rt, vec3(0.333)), k2 = 1.0 - smoothstep(2.0, 7.0, fw), k3 = 1.0 - smoothstep(0.5, 2.0, fw);
    float n1 = gNoise(vGW * 0.045), n2 = mix(0.5, gNoise(vGW * 0.17 + 3.0), k2), n3 = mix(0.5, gNoise(vGW * 0.7 + 5.0), k3);
    float crest = vRelief.y, gully = max(-crest, 0.0);

    // ---- valley floor ----
    vec3 dt = texture2D(uDryTex, vMapUv * 9.0 / uGrassScale).rgb * 2.0; dt *= dt;
    float iceLand = 1.0 - smoothstep(-80.0, -40.0, vRock.z);                                              // Antarctica and Greenland
    float cany = canyonAtZ(vRock.z) * (1.0 - smoothstep(51.0, 55.0, hR + (n1 - 0.5) * 5.0)), gold = smoothstep(0.0, 0.05, c.r - c.g) * (1.0 - snowy) * (1.0 - 0.82 * cany);
    gold *= 1.0 - 0.72 * smoothstep(0.962, 0.985, dot(upW, vec3(-0.2091, -0.8945, -0.3951)));                    // Tibet (33° N, 88° E): short grass, not the Andes' deep gold
    vec3 gr = mix(uGold2, uGold, smoothstep(0.3, 0.6, n1 * 0.5 + n2 * 0.5));
    gr = mix(gr, uStraw, 0.6 * smoothstep(0.55, 0.75, n2 * 0.6 + n3 * 0.4)); gr = mix(gr, uRust, 0.7 * smoothstep(0.52, 0.7, gNoise(vGW * 0.031 + 40.0) * 0.6 + n2 * 0.4)); gr = mix(gr, uOlive, 0.45 * smoothstep(0.5, 0.68, gNoise(vGW * 0.021 + 9.0) * 0.6 + n2 * 0.4));
    gr *= mix(1.0, 0.5, smoothstep(0.5, 0.72, gNoise(vGW * 0.05 + 21.0) * 0.6 + n2 * 0.2 + n3 * 0.2));          // darker tufts in patches
    c = mix(c, gr, gold * vRock.x);
    c *= mix(vec3(1.0), dt, uGrassPaint * vRock.x * (0.45 + 0.55 * gold));
    c *= mix(1.0, 0.76 + 0.4 * fa, gold * vRock.x * smoothstep(0.001, 0.02, sl));                        // the floor's own big soft facets
    float soil = smoothstep(0.035, 0.1, sl + (n2 - 0.5) * 0.06) * (0.35 + 0.65 * gold) * 0.8 * (1.0 - snowy);
    c = mix(c, uSoil * dt * (0.8 + 0.4 * fa), soil * vRock.x);
    vec3 bank = mix(mix(uRkRed2, uSoil, 0.4), uRkDark, min(abs(vRock.y), 1.0));
    c = mix(c, bank * mix(vec3(1.0), dt, 0.5) * (0.72 + 0.5 * fa), vRock.x * (1.0 - snowy) * smoothstep(0.08, 0.16, sl));   // steep earth banks: bare and red
    vec3 st = texture2D(uScreeTex, vMapUv * 9.0 / 11.0).rgb * 2.0; st *= st;
    float foot = smoothstep(0.55, 0.95, vRelief.z + (n2 - 0.5) * 0.8 + (n3 - 0.5) * 0.4);                   // loose stones under the walls
    c = mix(c, mix(uSoil, uRkMid, 0.35 + 0.4 * n1) * st * 0.86, foot * 0.72 * vRock.x * (1.0 - snowy));
    float rio = smoothstep(0.99926, 0.99978, dot(upW, vec3(-0.2665, 0.9488, -0.1694))) * vRock.x;           // Rio's bare granite domes: no earth between the rock, only paler and darker stone with streaks of rain
    c = mix(c, vec3(0.50, 0.42, 0.345) * (0.82 + 0.3 * fa) * mix(1.0, 0.72, smoothstep(0.5, 0.7, gNoise(vec3(ruv.x * uRockScale * 0.35, ruv.y * uRockScale * 0.03, 4.0)))), rio);
    float tr = vRock.x > 0.4 && vRock.y < 0.4 && sl < 0.14 && fw < 4.0 && cany < 0.1 ? gTrail(upW) + (n3 - 0.5) * 0.9 + (n2 - 0.5) * 2.2 + (n1 - 0.5) * 1.2 : 99.0;
    c *= 1.0 - 0.3 * smoothstep(uTrail + 2.4, uTrail + 0.4, tr) * (1.0 - smoothstep(0.07, 0.12, sl));    // trodden, darker earth beside the path
    c = mix(c, uPath * mix(vec3(1.0), st, 0.3) * (0.8 + 0.36 * n3), 0.9 * (1.0 - smoothstep(uTrail - 0.7, uTrail + 0.6 + fw, tr)) * (1.0 - smoothstep(0.07, 0.12, sl)) * (1.0 - 0.4 * foot));

    // tufts of dry grass, thick in some places and thin in others, none on paths, loose stones and bare banks
    float td = gold * vRock.x * (1.0 - 0.75 * foot) * (1.0 - smoothstep(0.07, 0.13, sl)) * smoothstep(uTrail + 0.4, uTrail + 1.6, tr); vec4 tf = vec4(0.0);
    if (td > 0.05) {
      float drift = smoothstep(0.44, 0.56, gNoise(vGW * 0.026 + 55.0) * 0.55 + n1 * 0.2 + n2 * 0.25);                 // strokes of grass everywhere, bold ones in drifts
      tf = gTufts(-vViewPosition, up0, vMapUv * 9.0, td * (0.72 + 0.28 * drift)); tf.xz *= 0.5 + 0.5 * drift;
      vec3 tip = mix(mix(uStraw * 1.16, uRust * 1.6, smoothstep(0.62, 0.72, tf.w)), uOlive * 0.95, smoothstep(0.86, 0.9, tf.w));
      c *= 1.0 - 0.42 * tf.z * uTuftGold; c = mix(c, mix(c * vec3(0.62, 0.58, 0.52), mix(c * 1.3, tip, 0.6), tf.y), tf.x * uTuftGold);
    }

    // ---- rock: warm tan, in layers of darker and lighter stone with soft pale bands between some, and a rusty red foot ----
    float lay = hR + dot(vGW, vec3(0.055, 0.03, 0.045)) + (gNoise(vGW * 0.018 + 71.0) - 0.5) * 9.0 + (fb - 0.5) * 1.3 + (n2 - 0.5) * 1.2 + sh.z * 0.6, z1 = lay / uLayerM, i1 = floor(z1), f1 = (z1 - i1) * uLayerM, aa = clamp(fw, 0.35, 3.0);
    float some = smoothstep(0.38, 0.55, gNoise(vGW * 0.013 + 25.16)), tall = vRelief.w * 127.0, wall = smoothstep(0.1, 0.32, sl) * (1.0 - 0.88 * smoothstep(0.5, 0.8, (rel + (n1 - 0.5) * 14.0) / max(tall, 26.0)));   // layers show on walls, mostly in their lower half; summits and gentle slopes are plain rock
    float kb = uStrata * (1.0 - smoothstep(4.0, 12.0, fw)) * mix(0.45, 1.0, some) * (1.0 - 0.75 * clamp(-vRock.y, 0.0, 1.0)) * wall;   // some mountains show them, others hardly
    float r1 = gHash(vec3(i1, 7.3, 1.7)), r2 = gHash(vec3(i1, 2.1, 9.4)), r0 = gHash(vec3(i1 - 1.0, 7.3, 1.7)), relW = rel + (n1 - 0.5) * 18.0 + (fb - 0.5) * 3.0 + (n2 - 0.5) * 4.0;
    vec3 rc = mix(uRkMid, uRkTan, 0.55 * step(0.5, fc) + 0.45 * n1);
    float lt = mix(r0, r1, smoothstep(0.0, 0.6 + aa, f1));                                               // each layer has its own tone, dark slate to tan
    rc = mix(rc, mix(uRkDark * 0.72, uRkTan, lt), 0.75 * kb); rc *= mix(1.0, 0.68 + 0.5 * lt, kb);
    rc = mix(rc, uRkCool, 0.45 * step(0.72, fa));                                                        // a greyer facet here and there
    float sw = 1.0 + 2.1 * fract(r2 * 7.9), a2 = 0.6 * aa, s2 = 3.4 + 1.6 * r1, s3 = 6.4 + 1.4 * r2, band = step(0.42, r2) * smoothstep(0.0, a2, f1) * (1.0 - smoothstep(sw, sw + a2, f1));
    band += 0.6 * step(0.62, r1) * smoothstep(s2, s2 + a2, f1) * (1.0 - smoothstep(s2 + 0.55, s2 + 0.55 + a2, f1)) + 0.5 * step(0.7, fract(r1 * 9.1)) * smoothstep(s3, s3 + a2, f1) * (1.0 - smoothstep(s3 + 0.8, s3 + 0.8 + a2, f1));
    rc = mix(rc, uRkPale * 1.12, 0.92 * kb * min(band, 1.0) * smoothstep(0.1, 0.4, gNoise(vGW * vec3(0.05) + i1 * 3.7) * 0.6 + n2 * 0.4));
    float redTo = min(tall * 0.42, 25.0);                                      // walls have it, small crags do not
    float red = (1.0 - min(abs(vRock.y), 1.0)) * smoothstep(16.0, 30.0, tall) * smoothstep(0.0, 4.0, relW) * (1.0 - smoothstep(redTo - 3.0, redTo + 1.5 + aa, relW)) * mix(0.35, 1.0, some) * (1.0 - smoothstep(4.0, 12.0, fw) * 0.5);
    rc = mix(rc, mix(uRkRed, uRkRed2, r1) * (1.0 + 0.3 * band), 0.8 * red);
    rc = mix(rc, vec3(dot(rc, vec3(0.3, 0.55, 0.15))) * vec3(0.96, 0.98, 1.0), max(vRock.y, 0.0) * 0.75);          // granite in the south: grey
    rc *= mix(vec3(1.0), rt, uRockPaint * (0.35 + 0.65 * k2)) * (1.0 + (fa - 0.5) * 1.2 * uFacetTone) * (1.0 + sh.z * uShardTone);
    rc *= 1.0 - vec3(0.41, 0.41, 0.4) * clamp(-vRock.y - 1.0, 0.0, 1.6);                                // the darker stone in front
    rc *= 1.0 + 0.4 * pow(max(crest, 0.0), 2.0) - 0.4 * gully;                                           // light edges, dark clefts
    float at = uRockAt + 0.055 * (1.0 - smoothstep(7.0, 18.0, rel));                                     // low banks stay earth, a little steeper than walls do
    gRockW = mw * max(smoothstep(at - 0.004, at + 0.004, sl + (fa - 0.5) * 0.03) * smoothstep(0.6, 2.4, rel + (fb - 0.5)), max(smoothstep(20.0, 26.0, rel), smoothstep(4.0, 5.0, rel + (n2 - 0.5) * 6.0 + (n3 - 0.5) * 2.0) * (1.0 - foot)));   // whole facets: earth or rock; no grass up on the crests
    if (cany > 0.0) {   // canyon walls: rock wherever it is steep, in level layers; ledges and tops keep their sand and grass
      vec3 cr = canyonRock(hR, vGW, fw * 0.7); rc = mix(rc, cr * mix(vec3(1.0), rt, 0.14 * k2) * (1.0 + (fa - 0.5) * 0.24) * (1.0 + sh.z * uShardTone * 0.5) * (1.0 - 0.35 * gully), cany);
      gRockW = mix(gRockW, smoothstep(0.075, 0.095, sl + (fa - 0.5) * 0.02), cany);
    }
    float lime = smoothstep(180.0, 280.0, vRock.z) * (1.0 - smoothstep(320.0, 420.0, vRock.z));          // limestone towers (Guilin, Ha Long): pale walls hung with green, grass and bushes on their heads
    if (lime > 0.0) {
      float moss = gNoise(vGW * 0.11 + 31.0) * 0.6 + gNoise(vGW * 0.31 + 5.0) * 0.4; rc = mix(rc, mix(rc * 1.45, c * 0.86, smoothstep(0.46, 0.56, moss + (fa - 0.5) * 0.18)), lime);
      gRockW = mix(gRockW, smoothstep(0.30, 0.36, sl + (fa - 0.5) * 0.14), lime);
    }
    c = mix(c, rc, gRockW);

    // ---- snow: whole on the summits; below them it runs down the gullies in pointed tongues while the ribs between stay bare ----
    // relief.y runs evenly from the ribs to the gullies, so the edge is made of clean straight pieces, as if cut out.
    float n4 = gNoise(vGW * 0.09 + 13.0);
    float sn = hR + uSnowLow - vRock.z + (n1 - 0.5) * 16.0 + (n4 - 0.5) * 9.0 + (n2 - 0.5) * 4.0 + (sh.z + sh.x) * 5.0 - max(sl - 0.3, 0.0) * uSnowSlide + (fa - 0.5) * 5.0 - (1.0 - gRockW) * 40.0 * (1.0 - smoothstep(24.0, 60.0, hR - vRock.z));
    float steepZ = min(length(vec2(dFdx(vRock.z), dFdy(vRock.z))) / max(fw, 0.05), 14.0);               // where the snow line drops within a few metres (ice at the foot of a wall) …
    if (steepZ > 1.5) { vec3 col = (vGW - upW * hR * 0.82) * 0.17; sn += steepZ * 24.0 * (gNoise(col + 31.0) * 0.6 + gNoise(col * 2.3 + 77.0) * 0.4 - 0.52); }   // … its edge has long fingers up and down the wall
    sn -= clamp(crest, -0.8, 0.8) * uSnowGully * (1.0 - smoothstep(0.0, 15.0, sn));                     // only along its lower edge
    if (iceLand > 0.0) sn = mix(sn, iceSnow(sl, rel, (n1 - 0.5) * 0.6 + (n4 - 0.5) * 0.4 + (sh.z + sh.x) * 0.12, crest), iceLand);
    float ws = 0.4 + min(fwidth(sn), 5.0); gSnowW = mw * max(smoothstep(-ws, ws, sn), snowy * (1.0 - gRockW));   // … and the ice fields
    float calm = iceLand * (1.0 - smoothstep(0.05, 0.16, sl));                                          // the great ice: one tone, its planes come from the light (iceFacet)
    c = mix(c, uSnowC * (0.96 + 0.04 * lum) * mix(0.94 + 0.08 * fb, 0.985, calm) * (1.0 - 0.12 * iceLand * fa * (1.0 - calm)), gSnowW); gIce = max(iceLand, 1.0 - smoothstep(0.03, 0.12, sl)) * gSnowW; gRel = rel;
    if (iceLand > 0.0) {   // plates and leads on the frozen sea, crevasses and blue cliffs on the ice sheets (iceGround.js)
      float atSea = 1.0 - smoothstep(-112.0, -98.0, vRock.z); vec3 tint = iceSheet(vGW, hR, sl * (1.0 - smoothstep(1.0, 4.0, rel)), fw * 0.7);
      if (atSea > 0.0) { vec4 si = iceSea(vGW, fw * 0.7); tint = mix(tint, si.rgb, atSea); c = mix(c, vec3(0.06, 0.29, 0.50), si.a * atSea); gSnowW *= 1.0 - si.a * atSea; gIce *= 1.0 - si.a * atSea; }
      c *= mix(vec3(1.0), tint, iceLand * gSnowW);
    }
    c *= mix(vec3(1.0), vec3(0.72, 0.81, 0.91), gIce * (1.0 - iceLand) * smoothstep(0.4, 0.62, n1 * 0.55 + n4 * 0.45));                    // flat snow has soft blue hollows
    gTilt = (tX * sh.x + tY * sh.y) * uShardTilt * max(gRockW * (1.0 - gSnowW), 0.4 * gSnowW);
  }`;

// Runs after three.js has summed the lights: strengthens the sun on mountain land and swaps the flat sky light for one that is
// soft and a little blue, blocked by the walls around, different on every facet, and warm from below.
export const MOUNTAIN_LIGHT = /* glsl */`
  {
    vec3 fnW2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float mt = smoothstep(0.02, 0.3, vRock.x) * (1.0 - gWet), bare = max(gRockW, gSnowW);
    #if NUM_DIR_LIGHTS > 0
      if (bare > 0.0) {   // a face turned away from the sun stays in the shade, whichever way its chips lean
        vec3 fc = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); reflectedLight.directDiffuse *= mix(1.0, smoothstep(-0.12, 0.16, dot(fc, directionalLights[0].direction)), bare * mt * uCalm);
      }
    #endif
    reflectedLight.directDiffuse *= farShade(vGW, fnW2) * mix(vec3(uSunLand * (1.0 - 0.36 * gIce)), mix(uSunG, uSunK, bare) * mix(vec3(1.0), vec3(1.3, 1.34, 1.42), gSnowW) * (1.0 - 0.66 * gIce), mt);   // wide ice lies open to the sun: less of it, or it burns out
    reflectedLight.indirectDiffuse *= 1.0 - uGrove * (1.0 - farSoft(vGW)) * (1.0 - 0.6 * mt);           // under trees and beside houses
    #if NUM_HEMI_LIGHTS > 0
      if (mt > 0.0) {
        vec3 up2 = normalize(vGW); float w = 0.5 * dot(fnW2, up2) + 0.5, vis = 0.3 + 0.7 * (1.0 - max(vRelief.x, 0.0)), fill = 1.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 sW = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz, sH = sW - up2 * dot(sW, up2); sH /= max(length(sH), 0.05);
          fill += uFill * (dot(fnW2, sH) * 0.7 + dot(fnW2, cross(up2, sH)));                               // the sky is brighter toward the sun
        #endif
        vec3 flatSky = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, w);             // what three.js used
        vec3 skyC = vec3(dot(hemisphereLights[0].skyColor, vec3(0.3, 0.55, 0.15)));
        vec3 deep = uShadeC * uShadeK * skyC * w * vis * max(fill, 0.3) * mix(vec3(1.0), mix(uSnowTint * uSnowShade, vec3(1.75, 1.67, 1.29), gIce), gSnowW) * mix(0.85, 1.0, bare);
        float stone = gRockW * (1.0 - gSnowW), plain = clamp(-vRock.y, 0.0, 1.0) * stone; deep *= mix(vec3(1.0), mix(vec3(1.08, 1.17, 1.23), vec3(1.13, 1.24, 1.42), plain), stone * (1.0 - clamp(vRock.y, 0.0, 1.0)));   // stone turns slate blue in the shade
        vec3 warm = uGold * skyC * uBounce * (1.0 - w) * (1.0 - gSnowW * 0.6) * (1.0 + 1.3 * exp(-max(gRel, 0.0) / 13.0)) * (1.0 - 0.65 * plain * smoothstep(2.0, 24.0, gRel));   // strongest right above the sunlit floor
        vec3 amb = reflectedLight.indirectDiffuse * (deep + warm) / max(flatSky, vec3(1e-3));
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, amb, mt);
      }
      float hz = hazeAt(-vViewPosition) * mix(0.8, 1.0, mt);
      reflectedLight.directDiffuse *= 1.0 - hz; reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, hazeCol(-vViewPosition), hz);
    #endif
  }`;
