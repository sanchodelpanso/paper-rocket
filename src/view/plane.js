// The plane: a 1930s racing monoplane as a glossy toy. Cream fuselage with a big red cowling and a red band,
// red low wings with rounded tips, dihedral and white roundels, a red tail.
// The main model is assets/models/racer.glb, built in Blender by tools/build_plane.py (clean quad topology, a
// framed sliding canopy, a radial engine behind the cowl, retractable gear with doors, split flaps). Its moving
// parts are separate nodes with their hinge axis in the node extras (glTF userData): ail_R, ail_L, elev, rudder,
// flap_R, flap_L (positive angle = back edge down, rudder: back edge right), gear_R / gear_L (turn `up` degrees
// about x to tuck away) and prop. If the file is missing, a simpler racer is lofted here in code (fixed gear).
// Body frame as in the physics: x forward, y up, z right, centre of mass at the origin, wheels where the
// physics wheels touch (physics3d.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { INK, paint, prep, mats } from './toy.js';

const CREAM = '#f7eedd', RED = INK.red, DARK = '#34302f', STEEL = '#b9bcc2', GLASS = '#cfe8f4';
const D2R = Math.PI / 180, DIH = 5 * D2R;
const smoothstep = t => t * t * (3 - 2 * t);

// Airfoil at u (0 front edge … 1 back edge), unit chord: thickness ratio t, camber k. A flat-bottomed toy section.
const halfT = (u, t) => 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
const camber = (u, k) => k * 4 * u * (1 - u);
const upper = (u, t, k) => camber(u, k) + halfT(u, t);
const lower = (u, t, k) => camber(u, k) - halfT(u, t) * 0.7;

// A lifting surface piece, lofted through span stations. plan(s) → { le, chord, y, t, k } (le: x of the front edge;
// y: height of the chord line). u0..u1: which part of the chord this piece covers (control surfaces are pieces too).
// put(x, th, s) maps (chordwise x, thickness offset, span) into the body frame. flip fixes the winding when mirrored.
function surface(stations, plan, u0, u1, put, flip, color) {
  const N = 11, us = [];
  for (let i = 0; i <= N; i++) us.push(u0 + (u1 - u0) * (1 - Math.cos(Math.PI * i / N)) / 2);
  const pos = [], idx = [];
  let M = 0;
  for (const s of stations) {
    const p = plan(s), loop = [];
    for (const u of us) loop.push([p.le - u * p.chord, upper(u, p.t, p.k) * p.chord]);
    for (let i = N; i >= 0; i--) { const u = us[i]; loop.push([p.le - u * p.chord, lower(u, p.t, p.k) * p.chord]); }
    // Drop the doubled point where top and bottom meet at a sharp back edge.
    if (u1 >= 0.999) loop.splice(N + 1, 1);
    if (u0 <= 0.001) loop.pop();
    M = loop.length;
    for (const [x, th] of loop) pos.push(...put(x, p.y + th, s));
  }
  const tri = (a, b, c) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
  for (let i = 0; i + 1 < stations.length; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + (j + 1) % M, c = (i + 1) * M + (j + 1) % M, d = (i + 1) * M + j;
    tri(a, b, c); tri(a, c, d);
  }
  // Caps at both ends: a fan from the middle of the end section.
  for (const [i, dir] of [[0, -1], [stations.length - 1, 1]]) {
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < M; j++) { cx += pos[3 * (i * M + j)]; cy += pos[3 * (i * M + j) + 1]; cz += pos[3 * (i * M + j) + 2]; }
    const c = pos.length / 3; pos.push(cx / M, cy / M, cz / M);
    for (let j = 0; j < M; j++) dir > 0 ? tri(c, i * M + j, i * M + (j + 1) % M) : tri(c, i * M + (j + 1) % M, i * M + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return paint(g, color);
}

// Rounded tip: the chord shrinks like a quarter ellipse over the last `r` metres, keeping the 45% line straight.
function tapered(root, tip, span, r, le0, sweep, y0, dihedral, t0, t1, k) {
  return s => {
    const lin = root + (tip - root) * (s / span), mid = le0 - sweep * (s / span) - 0.45 * lin;
    const e = s > span - r ? Math.sqrt(Math.max(0, 1 - ((s - (span - r)) / r) ** 2)) : 1, chord = lin * Math.max(0.14, e);
    return { le: mid + 0.45 * chord, chord, y: y0 + s * Math.tan(dihedral), t: t0 + (t1 - t0) * (s / span), k };
  };
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const tipStations = (a, b) => [a, ...[0.35, 0.6, 0.78, 0.9, 0.97, 1].map(k => a + (b - a) * k)];

// A moving control surface: its geometry is built where it sits, then re-centred on its hinge so it can turn.
function hinged(geo, h0, h1, mat) {
  geo.translate(-h0.x, -h0.y, -h0.z);
  const mesh = new THREE.Mesh(geo, mat); mesh.position.copy(h0); mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.axis = h1.clone().sub(h0).normalize();
  return mesh;
}
const hingeAt = (plan, s, u, put) => { const p = plan(s); return new THREE.Vector3(...put(p.le - u * p.chord, p.y + camber(u, p.k) * p.chord, s)); };

// ---------- Fuselage ----------
// Key sections along x: half width, height of the top, depth of the bottom (below y = 0).
const FUSE = [
  [3.32, 0.47, 0.47, 0.47], [3.12, 0.58, 0.57, 0.57], [2.7, 0.64, 0.61, 0.61], [2.1, 0.63, 0.6, 0.6], [1.3, 0.6, 0.56, 0.58],
  [0.4, 0.56, 0.52, 0.55], [-0.6, 0.5, 0.48, 0.48], [-1.6, 0.41, 0.43, 0.36], [-2.6, 0.29, 0.38, 0.22], [-3.4, 0.17, 0.34, 0.08], [-4.05, 0.05, 0.3, -0.12],
];
function fuseAt(x) {
  let i = 0; while (i < FUSE.length - 2 && FUSE[i + 1][0] > x) i++;
  const a = FUSE[Math.max(0, i - 1)], b = FUSE[i], c = FUSE[i + 1], d = FUSE[Math.min(FUSE.length - 1, i + 2)];
  const t = (b[0] - x) / (b[0] - c[0]), cr = k => 0.5 * ((2 * b[k]) + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t ** 3);
  return { w: cr(1), top: cr(2), bot: cr(3) };
}
// A slightly boxy round section (superellipse), from x0 back to x1.
function fuseLoft(x0, x1, color, n = 10, grow = 0) {
  const R = 28, pos = [], idx = [], e = 2 / 2.5;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, f = fuseAt(x);
    for (let j = 0; j < R; j++) {
      const a = j / R * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const z = (f.w + grow) * Math.sign(c) * Math.abs(c) ** e, y = (s >= 0 ? f.top + grow : f.bot + grow) * Math.sign(s) * Math.abs(s) ** e;
      pos.push(x, y, z);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) {
    const a = i * R + j, b = i * R + (j + 1) % R, c = (i + 1) * R + (j + 1) % R, d = (i + 1) * R + j;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return paint(g, color);
}
// Darken the underside a little, as if the ground's shadow fills it (toy-style ambient occlusion).
function bellyShade(g, k = 0.78) {
  const n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < n.count; i++) { const m = k + (1 - k) * smoothstep(Math.min(1, Math.max(0, (n.getY(i) + 0.9) / 1.3))); c.setXYZ(i, c.getX(i) * m, c.getY(i) * m, c.getZ(i) * m); }
  return g;
}
// Wrap a flat decal (made in the x–y plane) onto the side of the fuselage, a hair above the paint.
function onSide(g, side) {
  const p = g.attributes.position, e = 2 / 2.5;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), f = fuseAt(x), h = y >= 0 ? f.top : f.bot, s = Math.min(0.999, (Math.abs(y) / h) ** (1 / e));
    p.setZ(i, side * (f.w * Math.sqrt(1 - s * s) ** e + 0.012));
  }
  // Mirrored onto the left side, the triangles must turn the other way to face out.
  if (side < 0) { const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } }
  g.computeVertexNormals();
  return g;
}
// A flat ring or disc decal lying on a surface.
const ring = (r0, r1, color) => paint(r0 > 0 ? new THREE.RingGeometry(r0, r1, 32) : new THREE.CircleGeometry(r1, 32), color);

// Load the Blender racer; null if it is missing or broken (then the code-built plane is used).
export async function loadRacer(url = 'assets/models/racer.glb') {
  try { return (await new GLTFLoader().loadAsync(url)).scene; } catch (e) { console.warn('racer.glb not loaded, using the built-in plane', e); return null; }
}

export function buildPlane(model) {
  if (model?.getObjectByName?.('body')) {
    try { return planeFromModel(model); } catch (e) { console.warn('racer.glb unusable, using the built-in plane', e); }
  }
  return codePlane();
}

// The propeller disc that shows at speed, sized to the blades.
function propDisc(r) {
  return new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateY(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#e9e2d6', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
}

function planeFromModel(scene) {
  const group = new THREE.Group(), root = scene.getObjectByName('racer') || scene;
  group.add(root);
  // Wing bending: every vertex of the wing (outside the fuselage, ahead of the tail) is lifted by the tip bend times
  // the square of its distance out along the span. The vertex is taken into the plane's frame (uToPlane) to measure
  // that, and the lift is turned back into the part's own frame (uFromPlane), so hinged parts bend with the wing.
  const uFlex = { value: 0 }, flexMeshes = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material = o.material.clone(), glass = m.transparent;
    o.castShadow = !glass; o.receiveShadow = !glass;
    if (glass) { m.depthWrite = false; m.side = THREE.DoubleSide; o.renderOrder = 2; }
    const toPlane = { value: new THREE.Matrix4() }, fromPlane = { value: new THREE.Matrix4() };
    flexMeshes.push({ o, toPlane, fromPlane });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uFlex, uToPlane: toPlane, uFromPlane: fromPlane });
      sh.vertexShader = 'uniform float uFlex;\nuniform mat4 uToPlane;\nuniform mat4 uFromPlane;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 pp = (uToPlane * vec4(transformed, 1.0)).xyz;
    float sp = max(abs(pp.z) - 0.62, 0.0) / 4.0;
    transformed += mat3(uFromPlane) * vec3(0.0, uFlex * sp * sp * smoothstep(-2.6, -2.0, pp.x), 0.0);
  }`);
    };
    m.customProgramCacheKey = () => 'racer-flex';
  });
  const rel = new THREE.Matrix4();
  const updateFlex = flex => {
    uFlex.value = flex;
    for (const f of flexMeshes) {
      rel.identity();
      for (let x = f.o; x && x !== root; x = x.parent) { x.updateMatrix(); rel.premultiply(x.matrix); }
      f.toPlane.value.copy(rel); f.fromPlane.value.copy(rel).invert();
    }
  };
  const part = name => {
    const o = root.getObjectByName(name); if (!o) return null;
    const a = o.userData.axis || [1, 0, 0];
    o.userData.axisV = new THREE.Vector3(...a).normalize(); o.userData.q0 = o.quaternion.clone();
    return o;
  };
  const parts = { ailR: part('ail_R'), ailL: part('ail_L'), elev: part('elev'), rud: part('rudder'),
    flapR: part('flap_R'), flapL: part('flap_L'), gearR: part('gear_R'), gearL: part('gear_L') };
  const prop = root.getObjectByName('prop');
  const box = new THREE.Box3().setFromObject(prop), r = Math.max(box.max.y - box.min.y, box.max.z - box.min.z) / 2;
  const disc = propDisc(r * 0.98); disc.position.x = 0.02; prop.add(disc);
  const tq = new THREE.Quaternion();
  const turn = (o, deg) => { if (o) o.quaternion.copy(o.userData.q0).multiply(tq.setFromAxisAngle(o.userData.axisV, deg * D2R)); };
  // Surfaces follow the physics (P.ctl −1..1, P.flaps 0..1, P.gear 1 down … 0 up), a little exaggerated so they read.
  function animate(P) {
    const c = P.ctl; if (!c) return;
    turn(parts.ailR, -c.ail * 22); turn(parts.ailL, c.ail * 22);   // roll right: right aileron up, left down
    turn(parts.elev, -c.elev * 24);                                 // stick back: elevator up
    turn(parts.rud, c.rud * 26);
    const fl = (P.flaps ?? 0) * 42; turn(parts.flapR, fl); turn(parts.flapL, fl);
    const g = 1 - (P.gear ?? 1);
    // The legs swing in under the wing; ease the swing so it starts and lands softly.
    const e = g * g * (3 - 2 * g);
    for (const o of [parts.gearR, parts.gearL]) if (o) turn(o, e * (o.userData.up || 0));
    updateFlex((P.flex ?? 0) * 1.3);   // shown a little bigger than life so it reads
  }
  return { group, prop, blades: prop, disc, animate, parts };
}

function codePlane() {
  const group = new THREE.Group(), body = [], glossy = mats.glossy;
  const H = (x, th, s) => [x, th, s];                      // horizontal surface, right side
  const Hl = (x, th, s) => [x, th, -s];                    // horizontal surface, left side
  const V = (x, th, s) => [x, 0.26 + s, th];               // the fin: span goes up

  // Fuselage: red cowling, cream body, a red band with a white roundel, cream tail cone.
  body.push(fuseLoft(3.32, 2.25, RED, 8), fuseLoft(2.25, -1.8, CREAM, 18), fuseLoft(-1.8, -2.5, RED, 3, 0.004), fuseLoft(-2.5, -4.05, CREAM, 8));
  // Cowl front: a red lip, the dark engine inside with its cylinders, and a pointed red spinner.
  body.push(paint(new THREE.TorusGeometry(0.43, 0.065, 10, 32).rotateY(Math.PI / 2).translate(3.3, 0, 0), RED));
  body.push(paint(new THREE.CircleGeometry(0.44, 32).rotateY(Math.PI / 2).translate(3.27, 0, 0), DARK));
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; body.push(paint(new THREE.CylinderGeometry(0.075, 0.09, 0.16, 10).rotateZ(Math.PI / 2).translate(3.3, Math.sin(a) * 0.27, Math.cos(a) * 0.27), STEEL)); }
  body.push(paint(new THREE.ConeGeometry(0.22, 0.62, 24).rotateZ(-Math.PI / 2).translate(3.62, 0, 0), RED));
  // Exhaust stubs and cooling louvres behind the cowling.
  for (const sz of [-1, 1]) {
    for (const y of [-0.22, 0, 0.22]) body.push(paint(new THREE.CylinderGeometry(0.045, 0.06, 0.22, 8).rotateX(Math.PI / 2).translate(2.45, y, sz * 0.66), DARK));
    for (let k = 0; k < 4; k++) body.push(prep(new THREE.BoxGeometry(0.05, 0.3, 0.02).translate(1.95 - k * 0.12, 0.08, sz * 0.615), '#cdbfa6'));
    body.push(onSide(ring(0, 0.2, '#ffffff').translate(-2.15, 0.03, 0), sz));
  }
  // Open cockpit: a dark opening with a padded rim, a windscreen and a headrest fairing behind.
  body.push(paint(new THREE.CircleGeometry(1, 32).scale(0.52, 0.27, 1).rotateX(-Math.PI / 2).rotateZ(0.04).translate(-0.15, 0.505, 0), DARK));
  body.push(paint(new THREE.TorusGeometry(1, 0.05, 8, 32).scale(0.52, 0.27, 1).rotateX(-Math.PI / 2).rotateZ(0.04).translate(-0.15, 0.5, 0), '#7a4a32'));
  body.push(paint(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.9, 0.2, 0.2).translate(-1.35, 0.44, 0), CREAM));

  // Wings: inner panels, the outer panels in front of the ailerons, the ailerons, and the rounded tips.
  const W = tapered(2.15, 1.2, 4.6, 0.7, 0.85, 0.25, -0.42, DIH, 0.15, 0.1, 0.03), HINGE = 0.72;
  for (const [put, flip] of [[H, false], [Hl, true]]) {
    body.push(surface(range(0, 2.55, 4), W, 0, 1, put, flip, RED));
    body.push(surface(range(2.55, 4.25, 4), W, 0, HINGE, put, flip, RED));
    body.push(surface(tipStations(4.25, 4.6), W, 0, 1, put, flip, RED));
    // White roundel ring on top of each wing, on the fixed part.
    const s = 3.35, p = W(s), u = 0.36, top = p.y + upper(u, p.t, p.k) * p.chord + 0.006;
    body.push(ring(0.24, 0.42, '#ffffff').rotateX(-Math.PI / 2).rotateX(flip ? DIH : -DIH).translate(p.le - u * p.chord, top, flip ? -s : s));
  }
  // Tailplane and fin.
  const T = tapered(1.05, 0.62, 1.75, 0.45, -2.92, 0.12, 0.26, 0, 0.1, 0.08, 0), F = tapered(1.15, 0.55, 1.35, 0.4, -2.85, 0.4, 0, 0, 0.1, 0.08, 0);
  for (const [put, flip] of [[H, false], [Hl, true]]) {
    body.push(surface(range(0, 1.4, 3), T, 0, 0.62, put, flip, RED));
    body.push(surface(tipStations(1.4, 1.75), T, 0, 1, put, flip, RED));
  }
  body.push(surface([0, 0.4, 0.8, 1.0], F, 0, 0.6, V, true, RED), surface(tipStations(1.0, 1.35), F, 0, 1, V, true, RED));

  // Landing gear: legs from under the wing, fat dark tyres with steel hubs (where the physics wheels are), a tail wheel.
  for (const sz of [-1, 1]) {
    const z = sz * 1.0;
    body.push(paint(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 10).translate(0, -0.475, 0).rotateZ(0.2).translate(0.71, -0.42, z), CREAM));
    body.push(paint(new THREE.ConeGeometry(0.15, 0.36, 14).rotateZ(Math.PI).translate(0, -0.18, 0).rotateZ(0.2).translate(0.71, -0.42, z), CREAM));   // fairing where the leg meets the wing
    body.push(paint(new THREE.TorusGeometry(0.31, 0.12, 12, 28).translate(0.9, -1.35, z), DARK));
    body.push(paint(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 20).rotateX(Math.PI / 2).translate(0.9, -1.35, z), STEEL));
    body.push(paint(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 10).rotateX(Math.PI / 2).translate(0.9, -1.35, z), RED));
  }
  // A small ventral fin under the tail carries the tail wheel.
  const keel = new THREE.Shape([[-2.35, 0.05], [-3.75, 0.2], [-3.38, -0.86], [-3.0, -0.86]].map(([x, y]) => new THREE.Vector2(x, y)));
  body.push(paint(new THREE.ExtrudeGeometry(keel, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }).translate(0, 0, -0.04), RED));
  body.push(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10).rotateX(Math.PI / 2).translate(-3.2, -1.0, 0), STEEL));
  body.push(paint(new THREE.TorusGeometry(0.11, 0.045, 8, 16).translate(-3.2, -1.0, 0), DARK));

  const geo = mergeGeometries(body.map(g => (g.index ? g.toNonIndexed() : g)));
  bellyShade(geo);
  const hull = new THREE.Mesh(geo, glossy); hull.castShadow = hull.receiveShadow = true; group.add(hull);
  // Windscreen: a curved glass shield across the front of the cockpit, leaning back.
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 20, 1, true, 0, Math.PI).rotateZ(-0.5).translate(0.2, 0.64, 0),
    new THREE.MeshStandardMaterial({ color: GLASS, transparent: true, opacity: 0.45, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  group.add(glass);

  // Control surfaces. Hinge axes point right (or up for the rudder); a positive turn moves the back edge down (or right).
  const parts = {};
  const ail = (put, flip, sgn) => hinged(surface(range(2.6, 4.2, 4), W, HINGE + 0.01, 1, put, flip, RED),
    hingeAt(W, flip ? 4.2 : 2.6, HINGE + 0.01, put), hingeAt(W, flip ? 2.6 : 4.2, HINGE + 0.01, put), glossy);
  parts.ailR = ail(H, false); parts.ailL = ail(Hl, true);
  const elevGeo = mergeGeometries([surface(range(0.1, 1.4, 3), T, 0.63, 1, H, false, RED), surface(range(0.1, 1.4, 3), T, 0.63, 1, Hl, true, RED)].map(g => g.toNonIndexed()));
  parts.elev = hinged(elevGeo, hingeAt(T, 0, 0.63, Hl), hingeAt(T, 0, 0.63, H).setZ(1), glossy);
  parts.rud = hinged(surface(range(0.05, 1.05, 4), F, 0.61, 1, V, true, RED), hingeAt(F, 0.05, 0.61, V), hingeAt(F, 1.05, 0.61, V), glossy);
  for (const m of Object.values(parts)) group.add(m);

  // Propeller: two dark wooden blades plus a faint disc that shows at speed.
  const prop = new THREE.Group(); prop.position.set(3.42, 0, 0);
  const bladeShape = new THREE.Shape([[-0.1, 0.12], [0.1, 0.12], [0.16, 0.9], [0.13, 1.3], [0, 1.38], [-0.13, 1.3], [-0.14, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)));
  const blade = paint(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.02).rotateY(0.25), '#4a3226');
  const tips = paint(new THREE.BoxGeometry(0.3, 0.12, 0.08).translate(0, 1.27, 0).rotateY(0.25), '#f2b632');
  const one = mergeGeometries([blade.toNonIndexed(), tips.toNonIndexed()]);
  const blades = new THREE.Mesh(mergeGeometries([one, one.clone().rotateZ(Math.PI)]).rotateY(Math.PI / 2), glossy);
  blades.castShadow = true;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.38, 32).rotateY(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#e9e2d6', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  prop.add(blades, disc); group.add(prop);

  // Move the control surfaces to where the physics has them (P.ctl, −1..1), a little exaggerated so it reads.
  function animate(P) {
    const c = P.ctl; if (!c) return;
    parts.ailR.quaternion.setFromAxisAngle(parts.ailR.userData.axis, -c.ail * 22 * D2R);
    parts.ailL.quaternion.setFromAxisAngle(parts.ailL.userData.axis, c.ail * 22 * D2R);
    parts.elev.quaternion.setFromAxisAngle(parts.elev.userData.axis, -c.elev * 24 * D2R);
    parts.rud.quaternion.setFromAxisAngle(parts.rud.userData.axis, c.rud * 26 * D2R);
  }
  return { group, prop, blades, disc, animate, parts };
}
