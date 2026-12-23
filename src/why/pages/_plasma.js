// How the gas of _gas.js is painted. Two things, both fed by the same picture of speed, density and heat that the simulation makes, so what is seen is what is computed:
//   the fire   a sheet in the page's plane, in flat tones like a painted flame: squeezed air is a pale veil, hot air glows red, orange, gold, white. Its flicker is noise that the
//              gas itself carries along. A white line marks the bow wave: the place where the air is squeezed all at once.
//   the grains thousands of strokes that drift with the gas, all round the body (the flat picture is turned round the stream's middle line for them): they crowd where it is slow,
//              light up in the bow wave and cool down in the wake.
// Frame: the page's plane, metres; the sheet leans back by `tilt`, so that it faces a camera that looks down.
import * as THREE from 'three';
import { Flecks } from '../../garage/air.js';

const F = v => v.toFixed(4), NOISE = `float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
// How brightly the gas shines: a lot more when it is hotter, a little more when it is thicker. Air that lies squeezed against the steel gives its heat to it, gets very thick and
// cool, and stops shining: the pale cushion between the wall and the fire. It shows only in front of something broad; a point has no such layer.
const SHINE = 'float cushion(vec4 g) { return smoothstep(8.0, 11.5, g.z) * (1.0 - smoothstep(0.52, 0.68, g.w)); } float shineOf(vec4 g) { return pow(clamp((g.w - 0.25) / 0.75, 0.0, 1.25), 1.5) * sqrt(max(g.z, 0.0)) * (1.0 - cushion(g)); }';
const TONES = 'const vec3 RED = vec3(0.90, 0.25, 0.13), ORANGE = vec3(1.0, 0.53, 0.15), GOLD = vec3(1.0, 0.82, 0.32), WHITE = vec3(1.0, 0.985, 0.88);';

export class Plasma {
  // size: the grains, [across, down] of their texture
  constructor(L, gas, tilt, { size = [88, 52] } = {}) {
    const fx = L.fx, [x0, x1, y0, y1] = gas.box; this.gas = gas; this.heat = 0; this.air = 0; this.mid = 0; const u = this.u = { ...gas.d, uHeat: { value: 0 }, uAir: { value: 0 }, uMid: { value: 0 }, uClock: { value: 0 }, uTone: { value: new THREE.Vector4(0.11, 0.38, 1.0, 2.05) } };
    const X1 = x1 + 5, w = X1 - x0, h = y1 - y0 + 1.6, geo = new THREE.PlaneGeometry(w, h).translate((x0 + X1) / 2, (y0 + y1) / 2, 0);
    const sheet = new THREE.Mesh(geo, fx.material(`out vec2 vP; void main() { vP = position.xy; vec3 transformed = position;
      #include <project_vertex>
      }`, `in vec2 vP; uniform float uHeat, uAir, uClock; uniform vec4 uTone; ${gas.glsl}\n${NOISE}\n${SHINE}\n${TONES}
      float drift(vec2 p, vec2 v, vec2 k) {   /* noise carried by the stream: two copies that take turns, so neither gets drawn out for long */
        float t = uClock * 3.0, a = fract(t), b = fract(t + 0.5), s = ${F(gas.pace / 3)}; vec2 e = floor(vec2(t, t + 0.5)) * 7.31; return mix(vnoise((p - v * a * s) * k + e.x), vnoise((p - v * b * s) * k + e.y), abs(2.0 * a - 1.0));
      }
      float edge(float at, float x) { float w = max(fwidth(x) * 0.8, 0.012); return smoothstep(at - w, at + w, x); }
      void main() {
        float in0 = hull(vP); if (in0 < -0.03) discard; vec4 g = gasFine(vP); vec2 v = g.xy; float sp = length(v), end = smoothstep(${F(x0 + 0.1)}, ${F(x0 + 2.2)}, vP.x);
        float n = mix(drift(vP, v, vec2(5.0, 5.0)) * 0.6 + drift(vP + 3.7, v, vec2(11.0, 11.0)) * 0.4, drift(vP, v, vec2(1.5, 7.0)) * 0.6 + drift(vP + 9.1, v, vec2(3.2, 15.0)) * 0.4, smoothstep(0.2, 0.6, sp));
        float e = shineOf(g) * uHeat * (0.55 + 0.9 * n) * mix(0.35, 1.0, end) - 0.16 * (1.0 - end);
        vec2 d = v / max(sp, 0.05) * 0.04; float jump = gasFine(vP + d).z - gasFine(vP - d).z;   /* denser and denser along the stream: the bow wave */
        float bow = edge(0.95, jump) * smoothstep(0.6, 0.95, length(gas(vP - 2.0 * d).xy)) * end;
        float veil = (smoothstep(1.25, 3.2, g.z) * 0.36 + 0.34 * cushion(g)) * uAir * end; vec3 c = vec3(0.80, 0.90, 1.0); float a = veil;
        float lump = lumps(vP); if (lump > 0.05) {   /* a lump of thicker air: a little painted cloud, lit from the right */
          vec2 q = vP + vec2(uClock * ${F(gas.pace)}, 0.0); float n1 = vnoise(q * 3.1) * 0.62 + vnoise(q * 7.3 + 4.0) * 0.38, k1 = smoothstep(0.93, 0.985, sp) * (0.30 + 1.35 * n1), puff = lump * k1, sun = lumps(vP - vec2(0.17, 0.15)) * k1, pa = edge(0.62, puff);
          c = mix(c, mix(mix(vec3(0.60, 0.73, 0.90), vec3(0.83, 0.91, 0.985), edge(0.80, sun)), vec3(1.0), edge(1.35, sun)), pa); a = max(a, pa * 0.94 * uAir); }
        float red = edge(uTone.x, e); c = mix(c, RED, red); a = mix(a, 0.80, red); float o = edge(uTone.y, e); c = mix(c, ORANGE, o); a = mix(a, 0.93, o); c = mix(c, GOLD, edge(uTone.z, e)); c = mix(c, WHITE, edge(uTone.w, e));
        c = mix(c, mix(vec3(0.93, 0.97, 1.0), WHITE, uHeat), bow * 0.85); a = max(a, bow * 0.85 * uAir);
        a *= seen() * smoothstep(-0.03, 0.0, in0); if (a < 0.004) discard; col = shown(c, a);
      }`, u)); sheet.rotation.x = -tilt; sheet.frustumCulled = false; sheet.renderOrder = 0; this.sheet = fx.add({ mesh: sheet, update() {}, dispose() { geo.dispose(); sheet.material.dispose(); } });
    // The grains. Turned round the middle line, the upper and the lower half of the picture share the way round.
    const k = `${gas.glsl}\n${SHINE}\nuniform float uMid, uHeat;
      vec4 wind(vec3 p) { float y = p.y - uMid, r = sqrt(y * y + p.z * p.z + 1e-6), c = y / r; vec4 a = gas(vec2(p.x, uMid + r)), b = gas(vec2(p.x, uMid - r)), g = mix(b, a, 0.5 + 0.5 * c); float up = 0.5 * (a.y + b.y), out1 = 0.5 * (a.y - b.y); return vec4(vec3(g.x, up + out1 * c, out1 * p.z / r) * ${F(gas.pace)}, shineOf(g) * uHeat); }
      float solid(vec3 p) { float y = p.y - uMid, r = sqrt(y * y + p.z * p.z + 1e-6); return mix(hull(vec2(p.x, uMid - r)), hull(vec2(p.x, uMid + r)), 0.5 + 0.5 * y / r); }`;
    const flecks = this.flecks = fx.add(new Flecks(fx, { glsl: k, uniforms: { ...gas.d, uMid: u.uMid, uHeat: u.uHeat }, size, life: 3.4, len: 0.017, width: 0.0125, alpha: 0.95, px: 1.15, gone: `p.x < ${F(x0 - 0.8)} || abs(p.y) > 3.6 || solid(p) < -0.015`,
      born: `float z = r.z * 2.0 - 1.0, y = r.y * 2.0 - 1.0; return vec3(first ? mix(${F(x0)}, 5.4, r.x) : 4.6 + 0.9 * r.x, y * (0.55 + 0.45 * abs(y)) * 2.9, z * abs(z) * 1.5);` }));
    const m = flecks.mesh.material; m.uniforms.uAir = u.uAir; m.fragmentShader = m.fragmentShader.replace('uniform float uAlpha;', `uniform float uAlpha, uAir; ${TONES}
      vec3 lit(float e) { vec3 c = mix(vec3(0.80, 0.90, 1.0), ORANGE, smoothstep(0.05, 0.16, e)); c = mix(c, GOLD, smoothstep(0.25, 0.6, e)); return mix(c, WHITE, smoothstep(0.7, 1.3, e)); }`).replace('pushCol(vI.x)', 'lit(vI.x)').replace('* seen();', '* seen() * uAir * mix(0.62, 1.0, smoothstep(0.05, 0.3, vI.x));');
    flecks.mesh.rotation.x = -tilt;
  }
  // heat, air: 0 … 1 · mid: height of the stream's middle line
  step(dt) { const u = this.u; u.uHeat.value = this.heat; u.uAir.value = this.air; u.uMid.value = this.mid; u.uClock.value = (u.uClock.value + dt) % 512; const on = this.air > 0.004; this.sheet.mesh.visible = this.flecks.mesh.visible = on; }
}
