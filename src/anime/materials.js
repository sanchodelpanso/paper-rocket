// Painted versions of the scene's materials. of(material) gives the painted twin of any material in the game:
//   the ground and the sea   their own shaders (ground.js, water.js)
//   kit props and trees      PROP below: the tint mask, windows at night, leaf clumps (foliage.js)
//   other lit materials      WRAP: the original shader runs (so waving flags and bending wings keep working), then its colour
//                            and normal are painted with the same light
//   unlit ones               their own colour, dimmed by the hour
//   raw shaders              as they are, plus the second output the ink lines need
// Originals are never changed; a twin follows its original's colour, opacity and picture every frame.
import * as THREE from 'three';
import { mats } from '../view/toy.js';
import { DEEP_GLSL } from '../view/shoreGround.js';
import { nightLook } from '../view/nightLights.js';
import { PAINT, INFO_OUT, VEIL, paintUniforms } from './glsl.js';
import { groundMaterial } from './ground.js';
import { waterMaterial } from './water.js';
import { land } from './palette.js';
import { CARD_GLSL } from './foliage.js';
import { reachLook, REACH_GLSL, GRAIN_GLSL } from '../view/reach.js';
import { FAR_GLSL as FAR_VERT } from '../view/farShadow.js';
import { PLAIN } from '../view/chunks.js';
import { moonMaterial } from './moon.js';

const PROP_VERT = /* glsl */`
  #define LAMBERT
  varying vec3 vW, vViewPosition; varying vec4 vPaint; varying vec3 vCard; varying float vWin, vFar; varying vec3 vSeed; varying vec2 vGrain;
  #ifdef LEAFY
    attribute vec4 aCard;
  #endif
  uniform vec3 uCam; uniform float uTime;
  #include <common>
  #include <normal_pars_vertex>
  #include <shadowmap_pars_vertex>
  FAR_CODE
  ${REACH_GLSL}
  void main() {
    vPaint = vec4(color.rgb, 1.0); vWin = 0.0; vCard = vec3(0.0); vec3 metres = vec3(0.0);
    #ifdef USE_COLOR_ALPHA
      #ifdef USE_INSTANCING_COLOR
        vec3 tint = instanceColor.rgb; metres = metresOf(tint); vPaint.rgb *= mix(vec3(1.0), tint, step(0.9, color.a));   // (0.8: blossom, which keeps its own colour)
      #endif
      vPaint.a = step(0.75, color.a); vWin = 1.0 - step(0.2, abs(color.a - 0.5));
    #endif
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <normal_vertex>
    #include <begin_vertex>
    mat4 placeM = modelMatrix;
    #ifdef USE_INSTANCING
      placeM = modelMatrix * instanceMatrix;
    #endif
    vGrain = grainsOf(placeM[3].xyz, metres); float tall = vGrain.x < 1.0 && vGrain.y > 0.0 ? grown(placeM[3].xyz, metres.x) : 0.0; transformed *= tall;   // how far off it is drawn (view/reach.js)
    #include <project_vertex>
    vW = (placeM * vec4(transformed, 1.0)).xyz;
    vec3 root = placeM[3].xyz, up = normalize(vW), side = floor(normal * 1.9 + 0.5);
    vSeed = vec3(fract(sin(dot(root, vec3(0.129, 0.782, 0.377))) * 4375.8), fract(sin(dot(root + side * 17.3, vec3(0.391, 0.271, 0.643))) * 2371.3), fract(sin(dot(root, vec3(0.731, 0.153, 0.519))) * 1931.7));
    vFar = farShade(vW, up);
    #ifdef LEAFY
      if (aCard.z > 0.0) {   // a leaf clump: open the card toward the camera, a little in front of the crown, and let it rustle
        float k = length(placeM[0].xyz) * tall * cardGrows(floor(aCard.w / 256.0), distance(placeM[3].xyz, uEye)), id = mod(aCard.w, 256.0) - 1.0, cell = mod(id, 4.0), a = floor(id / 4.0) / 16.0 * 6.2832 + 3.14159;
        float ph = dot(position, vec3(1.7, 2.3, 1.1)) + vSeed.x * 6.3; a += 0.07 * sin(uTime * 1.6 + ph);
        vec2 q = vec2(aCard.x * cos(a) - aCard.y * sin(a), aCard.x * sin(a) + aCard.y * cos(a)) * aCard.z * k * 1.25;
        mvPosition.xy += q + vec2(sin(uTime * 1.1 + ph), 0.0) * 0.05 * aCard.z * k; mvPosition.z += aCard.z * k * 0.35;
        gl_Position = projectionMatrix * mvPosition;
        vCard = vec3((vec2(mod(cell, 2.0), 1.0 - floor(cell / 2.0)) + aCard.xy * 0.485 + 0.5) * 0.5, 1.0);
      }
    #endif
    vViewPosition = -mvPosition.xyz;
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
  }`;
const FRAG_HEAD = /* glsl */`${INFO_OUT}
  #define LAMBERT
  uniform vec3 diffuse; uniform float opacity;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <normal_pars_fragment>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>`;
const PROP_FRAG = /* glsl */`${FRAG_HEAD}
  varying vec3 vW, vViewPosition; varying vec4 vPaint; varying vec3 vCard; varying float vWin, vFar; varying vec3 vSeed; varying vec2 vGrain;
  ${GRAIN_GLSL}
  ${PAINT}${DEEP_GLSL}
  uniform vec3 uCanopy0, uCanopy1, uCanopy2; uniform sampler2D uLeaf; uniform float uLeafy, uNightOn, uNightSpread, uWinGlow, uWinLived; uniform vec3 uWinCol;
  void main() {
    grain(vGrain);
    vec3 up = normalize(vW); float h = length(vW) - RP, dist = length(vViewPosition), e = dot(up, uSun), px = 0.7 * length(fwidth(vW));
    vec3 Nv = normalize(vNormal), N = normalize((vec4(Nv, 0.0) * viewMatrix).xyz), key, shade; dayLight(e, key, shade); float inside = roomLight(vW, N, shade);
    vec3 c = vPaint.rgb; float a = 1.0, leaf = 0.0, fine = 0.0, ink = 1.0;
    float isLeaf = vPaint.a * uLeafy;
    #ifdef LEAFY
      if (vCard.z > 0.5) {
        vec4 t = texture(uLeaf, vCard.xy); 
        if (px < 0.055) { float nearK = 1.0 - smoothstep(0.018, 0.055, px); fine = (texture(uLeaf, 0.13 + 0.24 * abs(fract(vCard.xy * 7.0) * 2.0 - 1.0)).r - 0.5) * nearK; t.a += fine * 0.55 * (1.0 - smoothstep(0.55, 0.95, t.a)); }   // from close by: small leaves on the big ones
        a = clamp((t.a - 0.5) / max(fwidth(t.a), 0.02) + 0.5, 0.0, 1.0); if (a < 0.04) discard; leaf = t.r - 0.5;
      }
    #endif
    float sunAt = min(roomSun(vW, getShadowMask()), max(vFar, inside)) * max(cloudSun(vW, 0.5), inside), nl = dot(N, uSun), sky = 0.5 + 0.5 * dot(N, up);
    vec3 o;
    if (isLeaf > 0.5) {
      // Foliage in three flat tones: sunlit, its own green, and a deep cool shade.
      float t = (0.62 * nl + 0.38 * dot(N, up)) * 0.5 + 0.5 + leaf * 0.62 + fine * 0.42; t = mix(t * 0.62, t, 0.35 + 0.65 * sunAt);
      #ifdef LEAFY
        if (vCard.z < 0.5 && px < 0.055) { vec3 aw = abs(N); vec2 p = aw.y > max(aw.x, aw.z) ? vW.xz : aw.x > aw.z ? vW.yz : vW.xy; t += (texture(uLeaf, 0.13 + 0.24 * abs(fract(p * 0.42) * 2.0 - 1.0)).r - 0.5) * 0.8 * (1.0 - smoothstep(0.018, 0.055, px)); }   // the crown's core
      #endif
      vec3 g = c; float gr = max(g.g, max(g.r, g.b)); g = mix(g, vec3(g.r * 0.92 + g.g * 0.10, g.g, g.b * 0.78), 0.8) * (0.86 + 0.28 * vSeed.x);
      vec3 dk = g * vec3(0.42, 0.56, 0.62), lt = g * vec3(1.50, 1.28, 1.00);
      // Half its own colour, half the same few tubes of green for every tree, so a wood hangs together.
      float isGreen = smoothstep(-0.02, 0.05, g.g - max(g.r, g.b)), bright = clamp(gr / 0.32, 0.65, 1.18);
      dk = mix(dk, uCanopy0 * bright, 0.55 * isGreen); lt = mix(lt, uCanopy2 * bright, 0.60 * isGreen); g = mix(g, uCanopy1 * bright, 0.50 * isGreen);
      float deepW = deepWoods(uGeoA * up) * smoothstep(24.0, 24.0 + 10.0, h) * isGreen; if (deepW > 0.0) { dk = mix(dk, vec3(0.016, 0.058, 0.044), deepW * 0.8); g = mix(g, vec3(0.036, 0.112, 0.066), deepW * 0.75); lt = mix(lt, vec3(0.088, 0.215, 0.098), deepW * 0.75); }   // the cloud forest round Bogotá
      c = mix(dk, g, smoothstep(0.40, 0.46, t)); c = mix(c, lt, smoothstep(0.66, 0.72, t) * (0.4 + 0.6 * sunAt));
      o = c * mix(mix(shade, key, 0.55), key, sunAt * 0.6 + 0.4 * smoothstep(0.40, 0.46, t) * sunAt);
      ink = 0.62;
    } else {
      // Walls, roofs, rocks: two tones with a soft brushed edge, a lighter one facing the sun.
      vec3 aw = abs(N); vec2 p = aw.y > max(aw.x, aw.z) ? vW.xz : aw.x > aw.z ? vW.yz : vW.xy; float b = (texture(uBrush, p / 9.0).g - 0.5) * (1.0 - smoothstep(0.05, 0.3, px));
      c = c * 1.10 + 0.015; c *= 1.0 + 0.22 * b;
      float lit = smoothstep(-0.02, 0.10, nl + b * 0.10) * sunAt;
      vec3 sh = shade * mix(0.98, 1.36, sky) * vec3(1.16, 1.06, 1.02);
      o = c * mix(sh, key * mix(0.93, 1.07, smoothstep(0.35, 0.62, nl)), lit);
      if (vWin > 0.5) {
        vec3 rf = skyTone(reflect(normalize(vW - uCam), N), 0.35); o = mix(o, rf * 0.85, 0.30 + 0.25 * smoothstep(0.55, 0.75, b + 0.5));
        float th = uNightOn - vSeed.x * uNightSpread, on = smoothstep(th + 0.012, th - 0.012, e) * step(vSeed.y, uWinLived);
        o = mix(o, uWinCol * vec3(1.05, 0.92, 0.62) * (0.8 + 0.4 * vSeed.z), on);
      }
    }
    float dim = roomDark(vW); o = mix(o, vec3(dot(o, vec3(0.30, 0.59, 0.11))) * vec3(0.66, 0.60, 0.64), 0.45 * dim);
    gl_FragColor = vec4(inAir(o, vW, dist, h), a);
    gInfo = info(Nv, ink * (1.0 - smoothstep(260.0, 900.0, dist)));
  }`;

// Lit materials we do not know: painted from the colour and normal their own shader worked out.
const WRAP_PARS = /* glsl */`
  varying vec3 vAW; uniform float uSoft, uGloss, uInkK;
  ${PAINT}`;
const WRAP_PAINT = /* glsl */`
  {
    vec3 up = normalize(vAW - uHub), Nv = normalize(normal), N = normalize((vec4(Nv, 0.0) * viewMatrix).xyz); float h = length(vAW) - RP, dist = length(vViewPosition) * uInkReach, e = dot(up, uSun);
    vec3 key, shade; dayLight(e, key, shade); float inside = roomLight(vAW, N, shade); airless(N, up, key, shade); vec3 c = diffuseColor.rgb, V = normalize(vAW - uCam); float a = diffuseColor.a;
    float sunAt = roomSun(vAW, getShadowMask()) * max(farShade(vAW, up) * cloudSun(vAW, 0.5), inside), nl = dot(N, uSun), sky = mix(0.5 + 0.5 * dot(N, up), 0.42, uVac);
    // Things lying on the ground (strip, roads, paint): the brush shows, and their greens come from the meadow's tubes.
    vec2 gp = gridAt(vAW); float gpx = 0.7 * length(fwidth(gp)), lies = smoothstep(0.90, 0.97, dot(N, up)) * (1.0 - uGloss) * (1.0 - uVac);
    c *= 1.0 + lies * ((texture(uBrush, gp / 13.0).r - 0.5) * 0.30 * (1.0 - smoothstep(0.08, 0.35, gpx)) + (texture(uBrush, gp / 34.0).r - 0.5) * 0.34 * (1.0 - smoothstep(0.25, 1.0, gpx)) + (texture(uBrush, gp.yx / 120.0).b - 0.5) * 0.36 * (1.0 - smoothstep(2.0, 9.0, gpx)));
    c = mix(c, c * vec3(0.74, 0.80, 0.98), lies * smoothstep(0.0, 0.12, c.g - max(c.r, c.b)));
    vec3 o;
    if (uSoft > 0.5) {   // smoke and dust: a soft edge, bright toward the sun, sky-blue in the shade
      float rim = clamp(dot(Nv, normalize(vViewPosition)), 0.0, 1.0), tear = texture(uBrush, gl_FragCoord.xy / 300.0).b * 0.6 + texture(uBrush, gl_FragCoord.xy / 130.0).r * 0.4 - 0.5;
      a *= smoothstep(0.18, 0.80, rim + tear * 0.7);
      o = mix(c * shade * 1.55, c * key, smoothstep(-0.25, 0.15, nl * 0.7 + dot(N, up) * 0.4) * sunAt);
    } else {
      float lit = smoothstep(0.00, 0.06, nl) * sunAt, hi = smoothstep(0.62, 0.68, nl) * sunAt;
      vec3 sh = shade * mix(0.92, 1.42, smoothstep(0.35, 0.75, sky)) * vec3(1.22, 1.04, 0.98);
      o = c * mix(sh, key * mix(0.90, 1.10, hi), lit);
      if (uGloss > 0.5) {   // painted metal: a broad pale band where it mirrors the sky, a small crisp glint
        vec3 H = normalize(uSun - V); float g = dot(N, H), fr = 1.0 - clamp(dot(N, -V), 0.0, 1.0);
        o += (key * 0.55) * smoothstep(0.955, 0.965, g) * sunAt;
        vec3 mir = reflect(V, N); o = mix(o, mix(skyTone(mir, 0.4), spaceTone(mir, up), uVac) * 0.9 + c * 0.1, smoothstep(0.72, 0.80, fr) * mix(smoothstep(0.45, 0.7, sky), 1.0, uVac) * 0.35 * (1.0 - inside));
      }
    }
    float dim = roomDark(vAW); o = mix(o, vec3(dot(o, vec3(0.30, 0.59, 0.11))) * vec3(0.66, 0.60, 0.64), 0.72 * dim);
    o += totalEmissiveRadiance * mix(1.0, 0.10, smoothstep(-0.12, 0.1, e) * (1.0 - inside) * (1.0 - 0.6 * uVac)) * (1.0 - uSoft) * (1.0 - 0.88 * roomDark(vAW));
    #ifdef USE_TRANSPARENT_A
      a *= cloudVeil(); gl_FragColor = vec4(mix(inAir(o, vAW, dist, h), o, uVac), a);
      gInfo = vec4(Nv.xy * 0.5 + 0.5, 0.0, a);
    #else
      gl_FragColor = vec4(mix(inAir(o, vAW, dist, h), o, uVac), 1.0);
      gInfo = info(Nv, uInkK * (1.0 - smoothstep(260.0, 900.0, dist)));
    #endif
  }`;
const FLAT_PAINT = /* glsl */`
  {
    vec3 up = normalize(vAW), key, shade; dayLight(dot(up, uSun), key, shade); roomLight(vAW, up, shade); float dist = distance(vAW, uCam);
    float a = diffuseColor.a;
    #ifdef USE_TRANSPARENT_A
      a *= cloudVeil();
    #endif
    gl_FragColor = vec4(mix(inAir(diffuseColor.rgb * mix(key, shade, 0.25), vAW, dist, length(vAW) - RP), diffuseColor.rgb, uVac), a);
    gInfo = vec4(0.5, 0.5, 0.0, a);
  }`;
const AT = /* glsl */`
  { vec4 aw = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      aw = instanceMatrix * aw;
    #endif
    vAW = (modelMatrix * aw).xyz; }
`, BENT = '#include <project_vertex>';   // (plainMaterial has put three's own lines in the place of the include)

const FOLLOW = ['opacity', 'visible', 'depthTest', 'depthWrite', 'side', 'emissiveIntensity', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'blending'];
const NIGHT = ['uNightOn', 'uNightSpread', 'uWinGlow', 'uWinLived', 'uWinCol'];

export class Paints {
  constructor() { this.twins = new Map(); this.live = []; this.extra = {}; }

  of(mat, leafy = false) {
    if (Array.isArray(mat)) return mat;
    let t = this.twins.get(mat); if (!t) this.twins.set(mat, t = {});
    return t[leafy ? 'leafy' : 'plain'] ||= this.make(mat, leafy);
  }

  make(mat, leafy) {
    if (mat === mats.ground) return groundMaterial();
    if (mat.userData.painted) return mat.userData.painted.visible ? this.raw(mat.userData.painted) : mat.userData.painted;   // it brings its own painted twin (view/flame.js)
    if (mat.userData.uniforms?.uShelf) return waterMaterial();
    if (mat.uniforms?.uPits && mat.uniforms.uToMoon) { const m = moonMaterial(mat); if (m) { this.live.push([mat, m]); return m; } }
    if ([mats.prop, mats.propFacet, mats.propDry, mats.propLeaf].includes(mat)) return this.prop(mat, leafy);
    if (mat.isShaderMaterial || mat.isRawShaderMaterial || mat.isPointsMaterial || mat.isSpriteMaterial || mat.isLineBasicMaterial) return this.raw(mat);
    return this.wrap(mat);
  }

  prop(mat, leafy) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }), green = { value: mat === mats.propDry ? 0 : 1 };
    if (leafy) { m.defines = { LEAFY: 1 }; m.alphaToCoverage = true; }
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, paintUniforms, reachLook, { uLeafy: green, uCanopy0: land.uCanopy0, uCanopy1: land.uCanopy1, uCanopy2: land.uCanopy2 }); for (const k of NIGHT) sh.uniforms[k] = nightLook[k];
      sh.vertexShader = PROP_VERT.replace('FAR_CODE', FAR_VERT + CARD_GLSL); sh.fragmentShader = PROP_FRAG;
    };
    m.customProgramCacheKey = () => 'anime-prop' + (leafy ? '-leafy' : '');
    return m;
  }

  // The original's own changes to its shader, then ours.
  wrap(mat) {
    const m = mat.clone(), own = mat.onBeforeCompile, ownKey = mat.customProgramCacheKey(), flat = mat.isMeshBasicMaterial, see = mat.transparent;
    const u = { uSoft: { value: see && mat.isMeshLambertMaterial && !mat.map ? 1 : 0 }, uGloss: { value: mat.isMeshStandardMaterial && !(mat.userData.matt ?? (mat.roughness > 0.72 && mat.roughness < 1)) ? 1 : 0 }, uInkK: { value: mat.userData.ink ?? 1 } };   // userData.ink: weaker outlines, for small things
    if (see) m.defines = { ...m.defines, USE_TRANSPARENT_A: 1 };
    m.onBeforeCompile = (sh, r) => {
      own?.call(mat, sh, r);
      Object.assign(sh.uniforms, paintUniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAW;');
      sh.vertexShader = sh.vertexShader.includes(BENT) ? sh.vertexShader.replace(BENT, AT + BENT) : sh.vertexShader.replace(PLAIN.project_vertex, AT + PLAIN.project_vertex);
      let f = sh.fragmentShader;
      if (!flat && !f.includes('#include <shadowmask_pars_fragment>')) f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>');
      // Our code goes right before main(), after everything it needs; names that a prop's own patch already brought are left out.
      const pars = (f.includes('uFarMap') ? WRAP_PARS.replace(FAR_VERT, '') : WRAP_PARS) + (see ? VEIL : '');
      f = INFO_OUT + f.replace('void main() {', `${pars}\nvoid main() {`);
      for (const k of ['tonemapping_fragment', 'colorspace_fragment', 'fog_fragment', 'dithering_fragment']) f = f.replace(`#include <${k}>`, '');
      sh.fragmentShader = f.replace('#include <opaque_fragment>', flat ? FLAT_PAINT : WRAP_PAINT);
    };
    m.customProgramCacheKey = () => `anime-${flat ? 'flat' : 'wrap'}${see ? '-t' : ''}|${ownKey}`;
    this.live.push([mat, m]);
    return m;
  }

  raw(mat) {
    const u = mat.uniforms; if (u) mat.uniforms = {}; const m = mat.clone(), own = mat.onBeforeCompile, ownKey = mat.customProgramCacheKey(), add = mat.blending !== THREE.NormalBlending;
    if (u) m.uniforms = mat.uniforms = u;   // the same objects, so it moves with the original
    m.onBeforeCompile = (sh, r) => {
      own?.call(mat, sh, r);
      const see = mat.transparent && !mat.depthWrite && mat.depthTest, f = see ? sh.fragmentShader.replace(/void\s+main\s*\(/, m => VEIL + '\n' + m) : sh.fragmentShader, i = f.lastIndexOf('}'); if (see) Object.assign(sh.uniforms, { uVeilMap: paintUniforms.uVeilMap, uVeilFar: paintUniforms.uVeilFar, uVeilView: paintUniforms.uVeilView, uVeilOn: paintUniforms.uVeilOn });
      sh.fragmentShader = INFO_OUT + f.slice(0, i) + (see ? add ? '\n gl_FragColor *= cloudVeil();' : '\n gl_FragColor.a *= cloudVeil();' : '') + (add ? '\n gInfo = vec4(0.0);\n}' : '\n gInfo = vec4(0.5, 0.5, 0.0, gl_FragColor.a);\n}') + f.slice(i + 1);
    };
    m.customProgramCacheKey = () => `anime-raw${mat.transparent && !mat.depthWrite && mat.depthTest ? '-t' : ''}|${ownKey}`;
    this.live.push([mat, m]);
    return m;
  }

  // Follow the originals (called once a frame).
  follow() {
    for (const [a, b] of this.live) {
      if (a.color) b.color.copy(a.color); if (a.emissive) b.emissive.copy(a.emissive);
      for (const k of FOLLOW) if (a[k] !== undefined && b[k] !== a[k]) b[k] = a[k];
      if (a.map !== b.map) { b.map = a.map; b.needsUpdate = true; }
    }
  }
  dispose() { for (const t of this.twins.values()) for (const m of Object.values(t)) m.dispose(); this.twins.clear(); this.live.length = 0; }
}
