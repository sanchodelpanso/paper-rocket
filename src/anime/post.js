// The last step, over the whole picture: a brush filter (each pixel takes the calmest patch of colour around it, a Kuwahara
// filter with eight sectors), ink lines where depth or direction jumps, soft beams from the sun (and paper grain, off: uGrain in palette.js).
import * as THREE from 'three';
import { finish } from './palette.js';
import { frame } from './glsl.js';

const FRAG = /* glsl */`
  varying vec2 vS;
  #include <common>
  uniform sampler2D tCol, tInfo, uBrush, uVeilMap; uniform float uVeilOn; uniform highp sampler2D tDepth;
  uniform vec2 uTexel; uniform vec4 uProj;   // uProj: near, far, height / 1080, aspect
  uniform float uInk, uInkWidth, uPaintR, uGrain, uSat, uContrast, uBeam, uTime; uniform vec3 uInkCol, uBeamCol; uniform vec2 uSunAt; uniform float uBeamTurn;
  float inv(vec2 uv) { float D = texture2D(tDepth, uv).r; return mix(1.0 / uProj.x, 1.0 / uProj.y, D); }   // 1 / distance: straight across any flat face
  float luma(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
  // OVER: a picture with holes in it (alpha), laid over the finished one: its colours are already weighed by their alpha.
  #ifdef OVER
    #define COL vec4
    #define GET(p) texture2D(tCol, p)
    #define SUM(q) (q.r + q.g + q.b + q.a)
  #else
    #define COL vec3
    #define GET(p) texture2D(tCol, p).rgb
    #define SUM(q) (q.r + q.g + q.b)
  #endif

  // Without samples (pipeline.js, edges) stairs along an edge are smoothed here: a look at the four corners tells which way the edge runs, then a blend along it (FXAA).
  #ifdef SOFT
    float tone(COL c) { return sqrt(max(luma(c.rgb), 0.0)) + (SUM(c) - (c.r + c.g + c.b)); }
    COL first(vec2 uv) {
      vec2 e = uTexel; COL m = GET(uv); float a = tone(GET(uv - e)), b = tone(GET(uv + vec2(e.x, -e.y))), c = tone(GET(uv + vec2(-e.x, e.y))), d = tone(GET(uv + e)), t = tone(m), lo = min(t, min(min(a, b), min(c, d))), hi = max(t, max(max(a, b), max(c, d)));
      if (hi - lo < max(0.03, hi * 0.06)) return m;
      vec2 g = vec2(c + d - a - b, a + c - b - d); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * 0.03, 0.008)), -8.0, 8.0) * e;
      COL p = 0.5 * (GET(uv - g / 6.0) + GET(uv + g / 6.0)), q = 0.5 * p + 0.25 * (GET(uv - g * 0.5) + GET(uv + g * 0.5)); float z = tone(q); return z < lo || z > hi ? p : q;
    }
  #else
    #define first(p) GET(p)
  #endif

  COL brushed(vec2 uv, COL c0, float R) {
    COL sum = COL(0.0); float ws = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398 + 0.39; vec2 d = vec2(cos(a), sin(a)), n = vec2(-d.y, d.x);
      COL c1 = GET(uv + d * R * 0.42 * uTexel), c2 = GET(uv + (d + n * 0.36) * R * 0.92 * uTexel), c3 = GET(uv + (d - n * 0.36) * R * 0.92 * uTexel);
      COL m = (c0 + c1 + c2 + c3) * 0.25, q = (c0 * c0 + c1 * c1 + c2 * c2 + c3 * c3) * 0.25 - m * m; float v = max(SUM(q), 0.0) / (luma(m.rgb) * luma(m.rgb) + 0.01);
      float w = 1.0 / (1e-5 + v * v * 900.0 + v * 2.0 + 0.002); sum += m * w; ws += w;
    }
    return sum / ws;
  }

  void main() {
    vec2 uv = vS; vec4 I = texture2D(tInfo, uv); COL cc = first(uv); float k = uProj.z;
    float R = uPaintR * k * mix(1.0, 0.30, smoothstep(0.88, 1.0, I.b)); if (R > 0.6) cc = brushed(uv, cc, R);
    #ifdef OVER
      float A = clamp(max(cc.a, max(cc.r, max(cc.g, cc.b))), 0.0, 1.0); if (A < 0.004) discard; vec3 c = cc.rgb / A;   // (light that only adds, like fire, covers as much as it shines)
      float mx = max(c.r, max(c.g, c.b)); if (mx > 1.0) c = mix(c / mx, vec3(1.0, 0.96, 0.86), clamp((mx - 1.8) * 0.16, 0.0, 0.75));   // fire keeps its colour, only its heart turns white
    #else
      vec3 c = cc;
    #endif

    // Ink: on the nearer side of every edge, thinner and paler with distance (gInfo's blue fades it).
    if (I.b > 0.02) {
      float w = uInkWidth * max(k, 0.6), z0 = inv(uv), depthE = 0.0, normE = 0.0;
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 0.785398; vec2 o = vec2(cos(a), sin(a)) * uTexel * w;
        float jump = (2.0 * z0 - inv(uv + o) - inv(uv - o)) / z0; depthE = max(depthE, jump);
        normE = max(normE, length(texture2D(tInfo, uv + o).rg - texture2D(tInfo, uv - o).rg));
      }
      #ifdef SOFT
        normE *= smoothstep(1.0 / (170.0 * k), 1.0 / (55.0 * k), z0);   // lines within a face (the ribs of a tin wall) end before they get thinner than a pixel: without samples they would break into dashes
      #endif
      float line = smoothstep(0.018, 0.075, depthE); line = max(line, smoothstep(0.20, 0.42, normE) * smoothstep(0.70, 0.80, I.b) * 0.62);
      float strong = smoothstep(0.02, 0.6, I.b); c = mix(c, mix(c * mix(vec3(0.42, 0.52, 0.60), vec3(0.30), strong), uInkCol, 0.38 * strong), line * uInk * (0.25 + 0.75 * strong));
    }
    // Beams fanning out from the sun.
    if (uBeam > 0.0) {
      vec2 p = (uv - uSunAt) * vec2(uProj.w, 1.0); float r = length(p), a = atan(p.y, p.x) - uBeamTurn;
      float f = texture2D(uBrush, vec2(a * 0.35 + uTime * 0.0006, 0.37), 2.0).g * 0.6 + texture2D(uBrush, vec2(a * 0.11 - uTime * 0.0004, 0.81), 1.0).g * 0.4, open = 1.0;
      if (uVeilOn > 0.5) {   // a cloud before the sun takes the beams away, and they are faint against white
        if (all(lessThan(abs(uSunAt - 0.5), vec2(0.5)))) { open = 0.0; for (int i = 0; i < 6; i++) { float q = float(i) * 1.0472; open += texture2D(uVeilMap, uSunAt + vec2(cos(q) / uProj.w, sin(q)) * 0.03).a / 6.0; } }
        open *= mix(0.35, 1.0, texture2D(uVeilMap, uv).a);
      }
      float ray = open * smoothstep(0.36, 0.80, f) * smoothstep(1.7, 0.15, r);
      if (ray > 0.004) {   // what stands before the sun (a mountain, a wing) cuts the ray: a look along the way to the sun, as far as it is in the picture, counts the open sky
        vec2 way = uSunAt - uv, side = (step(0.0, way) - uv) / (sign(way) * max(abs(way), 1e-5) + step(abs(way), vec2(0.0)) * 1e-5); way *= clamp(min(side.x, side.y), 0.0, 1.0);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sky = 0.0;
        for (int i = 0; i < 14; i++) sky += step(0.9999999, texture2D(tDepth, uv + way * (float(i) + j) / 14.0).r);
        c = mix(c, uBeamCol, uBeam * ray * smoothstep(0.0, 0.6, sky / 14.0));
      }
    }
    c = max(c, 0.0); float l = luma(c); c = mix(vec3(l), c, uSat);
    vec3 g = pow(max(c, 0.0), vec3(0.4545)); g = (g - 0.5) * uContrast + 0.5; g = mix(g, 1.0 - exp(-(g - 0.86) / 0.16) * 0.16 + 0.02, step(0.86, g));   // a soft shoulder
    vec2 pq = uv / uTexel / (512.0 * max(k, 0.75)); g += (texture2D(uBrush, pq).a - 0.5) * uGrain + (texture2D(uBrush, pq * 0.37).r - 0.5) * uGrain * 0.7;
    gl_FragColor = vec4(pow(clamp(g, 0.0, 1.0), vec3(2.2)), 1.0);
    #include <colorspace_fragment>
    #ifdef OVER
      gl_FragColor = vec4(gl_FragColor.rgb * A, A);
    #endif
  }`;

export class Finish {
  constructor(over = false) {   // over: laid over what is on the screen already
    this.over = over;
    this.u = { ...finish, uBrush: frame.uBrush, uTime: frame.uTime, uVeilMap: frame.uVeilMap, uVeilOn: frame.uVeilOn, tCol: { value: null }, tInfo: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector4() },
      uBeam: { value: 0 }, uBeamTurn: { value: 0 }, uBeamCol: { value: new THREE.Color('#fff6dc') }, uSunAt: { value: new THREE.Vector2() } };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const m = new THREE.Mesh(g, this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 vS; void main() { vS = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, ...(over ? { defines: { OVER: 1 }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {}) }));
    m.frustumCulled = false; this.scene.add(m);
  }
  soft(on) { const d = this.mat.defines ||= {}; if (!!d.SOFT !== on) { if (on) d.SOFT = 1; else delete d.SOFT; this.mat.needsUpdate = true; } return this; }
  dispose() { this.scene.children[0].geometry.dispose(); this.mat.dispose(); }
}
