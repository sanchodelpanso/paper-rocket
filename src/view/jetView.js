// The jet as it is drawn: assets/models/jet.glb (tools/build_jet.py) with everything on it that moves. The fan turns as fast
// as the shaft does, the pipe glows with the heat of the gas, nozzle and fire follow the push (jetTail.js), the wheels fold away, the
// control surfaces, speed brakes and the little brake parachute do what the physics says (sim/physics3d.js).
// From about 900 m on it leaves a white trail, kilometres long: the wet, hot breath of the engine freezes at once. No fire, no trail.
// It is the sign that one is really high up now, so nothing white hangs behind the jet for a while before it begins (the puffs in main.js stop at 300 m).
// Body frame like the racer's: x forward, y up, z right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { R, clamp, smooth } from '../sim/planet.js';
import { AIR } from '../sim/size.js';
import { sunDir, space } from '../sim/celestial.js';
import { JetTail } from './jetTail.js';
import { INK, mats, paint, merge, slab } from './toy.js';

const D2R = Math.PI / 180, TAIL = -4.95;
const ease = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));

export function buildJet() {
  const group = new THREE.Group(); let parts = null, fan = 0, was = null, flare = 0, t = 0;

  // The nozzle, the glowing pipe behind it and the fire (jetTail.js).
  const tail = new JetTail(); group.add(tail.group);

  // Speed brakes: two curved plates on the sides of the tail, hinged at their front edge.
  const plates = [-1, 1].map(side => {
    const g = new THREE.CylinderGeometry(0.655, 0.69, 0.92, 8, 3, true, -0.42, 0.84).rotateZ(Math.PI / 2);   // a piece of tube along x, bulging to +z after the turn below
    const o = new THREE.Mesh(paint(tubeSide(g, side), '#ffffff'), new THREE.MeshStandardMaterial({ name: 'plates_red', color: INK.red, vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }));   // the name lets view/paint.js find it
    const hinge = new THREE.Group(); hinge.position.set(-2.74, 0, side * 0.675); hinge.add(o); o.castShadow = true; group.add(hinge); return { hinge, side };
  });
  const chute = brakeChute(); group.add(chute.group);

  const trail = new Streak(230, { life: 26, gap: 24, wide: [0.4, 13], wait: 0.12, fade: 0.9 }), tips = [-1, 1].map(() => new Streak(30, { life: 0.75, gap: 2.4, wide: [0.07, 0.34] }));
  for (const s of [trail, ...tips]) group.add(s.mesh);

  const ready = new GLTFLoader().loadAsync('assets/models/jet.glb').then(gltf => { parts = fromModel(gltf.scene); }).catch(e => { console.warn('jet.glb not loaded, using the built-in jet', e.message); parts = codeJet(); }).then(() => group.add(parts.root));

  const p = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), sun = [0, 0, 0];
  function animate(P, dt) {
    if (P.kind !== 'jet') return;
    t += dt; const c = P.ctl || { ail: 0, elev: 0, rud: 0 }, n = P.n || 0, air = Math.min(1, P.rho / 1.225);
    if (parts) {
      const turn = parts.turn;
      turn('ail_R', -c.ail * 20); turn('ail_L', c.ail * 20); turn('elev', -c.elev * 12); turn('rudder', c.rud * 24);   // roll right: right aileron up; stick back: the whole tailplane nose down
      const fl = (P.flaps ?? 0) * 40; turn('flap_R', fl); turn('flap_L', fl);
      const g = 1 - (P.gear ?? 1), e = g * g * (3 - 2 * g); for (const k of ['gear_R', 'gear_L', 'gear_N']) turn(k, e * parts.up(k));
      fan = (fan + dt * (2 + 46 * n)) % (Math.PI * 200); parts.spin(fan);
    }
    // The fire: a flash when it catches, then it follows the push.
    if (was === false && P.lit) flare = 1; was = P.lit; flare = Math.max(0, flare - dt * 1.6);
    tail.set({ push: clamp((P.push || 0) / Math.max(P.engine || 0, 0.2), 0, 1), go: Math.min(n, P.throttle ?? 1), air, n, heat: smooth(0, 1, clamp(((P.egt ?? 15) - 200) / 620, 0, 1)), lit: !!P.lit, flare }, dt, t);
    for (const { hinge, side } of plates) hinge.rotation.y = side * (P.airbrake || 0) * 52 * D2R;
    chute.animate(P, dt, t);

    // Trails, in the world's frame.
    p.set(P.p.x, P.p.y, P.p.z); q.set(P.q.x, P.q.y, P.q.z, P.q.w); up.copy(p).normalize(); v.set(P.v.x, P.v.y, P.v.z);
    sunDir(space.t, sun); const light = clamp(up.x * sun[0] + up.y * sun[1] + up.z * sun[2], -1, 1), day = 0.16 + 0.84 * smooth(-0.12, 0.12, light), alt = p.length() - R;
    trail.step(dt, p, q, v, [TAIL - 0.4, 0, 0], P.lit ? smooth(420 * AIR, 480 * AIR, alt) * (0.55 + 0.45 * n) : 0, day);
    const wet = smooth(2.9, 5, Math.abs(P.wingG ?? 1)) * smooth(0.2, 0.7, air); tips.forEach((s, i) => s.step(dt, p, q, v, [-2.95, 0.21, i ? 4.78 : -4.78], wet * 0.8, day));
  }
  return { group, animate, ready, get parts() { return parts; } };   // ready: the model has arrived
}

// Bend the piece of tube round to the side of the body: its open edge at x = 0 (the hinge), the plate reaching back.
function tubeSide(g, side) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z), a = Math.atan2(y, z); p.setXYZ(i, x - 0.46, Math.sin(a) * r, side * (Math.abs(Math.cos(a)) * r - 0.665 + (x - 0.46) * 0.05)); }
  g.computeVertexNormals(); return g;
}

// ---------- The model and its hinges ----------
function hinges(root) {
  const node = {}, q = new THREE.Quaternion();
  for (const k of ['ail_L', 'ail_R', 'flap_L', 'flap_R', 'elev', 'rudder', 'gear_L', 'gear_R', 'gear_N', 'fan']) {
    const o = root.getObjectByName(k); if (!o) continue;
    node[k] = { o, axis: new THREE.Vector3(...(o.userData.axis || [0, 0, 1])).normalize(), q0: o.quaternion.clone(), up: o.userData.up || 0 };
  }
  return { root, up: k => node[k]?.up || 0, turn(k, deg) { const h = node[k]; if (h) h.o.quaternion.copy(h.q0).multiply(q.setFromAxisAngle(h.axis, deg * D2R)); }, spin(a) { const f = node.fan; if (f) f.o.quaternion.copy(f.q0).multiply(q.setFromAxisAngle(X, a)); } };
}
const X = new THREE.Vector3(1, 0, 0);
function fromModel(scene) {
  scene.traverse(o => {
    if (!o.isMesh) return;
    const glass = o.material.transparent; o.castShadow = o.receiveShadow = !glass;
    if (glass) { o.material = o.material.clone(); o.material.depthWrite = false; o.material.side = THREE.DoubleSide; o.renderOrder = 2; }
  });
  const ring = scene.getObjectByName('nozzle'); if (ring) ring.visible = false;   // the plain ring the model ends in: the petals of jetTail.js stand there
  return hinges(scene.getObjectByName('jet') || scene);
}
// Without the file: a simple jet of the same size from a few shapes (nothing on it moves).
function codeJet() {
  const V2 = l => l.map(([x, y]) => new THREE.Vector2(x, y)), list = [];
  list.push(paint(new THREE.LatheGeometry(V2([[0.42, -4.9], [0.6, -3.6], [0.74, -1.5], [0.8, 0.6], [0.72, 3], [0.6, 4.6], [0.46, 5], [0.4, 4.7]]), 28).rotateZ(-Math.PI / 2), INK.cream));
  list.push(paint(new THREE.SphereGeometry(1, 20, 12).scale(1.25, 0.42, 0.4).translate(1.4, 0.72, 0), '#9fd3ea'));
  for (const s of [-1, 1]) list.push(slab(V2([[1.1, 0.4 * s], [-1.6, 4.8 * s], [-2.7, 4.8 * s], [-1.3, 0.4 * s]]), 0.14, INK.red, 0.05).rotateX(Math.PI / 2).translate(0, 0.24, 0));
  list.push(slab(V2([[-2.9, 0.4], [-4.1, 2.4], [-5, 2.4], [-4.6, 0.4]]), 0.14, INK.red, 0.05), slab(V2([[-3.9, -1.6], [-4.3, 0], [-3.9, 1.6], [-4.7, 1.6], [-5, 0], [-4.7, -1.6]]), 0.1, INK.cream, 0.04).rotateX(Math.PI / 2).translate(0, 2.4, 0));
  const root = new THREE.Mesh(merge(list), mats.glossy); root.castShadow = root.receiveShadow = true; return hinges(root);
}

// ---------- The brake parachute ----------
// A small striped canopy on lines behind the tail. P.chute: 0 packed … 1 full.
function brakeChute() {
  const group = new THREE.Group(), body = new THREE.Group(), N = 12, rad = 1.75, list = []; group.position.set(TAIL + 0.25, 0.62, 0); group.add(body); group.visible = false;
  const canopy = new THREE.SphereGeometry(rad, N * 2, 9, 0, Math.PI * 2, 0.16, Math.PI * 0.43), pos = canopy.attributes.position, A = new THREE.Color(INK.red), B = new THREE.Color(INK.cream);
  // The rim is drawn in a little between the lines, as cloth under load is.
  for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)), low = 1 - clamp(pos.getY(i) / rad, 0, 1), s = 1 - 0.07 * low * Math.abs(Math.sin(a * N / 2)); pos.setX(i, pos.getX(i) * s); pos.setZ(i, pos.getZ(i) * s); }
  const flat = canopy.toNonIndexed(), fp = flat.attributes.position, fc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i += 3) { const a = Math.atan2(fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2), fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)), c = Math.floor((a / (2 * Math.PI) + 1) * N) % 2 ? A : B; for (let j = 0; j < 3; j++) { fc[3 * (i + j)] = c.r; fc[3 * (i + j) + 1] = c.g; fc[3 * (i + j) + 2] = c.b; } }
  flat.setAttribute('color', new THREE.BufferAttribute(fc, 3)); flat.computeVertexNormals();
  const cloth = new THREE.Mesh(flat.rotateZ(Math.PI / 2).translate(-6.4, 0, 0), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); cloth.castShadow = true; body.add(cloth);
  for (let k = 0; k < N; k++) { const a = (k + 0.5) / N * 2 * Math.PI, y = Math.cos(a) * rad * 0.97, z = Math.sin(a) * rad * 0.97; list.push(cord([0, 0, 0], [-6.4, y, z], 0.018)); }
  body.add(new THREE.Mesh(merge(list), new THREE.MeshLambertMaterial({ color: '#5b5046' })));
  let open = 0;
  return { group, animate(P, dt, t) {
    open = ease(open, P.chute || 0, dt, 9); group.visible = open > 0.02; if (!group.visible) return;
    const flap = Math.sin(t * 13) * 0.02 + Math.sin(t * 7.3) * 0.015, full = 0.12 + 0.88 * open;
    body.scale.set(0.35 + 0.65 * Math.min(1, open * 1.6), full * (1 + flap), full * (1 - flap));
    body.rotation.set(0, Math.sin(t * 2.1) * 0.05, smooth(26, 4, P.speed || 0) * 0.1 + Math.sin(t * 2.9) * 0.03);   // it sinks as the wind that holds it up goes
  } };
}
function cord(a, b, r) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  return new THREE.CylinderGeometry(r, r, L, 4, 1, true).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).applyMatrix4(new THREE.Matrix4().makeTranslation(A.x, A.y, A.z));
}

// ---------- Streaks of cloud ----------
// A strip left behind in the air that always turns its flat side to the eye: narrow and dense where it is fresh, wide and
// faint where it is old. Its points are in the world's frame, though it is a child of the jet (so it hides with it).
const STREAK_V = /* glsl */`
attribute vec3 aDir; attribute vec4 aS; varying vec3 vS; varying float vA, vD;   // aS: side, half width, strength, metres along
void main() {
  vec3 side = cross(aDir, cameraPosition - position); side /= max(length(side), 1e-3);
  vec3 transformed = position + side * aS.x * aS.y;
  #include <project_vertex>
  float near = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);   // high up the camera cuts off everything closer than ~12 m
  vS = vec3(aS.x, aS.w, aS.y); vA = aS.z; vD = -mvPosition.z - near * 1.1;
}`;
const STREAK_F = /* glsl */`
uniform vec3 uCol; varying vec3 vS; varying float vA, vD;
float h(float x) { return fract(sin(x * 91.7) * 43758.5); }
float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
float billow(float s, float side) { return 0.65 * n(s * 0.55 + side) + 0.35 * n(s * 1.3 - side); }
void main() {
  // Billows: each edge bulges out and in on its own, and the inside is lumpy, about as long as the streak is wide.
  // Three sizes of them, one after the other as it spreads, each fixed to its piece of air: divided by the width, which grows, they would run along it.
  float side = vS.x < 0.0 ? 17.3 : 0.0, mid = smoothstep(0.9, 2.4, vS.z), big = smoothstep(3.0, 8.0, vS.z);
  float puff = mix(mix(billow(vS.y / 1.1, side), billow(vS.y / 3.2, side), mid), billow(vS.y / 10.0, side), big), l = vS.x * 0.9;
  // Looked along (a camera under a climb, say) many metres of it share a few pixels, and the billows would become the teeth of a comb: there it is one soft band.
  float squeezed = length(vec2(dFdx(vS.y), dFdy(vS.y))) / max(length(vec2(dFdx(vS.x), dFdy(vS.x))) * vS.z, 1e-4), plain = smoothstep(1.6, 4.5, squeezed); puff = mix(puff, 0.5, plain);
  float r = abs(vS.x), edge = smoothstep(0.62 + 0.38 * puff, 0.1 + 0.3 * puff, r), lump = 0.66 + 0.34 * mix(mix(n(vS.y * 0.73 + l), n(vS.y * 0.25 + l), mid), n(vS.y * 0.08 + l), big); lump = mix(lump, 0.87, plain);
  float a = clamp(edge * vA * lump * 1.3, 0.0, 1.0) * smoothstep(0.0, 16.0, vD); if (a < 0.004) discard;   // it fades before it reaches the lens
  gl_FragColor = vec4(uCol * mix(vec3(0.80, 0.88, 0.97), vec3(1.0, 0.99, 0.965), smoothstep(0.74, 0.90, lump) * (0.4 + 0.6 * edge)), a);   // two tones like the clouds': warm white, and cool where it is thin
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Streak {
  constructor(max, { life, gap, wide, wait = 0.001, fade = 1.4 }) {
    Object.assign(this, { max, life, gap, wide, wait, fade, pts: [], run: 0 });   // wait: seconds until it can be seen; fade: how soon it thins out (small: it stays dense for long)
    const g = this.geo = new THREE.BufferGeometry(), idx = []; this.a = {};
    for (const [k, n] of [['position', 3], ['aDir', 3], ['aS', 4]]) { const b = new THREE.BufferAttribute(new Float32Array(max * 2 * n), n); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.a[k] = b; }
    for (let i = 0; i < max - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
    g.setIndex(idx); g.setDrawRange(0, 0); this.u = { uCol: { value: new THREE.Color('#ffffff') } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: STREAK_V, fragmentShader: STREAK_F, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 4; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;   // world coordinates
  }
  // from: where it leaves the plane (body frame); power 0..1; day: how light it is
  step(dt, p, q, v, from, power, day) {
    const L = this.pts, at = tmp.set(...from).applyQuaternion(q).add(p); let head = L[L.length - 1];
    if (head && head.x.distanceToSquared(at) > 250 ** 2) { L.length = 0; head = null; }   // the plane was put somewhere else
    for (const o of L) o.t += dt; while (L.length && L[0].t > this.life) L.shift();
    // A new point every few metres; when the streak stops, one last empty point closes it.
    if ((!head || head.x.distanceTo(at) > this.gap) && (power > 0.01 || head?.a > 0.01)) { if (L.length >= this.max - 1) L.shift(); this.run += this.gap; L.push({ x: at.clone(), t: 0, a: power, s: this.run }); }
    const n = L.length ? L.length + 1 : 0, { position: P, aDir: D, aS: S } = this.a; this.geo.setDrawRange(0, Math.max(0, n - 1) * 6); this.mesh.visible = n > 1; if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const o = i < L.length ? L[i] : null, x = o ? o.x : at, a = i ? L[i - 1].x : x, b = i + 1 < L.length ? L[i + 1].x : at, k = o ? o.t / this.life : 0, w = this.wide[0] + (this.wide[1] - this.wide[0]) * Math.sqrt(k);
      dir.subVectors(b, a); if (dir.lengthSq() < 1e-4) dir.copy(v); dir.normalize(); const str = (o ? o.a * Math.min(1, o.t / this.wait) : 0) * (1 - k) ** this.fade, run = o ? o.s : this.run + this.gap;
      for (let s = 0; s < 2; s++) { const j = 2 * i + s; P.setXYZ(j, x.x, x.y, x.z); D.setXYZ(j, dir.x, dir.y, dir.z); S.setXYZW(j, s ? 1 : -1, w, str, run); }
    }
    P.needsUpdate = D.needsUpdate = S.needsUpdate = true; this.u.uCol.value.setRGB(day, day, day * 1.02); if (this.tint) this.u.uCol.value.multiply(this.tint);   // tint: coloured smoke (trips/bcn.js)
  }
}
const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
