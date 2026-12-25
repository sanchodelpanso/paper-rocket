// Waterfalls: water that runs over a lip, falls, bursts on the rocks and runs on into the river, the lake or the sea. tools/falls.mjs finds the places (sim/fallsData.js).
// The way of the water is worked out like a stone's: it runs down the ground as it is drawn, leaves it where the ground falls away faster than the water does, and lands again.
// Each point of the sheet knows how many seconds the water took to get there, and the pattern is painted in seconds, not metres: so it speeds up as it falls, and strands and
// dashes grow longer, as in a real fall. (That trick, the lanes that tear into strands, the billows at the foot and the wet rock beside it were learned from pixelfx,
// github.com/patch-gg/pixelfx; the code is our own.)
// Everything moves on the graphics chip. Lambert materials with their own colour, so both looks light them (anime/materials.js). Water is solid, its gaps are cut out: no sorting.
import * as THREE from 'three';
import { FALLS } from '../sim/fallsData.js';
import { R, WATER, dirOfGeo, inlandDir } from '../sim/planet.js';
import { PLACES, dirAt, inPlace } from '../sim/places.js';
import { meshHeightCache, tileOfDir } from '../sim/tiles.js';
import { rng, puffBall, paint, shadeBottom } from './toy.js';

const REACH = 1650, G = 9.8, ACROSS = 13, clock = { value: 0 }, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const dayLift = { value: 1 };   // 1 by day, 0 at night where the camera is: nothing here shines by itself (moments.js uses it, too)
export const fallLook = {
  uDay: dayLift, uFallSun: { value: new THREE.Vector3(0, 1, 0) },
  uFallDeep: { value: new THREE.Color('#2f8fb4') }, uFallMid: { value: new THREE.Color('#8fd0e4') }, uFallFoam: { value: new THREE.Color('#f4f9ff') }, uFallRock: { value: new THREE.Color('#7f8683') }, uFallBank: { value: new THREE.Color('#6d8a4c') },
  uFallLift: { value: 0.6 },   // its own colour added as light, or water in the shade looks like stone
};
const NOISE = /* glsl */`
  uniform float uFT, uShow, uFallLift, uDay; uniform vec3 uFallSun; uniform vec3 uFallDeep, uFallMid, uFallFoam, uFallRock, uFallBank;
  float fHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float fNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fHash(i), fHash(i + vec2(1, 0)), f.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), f.x), f.y); }`;
const GLOW = '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uFallLift * uDay * glow;';
const light = (key, side, vert, vars, frag) => {
  const m = new THREE.MeshLambertMaterial({ side });
  m.customProgramCacheKey = () => key;
  m.patch = show => {
    const c = m.clone(); c.customProgramCacheKey = m.customProgramCacheKey;
    c.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, fallLook, { uFT: clock, uShow: show });
      sh.vertexShader = vars + '\nuniform float uFT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert);
      sh.fragmentShader = vars.replace(/attribute[^;]*;/g, '') + NOISE + '\nfloat glow = 1.0;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + frag).replace('#include <emissivemap_fragment>', GLOW);
    };
    return c;
  };
  return m;
};
// The sheet. aRun: seconds since the lip, metres beside the middle, speed (m/s), how much it hangs in the air; aHalf: half its width there, when it reached the lip, metres run so far.
const sheet = light('fall-sheet', THREE.DoubleSide, 'vRun = aRun; vHalf = aHalf;', 'attribute vec4 aRun; attribute vec3 aHalf; varying vec4 vRun; varying vec3 vHalf;', /* glsl */`
  {
    float t = vRun.x, x = vRun.y, v = vRun.z, air = vRun.w, side = abs(x) / vHalf.x, fast = smoothstep(4.0, 13.0, v), go = t - uFT, px = length(fwidth(vec2(x, t * v)));
    float detail = 1.0 - smoothstep(0.25, 1.2, px);
    // lanes: long, narrow, falling; dashes: short and bright; tear: slow, wide patches that let gaps come and go
    float lane = fNoise(vec2(x * 1.7, go * 1.6)), thin = fNoise(vec2(x * 4.6 + 30.0, go * 4.2)), dash = fNoise(vec2(x * 2.8 + 70.0, go * 8.0)), tear = fNoise(vec2(x * 0.55 + 11.0, go * 0.9));
    float rag = (lane - 0.5) * 0.34 + (thin - 0.5) * 0.22 * detail, rim = side + rag * (0.55 + 0.9 * fast);
    float gap = mix(0.0, smoothstep(0.30, 0.22, lane * 0.55 + thin * 0.25 + tear * 0.2 + 0.06 * (1.0 - side)), fast * air) * detail;
    if (fHash(floor(gl_FragCoord.xy)) > uShow || vHalf.y < 0.04) discard;
    if (rim > 1.0 || gap > 0.5) {
      // Wet rock shows beside the water, where it runs over stone; it ends in a ragged edge of its own.
      float stone = side + (fNoise(vec2(x * 0.7, vHalf.z * 0.45)) - 0.5) * 0.7 + (fNoise(vec2(x * 2.0, vHalf.z * 1.6)) - 0.5) * 0.25 + 0.6 * air; if (side < 0.9 || stone > 1.24) discard;
      diffuseColor.rgb = mix(uFallBank, uFallRock, smoothstep(4.0, 7.0, v)) * (0.62 + 0.5 * fNoise(vec2(x * 1.3 + 5.0, vHalf.z * 0.8))); glow = 0.15;
    } else {
      float white = smoothstep(0.5, 0.85, lane * 0.6 + thin * 0.4 + fast * 0.42 - 0.10), body = 0.34 + 0.66 * fast;
      vec3 c = mix(uFallDeep, uFallMid, smoothstep(0.30, 0.62, lane * 0.7 + thin * 0.3) * 0.75 + 0.25 * fast); c = mix(c, uFallMid * 1.04, body * 0.55);
      c = mix(c, uFallFoam, max(white, smoothstep(0.66, 0.72, dash * 0.7 + thin * 0.3) * (0.55 + 0.45 * fast)) * mix(0.75, 1.0, detail));
      c = mix(c, uFallFoam, smoothstep(0.80, 0.94, rim) * 0.8);                                                   // froth along both sides
      c = mix(c, uFallFoam, 0.9 * smoothstep(0.55, 0.15, abs(t - vHalf.y)) * step(vHalf.y, 90.0) * smoothstep(0.25, 0.6, thin + 0.25)); // the white curl over the lip
      c = mix(c, mix(uFallDeep, uFallMid, 0.55), 0.8 * smoothstep(0.52, 0.66, 1.0 - lane * 0.55 - thin * 0.45) * fast * detail);                       // cool shade between the strands
      diffuseColor.rgb = c;
    }
  }`);
// The foot: churning foam and rings running outward. aPool: metres from the middle east and north, its radius, how far out (0 … 1).
const pool = light('fall-pool', THREE.DoubleSide, 'vPool = aPool;', 'attribute vec4 aPool; varying vec4 vPool;', /* glsl */`
  {
    float r = vPool.w; vec2 d = vPool.xy / max(length(vPool.xy), 0.01);
    float n = fNoise(vPool.xy * 0.9 + d * -uFT * 1.7), m = fNoise(vPool.xy * 2.1 - d * uFT * 2.6 + 9.0), k = n * 0.6 + m * 0.4;
    float ring = fract(r * 2.4 - uFT * 0.42 + (n - 0.5) * 0.28), foam = max(smoothstep(0.62, 0.30, r + (k - 0.5) * 0.7), smoothstep(0.86, 0.94, ring + (m - 0.5) * 0.12) * smoothstep(1.0, 0.7, r));
    if (foam < 0.5 || r > 1.0 || fHash(floor(gl_FragCoord.xy)) > uShow) discard;
    diffuseColor.rgb = mix(mix(uFallMid, uFallFoam, 0.55), uFallFoam, smoothstep(0.42, 0.52, k));
  }`);
// Drops and billows: each instance starts at aFrom, flies with aVel, is pulled down by aFly.w and lives aFly.x seconds; aFly.y: when it starts, aFly.z: its size.
const FLY = /* glsl */`
  { float life = aFly.x, p = fract(uFT / life + aFly.y), T = p * life; vec3 V = aVel - aUp * aFly.w * T;
    float s = aFly.z * SIZE; vec3 l = position; STRETCH
    transformed = aFrom + aVel * T - aUp * aFly.w * T * T * 0.5 + l * s; vP = p; vSeed = aFly.y; }`;
const flying = (key, size, stretch, frag) => light(key, THREE.FrontSide, FLY.replace('SIZE', size).replace('STRETCH', stretch), 'attribute vec3 aFrom, aVel, aUp; attribute vec4 aFly; varying float vP, vSeed;', frag);
const drops = flying('fall-drops', 'smoothstep(0.0, 0.08, p) * (1.0 - 0.6 * p)', 'float v = length(V); vec3 n = V / max(v, 0.01); l += n * dot(l, n) * min(v * 0.22, 2.4);', 'if (fHash(floor(gl_FragCoord.xy)) > uShow) discard; diffuseColor.rgb = uFallFoam;');
const billows = flying('fall-billows', 'smoothstep(0.0, 0.18, p) * (0.55 + 0.75 * p) * smoothstep(1.0, 0.62, p)', '', 'if (fHash(floor(gl_FragCoord.xy)) > uShow) discard; diffuseColor.rgb = uFallFoam * mix(vec3(0.72, 0.84, 0.90), vec3(1.0), smoothstep(-0.4, 0.5, dot(normalize(vNormal), normalize((viewMatrix * vec4(normalize(cameraPosition), 0.0)).xyz))));');
// Mist: it thins out as it drifts, and its edge is eaten away by a noise that moves, or one sees round balls.
const mist = flying('fall-mist', '(0.45 + 1.5 * p)', 'l *= vec3(1.15, 0.85, 1.15);', `float thin = dot(normalize(vNormal), normalize(vViewPosition)), n = fNoise(vNormal.xy * 2.3 + vec2(vSeed * 40.0, vP * 3.0)) * 0.65 + fNoise(vNormal.xy * 5.1 + vec2(vP * 4.0, vSeed * 70.0)) * 0.35;
  diffuseColor.rgb = uFallFoam; diffuseColor.a *= 0.34 * uShow * smoothstep(0.0, 0.16, vP) * pow(1.0 - vP, 1.3) * smoothstep(0.10, 0.95, thin - 0.55 * (1.0 - n) + 0.12);`);
mist.transparent = true; mist.depthWrite = false; mist.userData.ink = 0;
// A rainbow stands in the spray where the real one would: 42° round the point opposite the sun (red outside), as deep as the spray is there. Fly round until the sun is behind you.
const bow = light('fall-bow', THREE.FrontSide, 'vBow = (modelMatrix * vec4(transformed, 1.0)).xyz; vLow = dot(normal, normalize(vBow));', 'varying vec3 vBow; varying float vLow;', `{
  float a = degrees(acos(clamp(dot(normalize(vBow - cameraPosition), -uFallSun), -1.0, 1.0))), q = (a - 38.2) / 4.6; if (q < 0.0 || q > 1.0 || uDay < 0.2) discard;
  vec3 hue = clamp(vec3(1.5 - abs(q * 4.0 - 3.7) , 1.5 - abs(q * 4.0 - 2.2), 1.5 - abs(q * 4.0 - 0.9)), 0.0, 1.0); hue.r += 0.45 * smoothstep(0.22, 0.0, q);
  diffuseColor.rgb = mix(hue, vec3(1.0), 0.18); diffuseColor.a *= 0.48 * smoothstep(-0.46, -0.20, vLow) * uDay * uShow * smoothstep(0.0, 0.18, q) * smoothstep(1.0, 0.82, q) * smoothstep(0.0, 0.65, dot(normalize(vNormal), normalize(vViewPosition))); }`);
bow.transparent = true; bow.depthWrite = false; bow.userData.ink = 0;

export class Waterfalls {
  constructor(scene, decor, models = {}) {
    this.scene = scene; this.falls = []; this.time = clock; this.near = 0; this.warm = 4; const { clears, byTile, kinds } = decor, stone = models.tree_boulders; if (stone) kinds.tree_boulders ||= { geo: stone.geo, mat: stone.mat, lo: stone.lo, cull: true };
    // The falls of the places built by hand (sim/places.js: `falls`): { p: [[u, v]…] from the lip to the foot, w: half its width }, or a curtain { lip: [[u, v]…], back, ahead }: water that comes over a long,
    // curved edge, its lip given from left to right as the viewer below sees it; `full: true`: much water, one unbroken white sheet from end to end.
    let own = 5000; for (const q of PLACES) for (const f of q.falls || []) {
      if (f.steam) { const d = new THREE.Vector3(...dirAt(q, ...f.steam)); this.falls.push({ D: [d], foot: d, seed: own++, set: null, show: { value: 0 }, steam: { h: f.h ?? 20, size: f.size ?? 1, w: f.w ?? 1, drift: f.drift ?? 1 } }); continue; }   // a geyser, a smoking crater
      const D = (f.p || f.lip).map(([u, v]) => new THREE.Vector3(...dirAt(q, u, v))), foot = f.p ? D.at(-1) : D[D.length >> 1]; this.falls.push({ D, foot, half: f.w || 3, seed: own++, set: null, show: { value: 0 }, lip: f.lip && { back: f.back ?? 5, ahead: f.ahead ?? 12, full: f.full }, over: f.over, jet: f.jet, mist: f.mist ?? 1 }); for (const d of D) clears.add(d, (f.w || 3) + 3);
    }
    FALLS.forEach((path, i) => {
      const D = path.map(p => new THREE.Vector3(...dirOfGeo(p[0], p[1]))); if (path.some(p => inPlace(dirOfGeo(p[0], p[1]), p[0], p[1], 10))) return;
      if (D.some(d => clears.has([d.x, d.y, d.z], true))) return;   // a street or a house got there first
      const foot = D.at(-1), half = 1.9 + 1.5 * rng(i * 71 + 5)(); for (const d of D) clears.add(d, half + 4);
      clears.add(foot, half + 7); this.falls.push({ D, foot, half, seed: i, set: null, show: { value: 0 } });
      // Boulders at both ends of the lip and round the foot.
      if (!kinds.tree_boulders) return; const r = rng(i * 13 + 3);
      for (const [k, off, size] of [[0, 1.5, 0.9], [0, -1.5, 0.8], [D.length - 2, 2.0, 1.25], [D.length - 2, -2.1, 1.1], [D.length >> 1, 1.9, 0.8]]) {
        const d = D[k], on = D[Math.min(k + 1, D.length - 1)].clone().sub(D[Math.max(0, k - 1)]).normalize(), p = d.clone().addScaledVector(on.cross(d).normalize(), off * half / R).normalize(), id = tileOfDir(p.x, p.y, p.z).id;
        const g = this.ground ||= meshHeightCache(), G2 = on.set(p.y, p.z, p.x).cross(p).normalize(), e = 2 / R, q2 = p.clone().cross(G2); if ([G2, q2].some(a => Math.abs(g(...p.clone().addScaledVector(a, e).normalize().toArray()) - g(...p.clone().addScaledVector(a, -e).normalize().toArray())) > 2.4)) continue;   // none on a wall
        if (!byTile.has(id)) byTile.set(id, {}); (byTile.get(id).tree_boulders ||= []).push({ d: p, h: g(p.x, p.y, p.z) - 0.35, scale: new THREE.Vector3(1, 1, 1).multiplyScalar(size * (0.8 + 0.5 * r())), yaw: r() * 6.28 });
      }
    });
    this.ground = null;
  }

  // The way of the water: [{ p (direction), y (height), t, v, air }…] every ~1.2 m, and where it bursts on the rocks.
  course(f, ground) {
    // A smooth line through the points, then the ground's height every half metre along it.
    let L = f.D.slice(); for (let q = 0; q < 2; q++) L = L.map((d, k) => k && k < L.length - 1 ? d.clone().multiplyScalar(2).add(L[k - 1]).add(L[k + 1]).normalize() : d);
    const S = [0]; for (let k = 1; k < L.length; k++) S.push(S[k - 1] + L[k].distanceTo(L[k - 1]) * R); const end = S.at(-1); let j = 0;
    const at = s => { while (j < L.length - 2 && S[j + 1] < s) j++; while (j && S[j] > s) j--; return L[j].clone().lerp(L[j + 1], Math.min(1, Math.max(0, (s - S[j]) / (S[j + 1] - S[j])))).normalize(); };
    const n = Math.ceil(end * 2), g = new Float32Array(n + 1), wet = inlandDir(f.foot.x, f.foot.y, f.foot.z), sea = Math.max(WATER + 0.12, wet && wet.d < 0 ? wet.level : -99);
    for (let k = 0; k <= n; k++) { const d = at(k / 2); g[k] = Math.max(sea, ground(d.x, d.y, d.z)); }
    if (f.over) for (let k = 0; k <= Math.min(n, f.over[1] * 2); k++) g[k] = Math.max(g[k], f.over[0]);   // over: [h, m]: for the first m metres the water runs on a rock (a model) h m high that juts out, and falls free from its edge
    const gAt = s => { const x = Math.min(n - 1e-3, Math.max(0, s * 2)), k = Math.floor(x); return g[k] + (g[k + 1] - g[k]) * (x - k); };
    const P = [], hits = [], h = 1 / 60; let s = 0, y = gAt(0) + 0.3, vs = 2.4, vy = 0, t = 0, last = -9, air = 0, run = 0, lip = 99;
    if (f.jet) { [y, vs, vy = 0] = f.jet; air = 1; }   // jet: [height, speed, upwards]: the water shoots out of an opening (a dam's gate) that high above the sea's zero
    for (let q = 0; q < 6000 && s < end; q++) {
      const v = Math.hypot(vs, vy); if (run - last >= 1.2) { last = run; P.push({ s, y, t, v, air, run }); }
      vy -= G * h; s += vs * h; y += vy * h; t += h; run += Math.hypot(vs, vy) * h; const low = gAt(s) + 0.3;
      if (y > low) { air = Math.min(1, air + h * 5); if (lip > 90 && low < y - 0.5) lip = Math.max(0.01, t - 0.25); continue; }
      const slope = (gAt(s + 0.5) - gAt(s - 0.5)), k = Math.hypot(1, slope), into = (vs * slope - vy) / k; if (into > 5.5 && v > 6) hits.push({ s, y: low, v: into });
      // On the ground: only the speed along it is left, and stones brake it.
      let along = Math.max(1.6, (vs + vy * slope) / k); along += -along * along * 0.075 * h; along = Math.min(along, 13); vs = Math.max(1.4, along / k); vy = vs * slope; y = low; air = Math.max(0, air - h * 7);
    }
    P.push({ s: end, y: gAt(end) + 0.25, t: t + 0.1, v: 3, air: 0, run: run + 0.5 }); for (const p of P) p.d = at(p.s);
    const v1 = Math.max(6, ...P.slice(-6).map(p => p.v)), H = hits.sort((a, b) => b.v - a.v).filter((a, k, l) => l.slice(0, k).every(b => Math.abs(b.s - a.s) > 9)).slice(0, 3); if (!H.some(a => end - a.s < 6)) H.push({ s: end, y: gAt(end) + 0.2, v: v1 * 0.7 });
    for (const a of H) a.d = at(a.s); return { P, hits: H, lip, end, top: gAt(0) - gAt(end) };
  }

  // A curtain: the way of the water is worked out for a row of points along the lip, and the sheet hangs between them.
  curtain(f) {
    const ground = this.ground ||= meshHeightCache(), r = rng(f.seed * 97 + 1), { back, ahead, full } = f.lip, L = f.D, up = f.foot, group = f.set = new THREE.Group(), V = new THREE.Vector3(), A = new THREE.Vector3(), N = new THREE.Vector3(), ROWS = 26;
    const S = [0]; for (let k = 1; k < L.length; k++) S.push(S[k - 1] + L[k].distanceTo(L[k - 1]) * R); const wide = S.at(-1), at = s => { let j = 0; while (j < L.length - 2 && S[j + 1] < s) j++; return L[j].clone().lerp(L[j + 1], Math.min(1, Math.max(0, (s - S[j]) / (S[j + 1] - S[j])))).normalize(); };
    const cols = Math.max(4, Math.ceil(wide / 1.6)), C = [];
    for (let c = 0; c <= cols; c++) {   // down the ground across the lip; the lip runs from left to right, so the water falls toward the viewer: right × up
      const s = c / cols * wide, q = at(s); A.copy(at(Math.min(wide, s + 5))).sub(at(Math.max(0, s - 5))).normalize(); N.copy(A).cross(q).normalize(); const D = []; for (let k = -back; k <= ahead; k += 2.5) D.push(q.clone().addScaledVector(N, k / R).normalize()); C.push({ s: s - wide / 2, q, ...this.course({ D, foot: D.at(-1), over: f.over }, ground) });
    }
    const low = C[cols >> 1].P.at(-1).y, O = f.foot.clone().multiplyScalar(R + low), pos = [], run = [], half = [], idx = []; group.position.copy(O);
    C.forEach((c, i) => {
      const out = Math.abs(c.s) / (wide / 2), all = c.P.at(-1).run;
      for (let k = 0; k < ROWS; k++) {   // rows close together at the lip and in the air
        const want = all * k / (ROWS - 1); let j = 0; while (j < c.P.length - 2 && c.P[j + 1].run < want) j++; const a = c.P[j], b = c.P[j + 1], t = Math.min(1, Math.max(0, (want - a.run) / (b.run - a.run || 1))), mix = n => a[n] + (b[n] - a[n]) * t;
        V.copy(a.d).lerp(b.d, t).normalize(); const lift = full ? smooth(0, 5, want) : 0; if (lift) { N.copy(c.P.at(-1).d).sub(c.P[0].d).normalize(); V.addScaledVector(N, 1.1 * lift / R).normalize(); }   // a full sheet hangs a little out from the wall, so that no stone looks through
        V.multiplyScalar(R + mix('y') + 0.5 * lift - (out > 0.97 ? 0.3 : 0)).sub(O); pos.push(V.x, V.y, V.z); run.push(mix('t'), c.s, mix('v'), mix('air') * (full ? 0.4 : 1)); half.push(wide / 2 * (full ? 1.5 : 1 / 1.02), Math.max(0.05, c.lip), want);
        if (i && k) { const n = i * ROWS + k; idx.push(n - 1 - ROWS, n - ROWS, n - 1, n - ROWS, n, n - 1); }
      }
    });
    const water = new THREE.BufferGeometry(); water.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); water.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4)); water.setAttribute('aHalf', new THREE.Float32BufferAttribute(half, 3)); water.setIndex(idx); water.computeVertexNormals();
    { const n = water.attributes.normal; for (let i = 0; i < n.count; i++) { V.fromBufferAttribute(n, i); if (V.dot(up) < 0) V.negate(); V.addScaledVector(up, 0.8).normalize(); n.setXYZ(i, V.x, V.y, V.z); } }
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat.patch(f.show)); m.receiveShadow = true; m.renderOrder = order || 0; group.add(m); return m; }; add(water, sheet);
    // Foam along the foot: a ribbon on the water, wider in front of the fall than behind it.
    const pp = [], pa = [], pi = [], K = 7; C.forEach((c, i) => {
      const f0 = c.hits.reduce((a, b) => (b.v > a.v ? b : a)), d = f0.d, y = f0.y; N.copy(c.P.at(-1).d).sub(c.P[0].d).normalize(); const h = Math.min(1.4, (f0.v || 6) / 11), end = smooth(1, 0.86, Math.abs(c.s) / (wide / 2));
      for (let k = 0; k < K; k++) { const b = (k / (K - 1) * 3 - 1) * 4.2 * h, w = Math.abs(b) / (b < 0 ? 4.2 : 8.4) / h; V.copy(d).addScaledVector(N, b / R).normalize(); const g = ground(V.x, V.y, V.z); V.multiplyScalar(R + Math.max(y - 0.1, g + 0.16)).sub(O); pp.push(V.x, V.y, V.z); pa.push(c.s, b, 8, g > y + 0.5 ? 9 : w + 1 - end); if (i && k) { const n = i * K + k; pi.push(n - 1 - K, n - K, n - 1, n - K, n, n - 1); } }
    });
    const foam = new THREE.BufferGeometry(); foam.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); foam.setAttribute('aPool', new THREE.Float32BufferAttribute(pa, 4)); foam.setAttribute('normal', new THREE.Float32BufferAttribute(pp.map((_, i) => up.getComponent(i % 3)), 3)); foam.setIndex(pi); add(foam, pool);
    const E = new THREE.Vector3(0.31, 0.2, 0.93).cross(up).normalize(), Q = new THREE.Vector3().crossVectors(up, E), spots = []; for (const c of C) for (const a of c.hits) if (a.v > 5) spots.push(a);
    this.spray(f, add, { O, U: [up.x, up.y, up.z], E, N: Q, r, up }, spots.length ? Array.from({ length: Math.min(26, Math.max(3, Math.round(wide / 4.5))) }, (_, i, l) => ({ a: spots[Math.floor((i + 0.5) / Math.min(26, Math.max(3, Math.round(wide / 4.5))) * spots.length)], half: 3.2, n: [13, 6, 5 * f.mist] })) : []);
    f.way = C.filter((_, i) => i % 5 === 2).flatMap(c => c.P.filter((_, k) => k % 3 === 0).map(p => p.d.clone().multiplyScalar(R + p.y)));
    if (f.mist >= 1) { const mid = C[cols >> 1], top = mid.P[0].y - low, rad = Math.min(30, Math.max(9, top * 0.9)), m = add(new THREE.SphereGeometry(rad, 24, 16), bow, 5), h0 = mid.hits[0]; m.position.copy(h0.d).multiplyScalar(R + h0.y + rad * 0.45).sub(O); m.receiveShadow = false; }
    this.scene.add(group);
  }

  // Drops, billows and mist where water bursts on the rocks. spots: [{ a: { d, y, v }, half: metres round it, n: how many of each }…]
  spray(f, add, { O, U, E, N, r, up }, spots) {
    const cloud = (shape, mat, list, order) => {
      if (!list.length) return; const g = new THREE.InstancedBufferGeometry(); g.index = shape.index; for (const k of ['position', 'normal']) g.setAttribute(k, shape.attributes[k]); g.instanceCount = list.length;
      for (const [k, n] of [['aFrom', 3], ['aVel', 3], ['aUp', 3], ['aFly', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(o => o[k])), n));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 150); add(g, mat, order);
    };
    const V = new THREE.Vector3(), some = [], soft = [], haze = [], out = (e, n, u) => [E.x * e + N.x * n + up.x * u, E.y * e + N.y * n + up.y * u, E.z * e + N.z * n + up.z * u], shapes = Waterfalls.shapes ||= { drop: new THREE.IcosahedronGeometry(1, 0), ball: puffBall(1, 5, rng(8), { detail: 1, spread: 0.7 }) };
    for (const { a, half, n } of spots) {
      const m = Math.min(1.5, a.v / 11), at = V.copy(a.d).multiplyScalar(R + a.y).sub(O).toArray(), from = (w, u) => { const an = r() * 6.283, q = Math.sqrt(r()) * w, o = out(Math.cos(an) * q, Math.sin(an) * q, u); return [at.map((v, i) => v + o[i]), an]; };
      for (let i = 0; i < n[0]; i++) { const [F, an] = from(half * 0.9, 0.1), v = (1.2 + 3.4 * r()) * m, u = (3.2 + 4.6 * r()) * m; some.push({ aFrom: F, aVel: out(Math.cos(an) * v, Math.sin(an) * v, u), aUp: U, aFly: [2 * u / G * 1.04 + 0.05, r(), 0.07 + 0.11 * r(), G] }); }
      for (let i = 0; i < n[1]; i++) { const [F, an] = from(half * 0.95, 0), v = 0.5 + 0.9 * r(); soft.push({ aFrom: F, aVel: out(Math.cos(an) * v, Math.sin(an) * v, 0.5 + 0.8 * r()), aUp: U, aFly: [1.1 + 0.9 * r(), r(), (0.55 + 0.55 * r()) * (0.6 + 0.5 * m), 0.6] }); }
      for (let i = 0; i < n[2]; i++) { const [F, an] = from(half * 1.2, 0.6), v = 0.5 + 0.9 * r(); haze.push({ aFrom: F, aVel: out(Math.cos(an) * v + 0.5, Math.sin(an) * v, 0.9 + 0.8 * r()), aUp: U, aFly: [3.5 + 3 * r(), r(), (1.2 + 1.5 * r()) * m, 0.12] }); }
    }
    if (f.steam) { const { h, size, w, drift } = f.steam; for (let i = 0; i < 46; i++) { const life = 5 + 3 * r(), an = r() * 6.283, q = w * Math.sqrt(r()), o = out(Math.cos(an) * q, Math.sin(an) * q, 0), k = (0.25 + 0.2 * r()) * drift, it = { aFrom: o, aVel: out(h / life * k, h / life * k * 0.5, h / life * (0.8 + 0.4 * r())), aUp: U, aFly: [life, r(), size * (1.3 + 1.2 * r()), 0] }; haze.push(it); } }
    cloud(shapes.drop, drops, some); cloud(shapes.ball, billows, soft); cloud(shapes.ball, mist, haze, 3);
  }

  // Steam: puffs that rise, swell, lean with the wind and thin out.
  plume(f) {
    const ground = this.ground ||= meshHeightCache(), up = f.foot, O = up.clone().multiplyScalar(R + ground(up.x, up.y, up.z)), group = f.set = new THREE.Group(), r = rng(f.seed * 97 + 1), E = new THREE.Vector3(0.31, 0.2, 0.93).cross(up).normalize(), N = new THREE.Vector3().crossVectors(up, E); group.position.copy(O);
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat.patch(f.show)); m.renderOrder = order || 0; group.add(m); return m; }; this.spray(f, add, { O, U: [up.x, up.y, up.z], E, N, r, up }, []); this.scene.add(group);
  }

  build(f) {
    if (f.steam) return this.plume(f); if (f.lip) return this.curtain(f);
    const ground = this.ground ||= meshHeightCache(), { P, hits, lip } = this.course(f, ground), r = rng(f.seed * 97 + 1), up = f.foot, O = f.foot.clone().multiplyScalar(R + P.at(-1).y), group = f.set = new THREE.Group(); group.position.copy(O);
    const pos = [], run = [], half = [], idx = [], V = new THREE.Vector3(), side = new THREE.Vector3(), flow = new THREE.Vector3(), prev = new THREE.Vector3();
    P.forEach((p, i) => {
      flow.copy(P[Math.min(P.length - 1, i + 2)].d).sub(P[Math.max(0, i - 2)].d); side.copy(flow).cross(p.d).normalize(); if (i) side.lerp(prev, 0.5).normalize(); prev.copy(side);
      const k = i / (P.length - 1), w = f.half * (0.62 + 0.5 * smooth(0, 0.12, k) + 0.35 * smooth(0.35, 1, k));
      for (let a = 0; a < ACROSS; a++) {
        const x = (a / (ACROSS - 1) * 2 - 1) * w * 1.5; V.copy(p.d).addScaledVector(side, x / R).normalize(); const low = ground(V.x, V.y, V.z) + 0.22, out = Math.abs(x) / w;
        const y = Math.max(low, p.y - (out > 1 ? (out - 1) * 0.5 : 0) + (1 - out * out) * 0.22 * (out < 1)); V.multiplyScalar(R + y).sub(O); pos.push(V.x, V.y, V.z); run.push(p.t, x, p.v, p.air); half.push(w, Math.max(0.05, lip), p.run);
        if (i && a) { const b = i * ACROSS + a; idx.push(b - 1 - ACROSS, b - 1, b - ACROSS, b - ACROSS, b - 1, b); }
      }
    });
    const add = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat.patch(f.show)); m.receiveShadow = true; m.renderOrder = order || 0; group.add(m); return m; };
    const water = new THREE.BufferGeometry(); water.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); water.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 4)); water.setAttribute('aHalf', new THREE.Float32BufferAttribute(half, 3)); water.setIndex(idx); water.computeVertexNormals();
    { const N = water.attributes.normal; for (let i = 0; i < N.count; i++) { V.fromBufferAttribute(N, i); if (V.dot(up) < 0) V.negate(); V.addScaledVector(up, 0.8).normalize(); N.setXYZ(i, V.x, V.y, V.z); } }
    add(water, sheet);
    // Foam on the water at the foot.
    const E = new THREE.Vector3(0.31, 0.2, 0.93).cross(up).normalize(), N = new THREE.Vector3().crossVectors(up, E), foot = hits.reduce((a, b) => b.s > a.s ? b : a), rad = f.half * 2.5, pp = [], pa = [], pi = [], c = foot.d, y0 = P.at(-1).y;
    for (let i = 0; i <= 6; i++) for (let a = 0; a < 24; a++) { const q = rad * i / 6, x = Math.cos(a * Math.PI / 12) * q, y = Math.sin(a * Math.PI / 12) * q; V.copy(c).addScaledVector(E, x / R).addScaledVector(N, y / R).normalize(); const g = ground(V.x, V.y, V.z); V.multiplyScalar(R + Math.max(y0 - 0.1, g + 0.16)).sub(O); pp.push(V.x, V.y, V.z); pa.push(x, y, rad, g > y0 + 0.35 ? 9 : q / rad); if (i) { const b = i * 24 + a, d = i * 24 + (a + 1) % 24; pi.push(b, d, b - 24, d, d - 24, b - 24); } }
    const disc = new THREE.BufferGeometry(); disc.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); disc.setAttribute('aPool', new THREE.Float32BufferAttribute(pa, 4)); disc.setAttribute('normal', new THREE.Float32BufferAttribute(pa.flatMap((_, i) => i % 4 ? [] : [up.x, up.y, up.z]), 3)); disc.setIndex(pi); add(disc, pool);
    this.spray(f, add, { O, U: [up.x, up.y, up.z], E, N, r, up }, hits.map(a => ({ a, half: f.half, n: a === foot ? [46, 15, 18] : [22, 7, 8] })));   // spray, billows and mist where it bursts
    f.way = P.map(p => p.d.clone().multiplyScalar(R + p.y)); { const top = R + P[0].y - O.length(), rad = Math.min(24, Math.max(9, top * 0.55)), g = new THREE.SphereGeometry(rad, 24, 16); const m = add(g, bow, 5); m.position.copy(hits[0].d).multiplyScalar(R + hits[0].y + rad * 0.45).sub(O); m.receiveShadow = false; }
    this.scene.add(group);
  }

  // Is this place in the spray of a fall?
  touch(p) { for (const f of this.falls) if (f.way && f.set.visible && f.way[0].distanceToSquared(p) < 9e4) for (const w of f.way) if (w.distanceToSquared(p) < ((f.lip ? 8 : f.half) + 6) ** 2) return true; return false; }

  // cam: the camera's place; dt in seconds. One new fall a picture at most. near: 0 … 1, how loud the closest one is.
  // sun: the direction to the sun.
  update(dt, cam, sun) {
    dayLift.value = 0.05 + 0.95 * smooth(-0.05, 0.22, cam.dot(sun) / cam.length());
    fallLook.uFallSun.value.copy(sun).normalize(); clock.value += dt; let built = false, loud = 0;
    // The first three pictures draw one fall with nothing to see, so that its shaders are ready before one comes in sight in flight.
    if (this.warm > 0) { const f = this.falls.find(q => !q.lip && !q.steam); if (!f) this.warm = 0; else { if (!f.set) this.build(f); if (--this.warm) { f.set.visible = true; f.set.traverse(o => { o.frustumCulled = false; }); return; } f.set.traverse(o => { o.frustumCulled = true; }); } }
    for (const f of this.falls) {
      const q = this.at ||= new THREE.Vector3(), d = q.copy(f.foot).multiplyScalar(R + 12).distanceTo(cam);
      if (d < REACH && !f.set && !built) { this.build(f); built = true; }
      if (!f.set) continue; f.show.value = Math.min(1, Math.max(0, f.show.value + (d < REACH ? dt : -dt) * 1.4)); f.set.visible = f.show.value > 0; if (!f.steam) loud = Math.max(loud, 1 - d / 170);
    }
    this.near = loud * loud;
  }
}
