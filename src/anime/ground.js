// The painted land: meadows mixed from one ramp of greens, a patchwork of fields with paths and hedges, forest crowns,
// brushed rock and snow, beaches, rivers and lakes. It reads the same attributes the classic ground does (terrain.js):
// color, land (farm, forest), rockLook (mountain, granite, snow line, valley floor), relief, uv (1 = 9 m).
import * as THREE from 'three';
import { WATER } from '../sim/planet.js';
import { inlandLook, INLAND_GLSL } from '../view/inlandWater.js';
import { nightLook } from '../view/nightLights.js';
import { PAINT, INFO_OUT, paintUniforms } from './glsl.js';
import { land, water } from './palette.js';
import { iceGlsl, ICE_SNOW } from '../view/iceGround.js';
import { canyonGlsl } from '../view/canyonGround.js';
import { SHORE_GLSL } from '../view/shoreGround.js';
import { CROP_GLSL } from '../view/cropGround.js';
import { asiaGlsl } from '../view/asiaGround.js';

const VERT = /* glsl */`
  #define LAMBERT
  attribute vec2 land; attribute vec4 rockLook, relief;
  varying vec3 vW, vCol, vViewPosition; varying vec2 vLand, vQ; varying vec4 vRock, vRelief;
  #include <common>
  #include <normal_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    vCol = color.rgb; vLand = land; vRock = rockLook; vRelief = relief; vQ = uv * 9.0;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <normal_vertex>
    #include <begin_vertex>
    #include <project_vertex>
    vW = (modelMatrix * vec4(transformed, 1.0)).xyz;
    vViewPosition = -mvPosition.xyz;
    #include <worldpos_vertex>
    #include <shadowmap_vertex>
  }`;

// Also used by the sea: rivers and lakes from the inland map. Returns metres to the water's edge, negative in the water.
export const INLAND = /* glsl */`${INLAND_GLSL}
  float inlandDist(vec3 up) { vec3 g = uGeoA * up; return inlandLL(asin(clamp(g.z, -1.0, 1.0)), atan(g.y, g.x)); }`;
// Painted water: flat bands of colour, long strokes of reflected sky lying level across the view, a few bright ones.
export const WATERPAINT = /* glsl */`
  uniform vec3 uWaShore, uWaShallow, uWaMid, uWaDeep, uWaFoam, uWaSky, uWaDark;
  vec3 waterBands(float d, float wob) {   // d: 0 at the edge … about 1 where it turns deep
    vec3 c = mix(uWaShore, uWaShallow, smoothstep(0.02, 0.10, d + wob * 0.10));
    c = mix(c, uWaMid, smoothstep(0.24, 0.42, d + wob * 0.30));
    return mix(c, uWaDeep, smoothstep(0.62, 1.0, d + wob * 0.45));
  }
  vec3 mouthWater(vec3 w) { return mix(uWaShallow, uWaShore, 0.22 + 0.30 * aNoise(w * 0.03)); }   // where a river meets the sea: the ground and the sea paint the same pale water
  // V: from the camera to the place; up: its up. px: metres per pixel.
  vec3 waterPaint(vec3 c, vec3 w, vec3 V, vec3 up, float px, float calm) {
    float gz = 1.0 - clamp(dot(-V, up), 0.0, 1.0), fres = gz * gz * gz;
    vec3 sky = skyTone(reflect(V, up), 0.18 + 0.5 * (1.0 - gz));
    c = mix(c, sky, (0.18 + 0.62 * fres) * calm);
    // Strokes: stretched across the line of sight, so they always lie level like brush marks in a painting.
    vec3 f = V - up * dot(V, up); f /= max(length(f), 1e-3); vec3 s = cross(f, up);
    vec3 a = normalize(cross(up, vec3(0.31, 0.2, 0.93))), b = cross(up, a);
    vec2 p = vec2(dot(w, a), dot(w, b));
    float near = 1.0 - smoothstep(0.9, 4.0, px);
    float n1 = aNoise(vec3(p * 0.16 + vec2(uTime * 0.10, 0.0), uTime * 0.12)), n2 = aNoise(vec3(p * 0.45 + vec2(-uTime * 0.16, uTime * 0.1), 4.0 + uTime * 0.2));
    float rip = n1 * 0.6 + n2 * 0.4;
    c = mix(c, c * vec3(0.80, 0.90, 0.95), smoothstep(0.42, 0.36, rip) * 0.55 * near);
    c = mix(c, mix(sky, uWaFoam, 0.35), smoothstep(0.60, 0.66, rip) * 0.42 * near);
    return c;
  }
  // Sparkle on the sun's path: small flat dashes.
  float sunDash(vec3 w, vec3 V, vec3 up, float px) {
    vec3 H = normalize(uSun - V); float p = pow(max(dot(H, up), 0.0), 60.0);
    float n = aNoise(w * 0.55 + vec3(uTime * 0.5, -uTime * 0.4, uTime * 0.3));
    return smoothstep(0.62, 0.70, n * 0.6 + p * 0.45) * smoothstep(0.02, 0.25, p) * (1.0 - smoothstep(1.5, 8.0, px));
  }`;

const FRAG = /* glsl */`${INFO_OUT}
  #define LAMBERT
  uniform vec3 diffuse; uniform float opacity;
  varying vec3 vW, vCol, vViewPosition; varying vec2 vLand, vQ; varying vec4 vRock, vRelief;
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <lights_pars_begin>
  #include <normal_pars_fragment>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${PAINT}
  uniform vec3 uGrass0, uGrass1, uGrass2, uGrass3, uWheat, uWheat2, uCrop, uCrop2, uPlough, uHay, uPathC, uPathEdge, uHedgeC, uCanopy0, uCanopy1, uCanopy2;
  uniform vec3 uDryC, uRockLit, uRockDk, uRockWarm, uSnowA, uSandA, uSandWet;
  uniform float uGrassMix, uPatchAmt, uBrushAmt, uFieldK, uFieldM;
  uniform sampler2D uNightMap;
  ${INLAND}${WATERPAINT}
  ${SHORE_GLSL}${CROP_GLSL}${asiaGlsl('aNoise')}${iceGlsl('aHash', 'aNoise')}
  ${canyonGlsl('aHash', 'aNoise')}
  ${ICE_SNOW}

  // Four greens with brushed borders between them; w: how soft the borders are.
  vec3 grassRamp(float t) { return mix(mix(uGrass0, uGrass1, smoothstep(0.14, 0.26, t)), mix(uGrass2, uGrass3, smoothstep(0.72, 0.84, t)), smoothstep(0.42, 0.54, t)); }

  // One field: its colour at p (metres along and across its rows). near: 1 up close … 0 where rows are too small to draw.
  vec3 fieldPaint(float kind, vec2 p, float r, float near, float mid, vec4 b) {
    float rows, strokes = texture(uBrush, p / vec2(34.0, 13.0)).g - 0.5, fine = texture(uBrush, p.yx / vec2(9.0, 5.0)).r - 0.5;
    vec3 c;
    if (kind < 0.30) {                                   // wheat: golden, combed, with lighter tops
      c = mix(uWheat, uWheat2, smoothstep(0.35, 0.65, 0.5 + strokes * 1.1 * mid + (r - 0.5) * 0.5));
      c *= 1.0 + 0.22 * fine * near;
      rows = sin(p.y * 6.2832 / 3.4); c = mix(c, c * vec3(0.86, 0.77, 0.62), smoothstep(0.55, 0.95, rows) * 0.75 * near);
    } else if (kind < 0.50) {                            // young crop: green rows with dark gaps
      c = mix(uCrop, uCrop2, 0.25 + 0.4 * r + strokes * 0.5 * mid);
      rows = sin(p.y * 6.2832 / 3.0 + fine * 0.8 * near); c = mix(c, c * vec3(0.66, 0.78, 0.72), smoothstep(0.0, 0.7, rows) * near * 0.85);
      c = mix(c, c * vec3(1.22, 1.16, 1.0), smoothstep(0.6, 0.95, -rows) * near * 0.6);
    } else if (kind < 0.66) {                            // ploughed: brown furrows
      c = uPlough * (0.92 + 0.2 * r + 0.25 * strokes * mid);
      rows = sin(p.y * 6.2832 / 2.7); c = mix(c, c * vec3(0.68, 0.62, 0.60), smoothstep(0.05, 0.6, rows) * near * 0.8);
      c = mix(c, c * vec3(1.18, 1.16, 1.1), smoothstep(0.6, 0.95, -rows) * near * 0.5);
    } else if (kind < 0.78) {                            // hay: pale, mown in broad bands
      c = uHay * (0.95 + 0.12 * r); rows = sin(p.y * 6.2832 / 11.0); c *= 1.0 + 0.09 * sign(rows) * mid + 0.12 * strokes * mid;
    } else {                                             // dark green: beans, clover
      c = uCrop2 * (0.95 + 0.25 * r) * (1.0 + 0.3 * strokes * mid + 0.25 * fine * near);
    }
    return c;
  }

  // A canopy of round crowns seen from above: rgb-less, returns tone 0 (hollow) … 1 (lit top). size in metres.
  float crowns(vec2 p, float size, vec2 sunDir) {
    vec2 q = p / size, ip = floor(q), f = q - ip; float best = 0.0, tone = 0.12;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j)), h = aHash22(ip + o), c = o + 0.2 + 0.6 * h - f; float rad = 0.52 + 0.34 * h.y, d = length(c) / rad;
      float a = atan(c.y, c.x); d += 0.07 * sin(a * 7.0 + h.x * 6.3) + 0.05 * sin(a * 13.0 + h.y * 9.0);   // scalloped, leafy
      float top = (1.0 - d * d) * (0.6 + 0.5 * h.x);
      if (d < 1.0 && top > best) { best = top; vec2 n = -c / rad; tone = 0.42 + 0.46 * dot(n, sunDir) + 0.22 * (h.x - 0.5) + 0.16 * (1.0 - d); }
    }
    return tone;
  }

  void main() {
    vec3 up = normalize(vW); float h = length(vW) - RP, dist = length(vViewPosition), px = 0.7 * length(fwidth(vW));
    vec3 Nv = normalize(vNormal), N = normalize((vec4(Nv, 0.0) * viewMatrix).xyz), F = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(F, up) < 0.0) F = -F;
    float e = dot(up, uSun), near = 1.0 - smoothstep(0.22, 0.9, px), mid = 1.0 - smoothstep(1.2, 5.0, px), farK = 1.0 - smoothstep(6.0, 26.0, px);
    vec3 key, shade; dayLight(e, key, shade);
    vec4 b1 = texture(uBrush, vQ / 36.0), b2 = texture(uBrush, vQ.yx / 146.0 + 0.31), b3 = texture(uBrush, vQ / 610.0 + 0.17);
    vec3 vc = vCol; float lum = dot(vc, vec3(0.30, 0.60, 0.10));
    float white = min(vc.r, min(vc.g, vc.b)), icy = smoothstep(0.50, 0.66, white + (b2.b - 0.5) * 0.12 * farK);
    float slope = 1.0 - dot(N, up), rel = dot(N, uSun) - e, iceLand = 1.0 - smoothstep(-80.0, -40.0, vRock.z);   // the ice sheets, and the frozen sea
    float m = smoothstep(0.02, 0.30, vRock.x); vec3 geo = uGeoA * up, sk = shoreKind(geo);   // sk: grey shingle, black sand, Europe

    // ---- Green land: every meadow is mixed on one ramp, by the ground's own tone, brushed patches and the lie of the land.
    float green = smoothstep(-0.01, 0.06, vc.g - max(vc.r, vc.b)) * (1.0 - icy);
    float tone = 0.50 + (b3.b - 0.5) * 0.85 * uPatchAmt * farK + (b2.b - 0.5) * 0.62 * uPatchAmt * farK + (b2.r - 0.5) * 0.22 * mid + (b1.r - 0.5) * 0.30 * near + rel * 1.5 * (1.0 - m);
    tone += clamp((lum - 0.26) * 0.9, -0.18, 0.18);
    vec3 grass = grassRamp(tone);
    grass = mix(grass, grass * vec3(1.03, 0.94, 0.86), smoothstep(0.0, 0.25, vc.r - vc.g * 0.72));        // dry grass leans to straw
    if (vc.r > vc.g) { float w0 = smoothstep(0.02, 0.22, vc.r - vc.g); vc = mix(vc, vec3(lum) * vec3(1.42, 1.0, 0.56), 0.45 * w0); }   // canyon reds and dry golds: a little less raw
    float dab = (b1.r - 0.5) * near + (b2.r - 0.5) * mid; dab = smoothstep(0.06, 0.12, abs(dab)) * sign(dab);
    vec3 base = vc * 1.12 * (1.0 + dab * 0.07) * (1.0 + (b2.r - 0.5) * 0.35 * mid + (b1.g - 0.5) * 0.25 * near + rel * 0.9 * (1.0 - m) + (b3.b - 0.5) * 0.3 * farK);
    vec3 c = mix(base, grass, green * uGrassMix);
    // Short upright marks of grass, close to the camera.
    float tuft = texture(uBrush, vQ / vec2(7.0, 4.6)).r;
    c *= 1.0 - 0.20 * smoothstep(0.60, 0.78, tuft) * near * green; c = mix(c, c * vec3(1.20, 1.15, 0.92), smoothstep(0.30, 0.16, tuft) * near * green * 0.7);
    float ink = 0.55;

    // ---- Fields: a grid bent by soft noise, so edges run in easy hand-drawn curves; many cells stay meadow.
    float farm = smoothstep(0.05, 0.45, vLand.x) * uFieldK * (1.0 - m);
    if (farm > 0.02) {
      vec2 big = vec2(aNoise2(vQ / 820.0 + 3.0), aNoise2(vQ / 820.0 + 41.0)) - 0.5, sm = vec2(aNoise2(vQ / 105.0 + 7.0), aNoise2(vQ / 105.0 + 23.0)) - 0.5;
      vec2 q = vQ + big * 420.0 + sm * 34.0; float S = uFieldM * 1.25;
      vec2 cell = floor(q / S), f = fract(q / S), r = aHash22(cell), r2 = aHash22(cell + 71.3);
      // Each cell is cut once more, one way or the other, at its own place.
      vec2 a = vec2(0.0), z = vec2(1.0); float cut = 0.34 + 0.32 * r2.x, id = 0.0;
      if (r.x < 0.46) { if (f.x < cut) z.x = cut; else { a.x = cut; id = 1.0; } } else if (r.x < 0.90) { if (f.y < cut) z.y = cut; else { a.y = cut; id = 1.0; } }
      vec2 k = aHash22(cell * 1.7 + id * 37.0 + 5.1);
      vec2 e0 = (f - a) * S, e1 = (z - f) * S; float edge = min(min(e0.x, e0.y), min(e1.x, e1.y));   // metres to the field's edge
      float outer = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) * S, wob = (b1.r - 0.5) * 2.0 * mid;
      vec2 p = k.y < 0.5 ? q : q.yx;
      float isField = step(k.x, 0.80), kind = fract(k.x * 9.37 + k.y * 3.1);
      float own = fieldCrop(uGeoA * up, aHash2(cell * 1.31 + id * 11.0 + 2.2)); vec3 fc = own > 0.5 ? cropPaint(own, p, fract(k.x * 5.3 + k.y), near, mid) * (0.96 + 0.16 * (b1.g - 0.5) * mid) : fieldPaint(kind, p, k.y, near, mid, b1);   // the fields a country is known for (cropGround.js)
      float inside = smoothstep(2.6 - 0.4 * px, 3.4 + 0.6 * px, edge + wob * 0.6);
      float fringe = smoothstep(0.6, 2.6, edge + wob) * (1.0 - inside);
      vec3 avg = mix(c, (uWheat + uCrop + uPlough + uHay + uCrop2) * 0.2, 0.55);
      vec3 pc = mix(c, c * vec3(0.66, 0.80, 0.68), fringe * mid);                                       // a darker rim of long grass round each field
      pc = mix(pc, fc, inside * isField);
      // Paths along some of the big cells' edges, hedges along others.
      vec2 side = vec2(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)); vec2 ec = side.x < side.y ? vec2(floor(q.x / S + 0.5), 0.0) : vec2(0.0, floor(q.y / S + 0.5)) + 517.0;
      float way = aHash2(ec);
      if (way < 0.42) { float w0 = 1.25 + (b1.b - 0.5) * 0.5; pc = mix(pc, uPathEdge, (1.0 - smoothstep(w0 + 0.5, w0 + 1.2 + px, outer + wob * 0.3)) * 0.7); pc = mix(pc, uPathC * (0.95 + 0.2 * (b1.a - 0.5) * near), 1.0 - smoothstep(w0 - 0.2, w0 + 0.4 + px, outer + wob * 0.25)); }
      else if (way > 0.60) {
        float hg = crowns(vQ, 4.6, normalize(vec2(0.6, 0.7))), hw = 2.5 + (b1.r - 0.5) * 2.2;
        pc = mix(pc, mix(uHedgeC, uCanopy2, smoothstep(0.48, 0.62, hg) * 0.75) * mix(1.0, 0.72 + 0.4 * hg, near), (1.0 - smoothstep(hw - 0.4, hw + 0.5 + px, outer)) * step(0.22, aNoise2(vQ / 19.0 + 5.0)));
      }
      c = mix(c, mix(avg, pc, farK), farm);
      vec2 at = degAt(geo); if (at.y > 79.0) { float st = stepsAt(at); if (st > 0.0) c = mix(c, stepsPaint(h, vW), farm * smoothstep(0.1, 0.5, st) * smoothstep(0.004, 0.02, slope)); }   // rice on the hillsides (asiaGround.js)
    }

    if (vc.r > vc.b * 1.6 && farm < 0.5) { vec2 at = degAt(geo); if (at.y > 37.0 && at.y < 107.0) { float du = duneSea(at) * (1.0 - m) * (1.0 - farm); if (du > 0.01) c = dunePaint(c, du, vW, vQ, rel, px); } }   // dunes

    // ---- Forest floor: crowns up close and from far, so the woods read as woods where the trees themselves thin out.
    float wood = vLand.y * (1.0 - icy);
    vec2 sd = normalize(vec2(0.55, 0.65));
    if (wood > 0.02) {
      float cr = crowns(vQ, 9.5, sd), cr2 = crowns(vQ + 40.0, 26.0, sd);
      float t = mix(mix(0.42, cr2, 1.0 - smoothstep(9.0, 22.0, px)), cr, (1.0 - smoothstep(2.6, 7.0, px)) * 0.8) + (b2.b - 0.5) * 0.35 * farK + rel * 1.2;
      vec3 w0 = mix(uCanopy0, uCanopy1, smoothstep(0.22, 0.46, t)); w0 = mix(w0, uCanopy2, smoothstep(0.54, 0.80, t));
      float deepW = deepWoods(geo); if (deepW > 0.0) { t -= rel * 0.95; w0 = mix(w0, mix(mix(vec3(0.011, 0.043, 0.037), vec3(0.026, 0.085, 0.054), smoothstep(0.20, 0.48, t)), vec3(0.068, 0.172, 0.078), smoothstep(0.52, 0.80, t)), deepW); }   // dark cloud forest
      c = mix(c, w0, wood * 0.94); green = mix(green, 1.0, wood);
    }

    // ---- Mountains, and any steep ground: brushed rock above green or golden slopes, snow over it.
    vec3 M = N; float steep = smoothstep(0.05, 0.22, slope) * (1.0 - green * 0.8), rocky = max(m, steep);
    float snowW = 0.0;
    if (rocky > 0.01) {
      // Strokes run down the slope: along the height, and across it along whichever flat axis lies more level here (which way
      // the ground falls, from screen derivatives, only chooses between the two, so its noise cannot scramble the marks).
      vec2 q1 = dFdx(vQ), q2 = dFdy(vQ); float h1 = dFdx(h), h2 = dFdy(h); vec2 fall = vec2(h1 * q2.y - h2 * q1.y, h2 * q1.x - h1 * q2.x); fall *= fall;
      float ax = smoothstep(0.35, 0.65, fall.x / max(fall.x + fall.y, 1e-12)); vec2 ra = vec2(h * 1.25, vQ.x), rb = vec2(h * 1.25 + 37.0, vQ.y);
      #define RUN(size, bias) (mix(texture(uBrush, ra / size, bias).g, texture(uBrush, rb / size, bias).g, ax) - 0.5)
      float st = RUN(vec2(120.0, 62.0), 0.0), st2 = RUN(vec2(44.0, 24.0), 0.0), sw = RUN(vec2(150.0, 84.0), 2.5), bl = b2.b - 0.5;
      float sl = 1.0 - clamp(dot(F, up), 0.0, 1.0), lift = h - vRock.w, crest = vRelief.y;
      M = normalize(mix(N, F, 0.72 * rocky * (1.0 - 0.6 * smoothstep(8.0, 30.0, px))));
      float lat = asin(clamp((uGeoA * up).z, -1.0, 1.0)) * 57.2958, rain = max(1.0 - smoothstep(-34.5, -30.5, lat + bl * 3.0), smoothstep(-17.0, -10.0, lat)), cany = canyonAtZ(vRock.z) * (1.0 - smoothstep(51.0, 55.0, h + bl * 4.0));
      if (lat > 8.0) rain = 1.0 - smoothstep(0.0, 0.07, vCol.r - vCol.g + bl * 0.04);                    // the north: dry where the land itself is golden
      float span = max(vRock.z - vRock.w, 30.0), high = clamp(lift / span, 0.0, 1.4);
      // Rock where it is steep and high, grass running up between; on dry ranges the rock comes lower.
      float bare = m * smoothstep(-0.03, 0.05, (sl - 0.30) * 0.55 + (high - mix(0.20, 0.50, rain)) * 0.62 + st * 0.55 + bl * 0.34 - crest * 0.05) * smoothstep(0.03, 0.09, sl) * smoothstep(1.0, 6.0, lift + bl * 6.0);
      bare = mix(bare, m * smoothstep(0.07, 0.10, sl + st * 0.03), cany);                                 // canyon walls: rock wherever it is steep
      bare = max(bare, iceLand);                                                                         // nothing grows between the ice and the rock
      float grit = 1.0 + st * 0.50 + st2 * 0.34 * mid;
      vec3 rk = mix(uRockWarm, uRockLit, clamp(abs(vRock.y) + 0.45 + rain * 0.4 + bl * 0.8, 0.0, 1.0)) * grit;
      float dark = smoothstep(0.05, 0.10, st * 0.55 + st2 * 0.60 * mid + bl * 0.25), pale = smoothstep(0.06, 0.11, -st * 0.45 - st2 * 0.55 * mid + bl * 0.20);   // laid-on strokes, a dark tone and a pale one
      rk = mix(rk, rk * vec3(0.77, 0.80, 0.87), dark * 0.75 * farK); rk = mix(rk, rk * vec3(1.13, 1.11, 1.07), pale * 0.8 * farK);
      if (cany > 0.0) rk = mix(rk, canyonRock(h, vW, px) * mix(vec3(1.12), vec3(1.30, 1.12, 0.98), pale * 0.6) * (1.0 + st * 0.42 + st2 * 0.30 * mid) * mix(vec3(1.0), vec3(0.76, 0.74, 0.86), dark * 0.6 * farK), cany);
      rk = mix(rk, rk * vec3(0.80, 0.80, 0.86), smoothstep(0.05, 0.6, -crest) * 0.8);                    // clefts
      rk = mix(rk, rk * 1.15, smoothstep(0.15, 0.8, crest));
      rk = mix(rk, vec3(dot(rk, vec3(0.3, 0.55, 0.15))) * vec3(0.50, 0.50, 0.56), sk.y);                       // Iceland's black basalt
      // Slopes: green where it rains (the south, the tropics), a paler straw than the plains in the dry middle of the Andes.
      float hill = smoothstep(0.012, 0.06, sl), gt = st * hill, gt2 = st2 * hill;                          // strokes down the slopes only: on level ground they would be scratches
      vec3 slopeC = mix(mix(c, uDryC, 0.6 - 0.55 * cany), grassRamp(0.40 + gt * 0.55 + bl * 0.35 + (b2.r - 0.5) * 0.3 * (1.0 - hill) * mid + crest * 0.18 - high * 0.22), max(rain, green) * 0.85) * vec3(0.90, 0.93, 1.0);
      c = mix(c, slopeC * (1.0 + gt * 0.32 + gt2 * 0.18 * mid), m * (1.0 - bare));
      // Woods climb the lower slopes in clumps.
      float grove = m * (1.0 - bare) * max(rain, green) * smoothstep(0.50, 0.58, b2.b * 0.6 + b3.r * 0.4 + st * 0.3) * smoothstep(2.0, 8.0, lift) * (1.0 - smoothstep(0.45, 0.60, high));
      if (grove > 0.02) {
        float cr = mix(0.42 + (b2.r - 0.5) * 0.5, crowns(vQ, 11.0, sd), 1.0 - smoothstep(2.6, 7.0, px));
        vec3 w0 = mix(uCanopy0, uCanopy1, smoothstep(0.26, 0.44, cr)); w0 = mix(w0, uCanopy2, smoothstep(0.58, 0.72, cr)); c = mix(c, w0, grove * 0.92);
      }
      c = mix(c, rk, bare);
      // Snow: whole on the summits, in brushed tongues down the clefts below.
      float sn = h - vRock.z + 4.0 + (textureLod(uBrush, vQ / 210.0, 3.0).b - 0.5) * 34.0 + sw * 34.0 - crest * 22.0 - max(sl - 0.34, 0.0) * 90.0;
      if (iceLand > 0.0) sn = mix(sn, iceSnow(sl, lift, (textureLod(uBrush, vQ / 210.0, 3.0).b - 0.5) + sw * 0.9, crest), iceLand);
      snowW = m * smoothstep(-1.5 - px, 1.5 + px, sn);
      c = mix(c, uSnowA * mix(vec3(1.0), vec3(0.74, 0.86, 0.94), dark * 0.6 * farK), snowW);
      c = mix(c, base * grit, (1.0 - m) * steep * 0.8);
      ink = mix(ink, 0.8, rocky);
    }
    float ice = max(icy * (1.0 - iceLand), snowW); icy = mix(icy, snowW, iceLand);
    if (icy > 0.01) c = mix(c, uSnowA * mix(vec3(1.0), vec3(0.62, 0.80, 0.90), max(smoothstep(0.52, 0.60, b2.b * 0.6 + b1.g * 0.4) * 0.35, smoothstep(0.02, -0.05, rel + (b2.g - 0.5) * 0.10) * 0.85)), icy * (1.0 - snowW));
    if (iceLand > 0.0) {   // the great ice: plates and leads at sea, crevasses and blue cliffs on land (iceGround.js)
      float atSea = 1.0 - smoothstep(-112.0, -98.0, vRock.z), lie = 1.0 - clamp(dot(F, up), 0.0, 1.0), lift = h - vRock.w;
      vec3 tint = iceSheet(vW, h, lie * (1.0 - smoothstep(1.0, 4.0, lift)), px);
      if (atSea > 0.0) { vec4 si = iceSea(vW, px); tint = mix(tint, si.rgb, atSea); c = mix(c, uWaMid * 0.9, si.a * atSea); snowW *= 1.0 - si.a * atSea; }
      float side = dot(normalize(up - iceFacet(vW) * 1.3), uSun) - e, wash = smoothstep(0.012, -0.022, side + (b2.g - 0.5) * 0.035 + (b1.r - 0.5) * 0.02 * mid) * farK * (1.0 - smoothstep(0.05, 0.16, lie));   // its big planes: pale blue where they turn from the sun
      c *= mix(vec3(1.0), tint * mix(vec3(1.0), vec3(0.80, 0.895, 0.955), wash * 0.75), iceLand * snowW);
    }

    // ---- Beach.
    float bn = (b1.b - 0.5) * 0.9 * mid, sandTop = ${WATER.toFixed(2)} + 1.55 - 0.75 * mix(smoothstep(0.66, 0.78, geo.z), sk.x, sk.z);   // narrow shingle in the cold north
    float sand = (1.0 - smoothstep(-0.08, 0.08, h - sandTop + bn)) * (1.0 - icy) * smoothstep(-80.0, -40.0, vRock.z);
    if (sand > 0.0) {
      float wet = 1.0 - smoothstep(0.12, 0.36, h - ${WATER.toFixed(2)} - 0.1 + bn * 0.25); vec3 sc = mix(uSandA * (1.0 + (b1.g - 0.5) * 0.18 * mid), uSandWet, wet);
      sk.x = mix(clamp(vRock.y, 0.0, 1.0), sk.x, sk.z); sc = shoreSand(sc, sk, vec3(0.72, 0.73, 0.74), 0.8);
      c = mix(c, sc, sand);
      c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.22, abs(h - sandTop + bn))) * mid;                       // a darker line where grass meets sand
    }

    // ---- Light: flat land in the sun is the full colour; what turns away or lies in shadow goes cool.
    float sunAt = min(getShadowMask(), farShade(vW, N)), cl = cloudSun(vW, b2.r * 0.5 + b3.b * 0.5);
    float nl = dot(M, uSun), brush = (b2.g - 0.5) * 0.16 * farK;
    float face = mix(smoothstep(-0.03, 0.10, nl), smoothstep(-0.02, 0.12, nl + brush - 0.02), rocky);
    float lit = face * sunAt * cl;
    lit *= 1.0 - 0.38 * (1.0 - farSoft(vW)) * (1.0 - 0.6 * m);
    vec3 sh = shade * mix(vec3(1.0), vec3(1.66, 1.24, 1.12), ice) * mix(1.0, 0.86 + 0.5 * clamp(0.5 + 0.5 * dot(M, normalize(up - uSun * 0.6)), 0.0, 1.0), rocky);
    vec3 kk = key * mix(1.0, 0.90 + 0.30 * smoothstep(0.35, 0.85, nl), rocky) * mix(1.0, 0.94, ice);
    vec3 o = c * mix(sh, kk, lit);

    // ---- Rivers and lakes.
    float di = inlandDist(up);
    if (di < 40.0) {
      float dd = di - clamp(px * 0.6 - 3.0, 0.0, 20.0), wob = (b1.r - 0.5) * 1.2 * mid;
      float wet = 1.0 - smoothstep(-0.5 * px, 0.5 * px, dd + wob * 0.35);
      float bank = smoothstep(2.6 + px, 0.4, dd + wob) * (1.0 - wet) * mid;
      o = mix(o, o * vec3(0.62, 0.72, 0.62), bank * 0.75);                                               // long dark grass on the bank
      if (wet > 0.0) {
        float deep = clamp(-di / 20.0, 0.0, 1.0), salt = 1.0 - smoothstep(0.1, 1.2, h - (${WATER.toFixed(2)})); vec3 V = normalize(vW - uCam);
        vec3 wc = mix(waterBands(deep, b2.r - 0.5), mouthWater(vW), salt);
        wc = mix(wc, uWaDark, 0.55 * (1.0 - smoothstep(0.0, 2.2, -dd + wob)) * mid * (1.0 - salt));                      // the bank's own reflection
        wc = waterPaint(wc, vW, V, up, px, 1.0);
        wc = mix(wc, uWaFoam, 0.75 * (1.0 - smoothstep(0.18, 0.42 + 0.2 * px, abs(-dd - 0.75 + wob * 0.5))) * near);
        wc *= mix(shade * 1.25, key, mix(mix(0.35, 1.0, sunAt * cl), mix(0.25, 1.0, sunAt * cl) * smoothstep(-0.03, 0.05, e), salt));   // at the sea, lit as the sea is (water.js)
        wc += uWaFoam * key * sunDash(vW, V, up, px) * 0.8 * sunAt;
        o = mix(o, wc, wet); ink *= 1.0 - wet; Nv = normalize(mix(Nv, normalize((viewMatrix * vec4(up, 0.0)).xyz), wet));
      }
    }
    // ---- Mist: pale torn banks lying along the flanks of the mountains, seen from some way off.
    if (m > 0.01 && dist > 220.0) {
      vec2 mq = vQ + vec2(uTime * 0.7, uTime * 0.3); float lift = h - vRock.w, top = max(vRock.z - vRock.w, 30.0), at = lift / top;
      float bank = textureLod(uBrush, mq / vec2(1500.0, 900.0), 2.0).b * 0.62 + texture(uBrush, mq / vec2(420.0, 260.0)).b * 0.24 + texture(uBrush, mq / vec2(160.0, 120.0)).g * 0.14;
      bank = smoothstep(0.52, 0.66, bank + 0.10 * (1.0 - abs(at - 0.34) * 4.0)) * smoothstep(0.02, 0.16, at) * (1.0 - smoothstep(0.50, 0.85, at)) * smoothstep(220.0, 620.0, dist) * m * uMist * 1.5;
      o = mix(o, mix(skyTone(normalize(vW - uCam), 0.06), vec3(0.93, 0.94, 0.92) * key, 0.55), clamp(bank, 0.0, 0.88)); ink *= 1.0 - clamp(bank * 1.4, 0.0, 1.0);
    }
    // ---- Night: lamplight on the ground around towns.
    float nt = 1.0 - smoothstep(-0.12, -0.03, e);
    if (nt > 0.0) o += c * vec3(1.0, 0.60, 0.30) * texture(uNightMap, llUv(up)).r * 0.17 * nt * (1.0 + 2.5 * smoothstep(800.0, 6000.0, dist));

    gl_FragColor = vec4(inAir(o, vW, dist, h), 1.0);
    gInfo = info(normalize(mix(Nv, normalize((viewMatrix * vec4(M, 0.0)).xyz), rocky)), ink * (1.0 - 0.94 * smoothstep(120.0, 1000.0, dist)));
  }`;

export function groundMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, paintUniforms, land, water, { uInlandMap: inlandLook.uInlandMap, uInlandBox: inlandLook.uInlandBox, uInlandAt: inlandLook.uInlandAt, uNightMap: nightLook.uNightMap });
    sh.vertexShader = VERT; sh.fragmentShader = FRAG;
  };
  m.customProgramCacheKey = () => 'anime-ground';
  return m;
}
