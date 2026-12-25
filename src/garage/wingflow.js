// The wind round one or more real wings in 3D, for the particles on the graphics chip (GLSL) and for the few things JavaScript
// moves itself. Slice by slice the air follows the section's own flow (sim/panels.js: panels and stall swirls); past the tip that
// flow fades. Added to it are the long swirls every lifting wing trails: air slips round the tip from the hard-pressed underside to the
// thin air on top and rolls up behind. They push the air behind the wing down, which is what holds the wing up.
//
// A wing here: { panels: PanelWing (already stepped and solved), plan: s => ({ le, chord, y }) as in tools/build_plane.py (x forward), s0, s1: from root to
// tip, scale, pivot: the point of the plan it turns about ([x forward, y]), frame: Matrix4 from the wing's wind frame (x downwind, y up, z from root to
// tip, origin at the pivot) to the overlay's frame, mirror: true if a wall (or the other wing) stands at the root }.
import * as THREE from 'three';

const N = 64, V = 150, S = 17, ROWS = 4, TAU = Math.PI * 2;
export const wingGlsl = n => /* glsl */`
  uniform highp sampler2D tWing; uniform mat4 uTo[${n}]; uniform mat3 uBack[${n}]; uniform vec4 uTurn[${n}], uSpan[${n}], uLoad[${n}]; uniform ivec2 uCount[${n}]; uniform vec4 uWind;   // uWind: speed, how muddled the free air is, time
  // uTurn: cos, sin of the angle, the onset's fall, how much is drawn in · uSpan: root, tip, mirror's place, mirrored? · uLoad: circulation at the root (m²/s per m/s of wind), core of the tip swirl, chord at the tip
  vec4 station(int w, float s) { float f = clamp((s - uSpan[w].x) / (uSpan[w].y - uSpan[w].x), 0.0, 1.0) * ${S - 1}.0; int i = min(int(f), ${S - 2}); return mix(texelFetch(tWing, ivec2(i, w * ${ROWS} + 3), 0), texelFetch(tWing, ivec2(i + 1, w * ${ROWS} + 3), 0), f - float(i)); }
  // A straight swirl that starts at a and runs downwind for ever.
  vec3 trail(vec3 p, vec3 a, float g, float core) { vec3 d = p - a; float r2 = d.y * d.y + d.z * d.z; return vec3(0.0, d.z, -d.y) * (g / ${TAU.toFixed(6)} / (r2 + core * core) * 0.5 * (1.0 + d.x / sqrt(dot(d, d) + 1e-5))); }
  void wing(int w, vec3 p, inout vec3 vel, inout float mud) {
    vec3 q = (uTo[w] * vec4(p, 1.0)).xyz, o = vec3(0.0); float s = q.z, tip = uSpan[w].y, ct = uLoad[w].z, wz = smoothstep(tip + 0.45 * ct, tip - 0.12 * ct, s);
    if (uSpan[w].w < 0.5) wz *= smoothstep(uSpan[w].x - 0.45 * ct, uSpan[w].x + 0.12 * ct, s);
    vec4 st = station(w, s); vec2 X = vec2(q.x - (st.x * uTurn[w].x + st.y * uTurn[w].y), q.y - (st.y * uTurn[w].x - st.x * uTurn[w].y)) / st.z;
    if (wz > 0.001 && abs(X.x) < 5.0 && abs(X.y) < 3.0) {
      vec2 v = vec2(0.0); float turn = 0.0; int n = uCount[w].x, m = uCount[w].y, row = w * ${ROWS};
      for (int i = 0; i < n; i++) {
        vec4 e = texelFetch(tWing, ivec2(i, row), 0), g = texelFetch(tWing, ivec2(i, row + 1), 0); vec2 a = X - e.xy, b = X - e.zw, t = g.xy;
        float L = log((dot(a, a) + 1e-12) / (dot(b, b) + 1e-12)) * ${(1 / (2 * TAU)).toFixed(8)}, B = atan((a.y * t.x - a.x * t.y) * g.z, dot(a, b)) * ${(1 / TAU).toFixed(8)}, gam = uLoad[w].w, f = g.w * L - gam * B, h = g.w * B + gam * L;
        v += f * t + h * vec2(-t.y, t.x); turn += B;
      }
      if (abs(turn) > 0.5) v *= 0.0;
      for (int i = 0; i < m; i++) { vec4 e = texelFetch(tWing, ivec2(i, row + 2), 0); vec2 d = X - e.xy - vec2(0.07 * sin(s * 5.0 + float(i) * 0.31) * smoothstep(0.7, 1.6, e.x), 0.0); float r2 = dot(d, d); v += vec2(-d.y, d.x) * (e.z / (r2 + e.w)); mud += wz * abs(e.z) * 14.0 * exp(-r2 * 46.0); }
      o.xy += v * wz;
    }
    float g = uLoad[w].x, ts = mix(uSpan[w].x, tip, 0.93); vec2 tp = vec2(st.x * uTurn[w].x + st.y * uTurn[w].y, 0.0); vec4 te = station(w, ts); vec3 a = vec3(te.x * uTurn[w].x + te.y * uTurn[w].y + 0.4 * te.z, te.y * uTurn[w].x - te.x * uTurn[w].y - 0.03, ts);
    o += trail(q, a, g, uLoad[w].y); if (uSpan[w].w > 0.5) { vec3 b = a; b.z = 2.0 * uSpan[w].z - ts; o += trail(q, b, -g, uLoad[w].y); }
    vel += uBack[w] * o;
  }
  // Out of the wing again, if a step has carried a particle into it (or grazing its skin).
  vec3 skin(int w, vec3 p) {
    vec3 q = (uTo[w] * vec4(p, 1.0)).xyz; float s = q.z; if (s > uSpan[w].y || (uSpan[w].w < 0.5 && s < uSpan[w].x)) return p;
    vec4 st = station(w, s); vec2 X = vec2(q.x - (st.x * uTurn[w].x + st.y * uTurn[w].y), q.y - (st.y * uTurn[w].x - st.x * uTurn[w].y)) / st.z; if (X.x < -0.3 || X.x > 0.8 || abs(X.y) > 0.45) return p;
    vec2 nn = vec2(0.0, 1.0), np = X; float turn = 0.0, near = 1e6; int row = w * ${ROWS};
    for (int i = 0; i < uCount[w].x; i++) { vec4 e = texelFetch(tWing, ivec2(i, row), 0), g = texelFetch(tWing, ivec2(i, row + 1), 0); vec2 a = X - e.xy, b = X - e.zw, t = g.xy; turn += atan((a.y * t.x - a.x * t.y) * g.z, dot(a, b)); vec2 k = e.xy + t * clamp(dot(a, t), 0.0, g.z); float d = dot(X - k, X - k); if (d < near) { near = d; nn = vec2(-t.y, t.x); np = k; } }
    return abs(turn) > 3.1416 || near < 0.000036 ? p + uBack[w] * vec3((np + nn * 0.006 - X) * st.z, 0.0) : p;
  }`;

export class WingFlow {
  constructor(wings, wind = 5, way = [1, 0, 0]) {   // way: where the free wind blows, in the overlay's frame
    this.wings = wings; const n = this.n = wings.length; this.data = new Float32Array(V * ROWS * n * 4); this.tex = new THREE.DataTexture(this.data, V, ROWS * n, THREE.RGBAFormat, THREE.FloatType); this.wind = wind;
    this.u = { tWing: { value: this.tex }, uTo: { value: wings.map(() => new THREE.Matrix4()) }, uBack: { value: wings.map(() => new THREE.Matrix3()) }, uTurn: { value: wings.map(() => new THREE.Vector4()) }, uSpan: { value: wings.map(() => new THREE.Vector4()) }, uLoad: { value: wings.map(() => new THREE.Vector4()) }, uCount: { value: new Int32Array(2 * n) }, uWind: { value: new THREE.Vector4(wind, 0, 0, 0) } };
    this.glsl = wingGlsl(n) + /* glsl */`
  vec4 wind(vec3 p) { vec3 v = vec3(${way.map(x => x.toFixed(4)).join(', ')}); float mud = 0.0; ${wings.map((_, i) => `wing(${i}, p, v, mud);`).join(' ')} float q = dot(v, v); if (q > 9.0) v *= 3.0 / sqrt(q); return vec4(v * uWind.x, mud > 0.5 && q < 1.4 ? 10.0 : 1.0 - q); }
  vec3 keep(vec3 p) { ${wings.map((_, i) => `p = skin(${i}, p);`).join(' ')} return p; }`;
    this.o = [0, 0]; this.q = new THREE.Vector3();
    for (const w of wings) { w.scale ??= 1; w.s1 ??= 1; w.inv = new THREE.Matrix4(); }
    this.sync();
  }
  // After the panels have been stepped: hand their numbers to the chip.
  sync() {
    const D = this.data, U = this.u; U.uWind.value.x = this.wind;
    this.wings.forEach((w, k) => {
      const P = w.panels, row = r => (k * ROWS + r) * V * 4, c = Math.cos(P.angle), s = Math.sin(P.angle), sc = w.scale; let o = row(0), q = row(1);
      for (let i = 0; i < P.n; i++, o += 4, q += 4) { D[o] = P.ax[i]; D[o + 1] = P.ay[i]; D[o + 2] = P.bx[i]; D[o + 3] = P.by[i]; D[q] = P.tx[i]; D[q + 1] = P.ty[i]; D[q + 2] = P.len[i]; D[q + 3] = P.src[i]; }
      o = row(2); const m = Math.min(V, P.vort.length); for (let i = 0; i < m; i++, o += 4) { const e = P.vort[i]; D[o] = e.x; D[o + 1] = e.y; D[o + 2] = e.g / TAU; D[o + 3] = e.c; }
      if (!w.still) { o = row(3); for (let i = 0; i < S; i++, o += 4) { const a = w.plan(w.s0 + (w.s1 - w.s0) * i / (S - 1)); D[o] = (w.pivot[0] - (a.le - 0.25 * a.chord)) * sc; D[o + 1] = (a.y - w.pivot[1]) * sc; D[o + 2] = a.chord * sc; D[o + 3] = 1; } w.still = true; w.c0 = D[row(3) + 2]; w.c1 = D[row(3) + (S - 1) * 4 + 2]; w.cm = D[row(3) + 8 * 4 + 2]; }
      const near = P.circulation - P.vort.reduce((a, e) => a + (e.x < 0.9 ? e.g : 0), 0);   // what the wing and the swirls still over it hold together
      w.load = near * w.cm; U.uTurn.value[k].set(c, s, P.uy, 1); U.uSpan.value[k].set(w.s0 * sc, w.s1 * sc, (w.wall ?? w.s0) * sc, w.mirror ? 1 : 0); U.uLoad.value[k].set(w.load, 0.16 * w.cm, w.c1, P.gam);
      U.uCount.value[2 * k] = P.n; U.uCount.value[2 * k + 1] = m; U.uTo.value[k].copy(w.inv.copy(w.frame).invert()); U.uBack.value[k].setFromMatrix4(w.frame);
    });
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}
