// 3D flight physics. Rapier 3D does rigid-body motion and contacts with the ground; we add radial gravity and the
// aerodynamics. The airframe is a set of lifting surfaces (four wing panels with dihedral, a tailplane with an
// elevator, a fin with a rudder). Each one feels its own airflow, including the part that comes from the plane
// turning, so damping, weathervane stability, adverse yaw, stalls and the roll from sideslip all come out of the
// model instead of being hand-made. On top of that: a propeller engine that starves in thin air, ground effect,
// prop wash over the tail, the propeller's torque, swirl and gyroscopic kick, retractable gear, flaps, wheel grip,
// brakes and a parking hold, and a few gentle helpers for young pilots (all off in pro mode).
import RAPIER from '@dimforge/rapier3d-compat';
import { R, G0, WATER, clamp, smooth, heightDir, sOfDir, wOfDir, dirOf } from './planet.js';
import { tiles, tileAngle, tileOfDir, tileGrid, tileMesh, nearGrid, isBaked, gridIndex, tileDetail } from './tiles.js';
import { frameAccel } from './celestial.js';
import { AIR } from './size.js';

export const STEP = 1 / 120;
const D2R = Math.PI / 180;

export const PLANE = {
  mass: 800, inertia: { x: 1300, y: 3200, z: 2300 },   // roll, yaw, pitch (kg·m²)
  power: 200000, eta: 0.8, Tstatic: 4800,               // engine shaft power (W), propeller efficiency, static thrust (N)
  propArea: 4.5, gearH: 1.62, span: 9.2,
  f: 0.78,                                              // flat-plate drag area of fuselage, gear and struts (m²)
  elevator: 15, aileron: 10, rudder: 14,                 // full-stick change of the surface's angle of attack (degrees)
  alphaMax: 13.2,                                       // stall guard: the stick won't pull the wing past this
  gMax: 6.5,                                            // g limit (helpers on)
  gearF: 0.24,          // share of the drag area that is the gear (gone when it is tucked away)
  gearTime: 3.2,        // seconds for the gear to swing up or down
  flap: 11, flapCd: 0.05, flapMax: 58,   // full flap: +11° on the inner panels, extra drag; blown back up above 58 m/s
  propI: 4, rpmMax: 2750,                // propeller's moment of inertia (kg·m²), rated rpm
  // Fuel: 70 kg in the tank (about 100 litres). The plane weighs `mass` with half a tank. Burn per second at full
  // power as a share of the tank (game time is short, so the tank is small: about 7½ minutes at full throttle).
  fuelKg: 70, burn: 0.0022,
  // Boost (the supercharger pushed past its rated pressure): more power, and the engine breathes as if the air were
  // `boostAir` times thicker. It runs rich, so it burns more fuel and gets hot fast.
  boostPower: 1.3, boostAir: 1.35, boostBurn: 1.7, boostHeat: 1.9,
  // Engine heat (cylinder head °C): heat in from the power made, heat out to the air flowing through the cowl, less
  // in thin air. Red line 260 °C: past it the engine wears and loses power; worn out, it seizes.
  heat: 85, heatCap: 40, tempRed: 260, tempHot: 240,
  // Wing bending: tip lift (m) per g of wing load, the wing's own weight as a share, and how it springs (Hz, damping).
  flex: 0.045, flexMass: 0.15, flexHz: 3.2, flexDamp: 0.35,
  // How the wing sits on the airframe (degrees), its chord (m), sideways push of the fuselage, drag of an idling propeller
  // (m²), and how the air damps turning: roll, yaw, pitch, each as [per ρV, constant].
  inc: 2, chord: 1.75, side: 2.2, idleDrag: 0.8, damp: [8, 30, 30, 200, 40, 200],
  // Auto gear: up when faster than upV, down when lower than downAgl and slower than downV (and below lowAgl anyway).
  upV: 38, downV: 46, downAgl: 30, lowAgl: 9, lowV: 999,
  // On the wheels: steering, damping of swerves [constant, per m/s], of rocking, the parking hold, brakes [B key, throttle shut].
  steer: 2200, swerve: [2400, 80], rock: 1500, hold: [60000, 12000, 9000], brakes: [0.5, 0.35],
};
export const REST_ANGLE = Math.atan2(0.62, 4.1);

let ready;
export const loadPhysics = () => (ready ??= RAPIER.init());

// The air. Thinner with height (scale height 840 m), gone by 2000 m where space begins.
export const SCALE_H = 420 * AIR, SPACE = 1000 * AIR;
export const airDensity = alt => 1.225 * Math.exp(-Math.max(alt, 0) / SCALE_H) * (1 - smooth(800 * AIR, SPACE, alt));
// A piston engine breathes the air around it: less air, less fuel burnt, less power. Full power up to about 70 m,
// then it fades: ~70% at 250 m, ~35% at 420 m, nothing left near 880 m (12% of sea-level air).
// Above about 250 m it begins to starve and misfire.
// (Thin air hits it twice: the engine burns less, and the propeller finds less to push. Hence the power AIR: the old racer stays low, though the air reaches twice as high as before.)
export function pistonFactor(rho) { const t = clamp(((rho / 1.225) ** AIR - 0.12) / 0.73, 0, 1); return (t * t * (3 - 2 * t)) ** 0.8; }
export const STARVE = 0.55 ** (1 / AIR);   // below this share of sea-level air the engine coughs

// Lift of a cambered wing section (zero lift at −2.5°), with a rounded stall past ~15° and flat-plate lift beyond.
// a: angle of attack in degrees; slope: lift per degree before the stall.
export function liftCoef(a, slope = 0.1) {
  if (Math.abs(a) > 90) a = a > 0 ? a - 180 : a + 180;
  const ae = a + 2.5, m = Math.abs(ae), sg = Math.sign(ae) || 1, top = 17.5 * slope;
  const flat = sg * 0.9 * Math.abs(Math.sin(2 * a * D2R));
  if (m <= 12.5) return slope * ae;
  if (m <= 17.5) { const t = (m - 12.5) / 5; return sg * (slope * 12.5 + (top - slope * 12.5) * (1 - (1 - t) ** 2) * 0.62); }
  if (m <= 27) { const t = (m - 17.5) / 9.5, k = t * t * (3 - 2 * t), hi = slope * 12.5 + (top - slope * 12.5) * 0.62; return sg * (hi * (1 - k)) + flat * k; }
  return flat;
}
export const STALL = 15.5;   // wing angle of attack (degrees) where the airflow breaks away
export const isStalled = a => Math.abs(a) <= 90 && Math.abs(a + 2.5) > STALL + 2.5;

// Small vector helpers on plain objects.
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const crs = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const add3 = (a, b, k = 1) => { a.x += b.x * k; a.y += b.y * k; a.z += b.z * k; return a; };
function rot(q, v) {   // rotate v by unit quaternion q
  const { x, y, z, w } = q, ix = w * v.x + y * v.z - z * v.y, iy = w * v.y + z * v.x - x * v.z, iz = w * v.z + x * v.y - y * v.x, iw = -x * v.x - y * v.y - z * v.z;
  return { x: ix * w + iw * -x + iy * -z - iz * -y, y: iy * w + iw * -y + iz * -x - ix * -z, z: iz * w + iw * -z + ix * -y - iy * -x };
}
// Quaternion from an orthonormal basis (columns fwd, up, right = body x, y, z).
export function quatFromBasis(f, u, r) {
  const m00 = f.x, m01 = u.x, m02 = r.x, m10 = f.y, m11 = u.y, m12 = r.y, m20 = f.z, m21 = u.z, m22 = r.z, tr = m00 + m11 + m22;
  let x, y, z, w;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s; }
  return { x, y, z, w };
}

// The lifting surfaces, in the body frame (x forward, y up, z right; the centre of mass at the origin).
// at: where the surface's lift acts (a quarter of the way back from its front edge). n: the surface's "up".
// ar: aspect ratio (sets the lift slope and the induced drag). inc: how far it is tilted nose-up on the airframe.
// ctl: which control moves it: 'ail' (with sign), 'elev' or 'rud'. wash: share of the propeller wash it sits in.
const DIH = 5 * D2R;
const wing = (z, area, ctl) => ({ at: { x: 0.1, y: -0.42 + Math.abs(z) * Math.tan(DIH), z }, n: { x: 0, y: Math.cos(DIH), z: -Math.sign(z) * Math.sin(DIH) },
  area, ar: 5.2, inc: 2, cd0: 0.009, ctl, wing: true, wash: Math.abs(z) < 2 ? 0.25 : 0 });
export const SURFACES = [
  wing(-1.25, 4.6, null), wing(1.25, 4.6, null),         // inner panels
  wing(-3.4, 3.4, -1), wing(3.4, 3.4, 1),                // outer panels with the ailerons
  { at: { x: -3.55, y: 0.25, z: 0 }, n: { x: 0, y: 1, z: 0 }, area: 2.6, ar: 4, inc: -1.8, cd0: 0.01, ctl: 'elev', tail: true, wash: 0.55 },
  { at: { x: -3.75, y: 0.85, z: 0 }, n: { x: 0, y: 0, z: 1 }, area: 1.25, ar: 1.7, inc: 0, cd0: 0.01, ctl: 'rud', fin: true, wash: 0.55, sym: true },
];
for (const s of SURFACES) { s.slope = 0.1 * (s.ar / (s.ar + 2)) / (5.2 / 7.2); s.k = 1 / (Math.PI * 0.8 * s.ar); s.span = crs({ x: 1, y: 0, z: 0 }, s.n); }
export const WING_AREA = SURFACES.filter(s => s.wing).reduce((a, s) => a + s.area, 0);

// ---------- The jet ----------
// An early swept-wing jet after Argentina's Pulqui II. Same flight model as the racer, other numbers, and a turbojet
// instead of the piston engine and the propeller (so no torque, no swirl, no gyroscopic kick, and nothing to brake with).
export const JET = {
  jet: true, mass: 2000, inertia: { x: 3400, y: 13000, z: 9500 },
  propArea: 1, gearH: 1.55, span: 9.6, f: 0.42, elevator: 17, aileron: 8.5, rudder: 13, alphaMax: 13, gMax: 5,
  gearF: 0.42, gearTime: 2.6, flap: 8, flapCd: 0.075, flapMax: 88,
  fuelKg: 320, burn: 0.0020,                             // full tank: about 8 minutes at full power low down
  flex: 0.012, flexMass: 0.15, flexHz: 5, flexDamp: 0.35,
  inc: 1.5, chord: 1.8, side: 3.6, idleDrag: 0, damp: [16, 80, 110, 900, 130, 900],
  slot: 0.8,                                             // share of the flaps' lift that comes on top of the wing's own
  upV: 45, downV: 80, downAgl: 60, lowAgl: 10, lowV: 90,
  steer: 9500, swerve: [10500, 420], rock: 6500, hold: [260000, 52000, 39000], brakes: [0.55, 0.42],
  // Engine. Tstatic: push at full power standing still (N); it falls a little with speed (ram) and with the air to the
  // power `lapse` (cold thin air helps a jet: at 1160 m it still has 38% of its push where the piston engine has 14%).
  // idle: fan speed with the lever shut. spin: how fast the heavy fan picks up speed, [at idle, more near full] per second.
  Tstatic: 14500, ram: 0.0013, lapse: 0.7, idle: 0.45, curve: 3.5, spin: [0.09, 0.23], slow: 0.3,
  // The fire goes out above `outAlt` and lights again only below `catchAlt`, with the wind turning the fan (`millV`, m/s).
  outAlt: 650 * AIR, catchAlt: 520 * AIR, millV: 60, deadDrag: 0.05,
  airbrake: 0.75,                                        // two plates on the rear fuselage: extra drag area when they are open (m²)
  chute: 5,                                              // the brake parachute that pops out after landing (drag area, m²)
  // Near the speed of sound (scaled to this small planet) the air can't get out of the way in time: drag shoots up.
  soundV: 185, soundW: 13,
  // Stick feel: above qFeel (Pa) the controls answer less, so a stick movement is the same pull at any speed.
  qFeel: 2600, rollV: 78,
};
const SW = 3 * D2R;   // how much the swept wing rights the plane, as a dihedral angle
const swept = (x, z, area, ctl) => ({ at: { x, y: 0.1, z }, n: { x: 0, y: Math.cos(SW), z: -Math.sign(z) * Math.sin(SW) }, area, ar: 5.6, inc: JET.inc, cd0: 0.008, ctl, wing: true, wash: 0 });
export const JET_SURFACES = [
  swept(0.70, -1.35, 4.8, null), swept(0.70, 1.35, 4.8, null),      // inner panels, with the flaps
  swept(-0.66, -3.45, 3.7, -1), swept(-0.66, 3.45, 3.7, 1),         // outer panels, swept back, with the ailerons
  { at: { x: -4.3, y: 2.3, z: 0 }, n: { x: 0, y: 1, z: 0 }, area: 3.0, ar: 4, inc: -1.6, cd0: 0.009, ctl: 'elev', tail: true, wash: 0 },
  { at: { x: -4.0, y: 1.35, z: 0 }, n: { x: 0, y: 0, z: 1 }, area: 2.3, ar: 1.7, inc: 0, cd0: 0.009, ctl: 'rud', fin: true, wash: 0, sym: true },
];
for (const s of JET_SURFACES) { s.slope = 0.1 * (s.ar / (s.ar + 2)) / (5.2 / 7.2); s.k = 1 / (Math.PI * 0.8 * s.ar); s.span = crs({ x: 1, y: 0, z: 0 }, s.n); }
const AIR_OUT = airDensity(JET.outAlt), AIR_CATCH = airDensity(JET.catchAlt);
// Every plane there is: its numbers, its lifting surfaces, how it sits on its wheels.
const KINDS = {
  racer: { cfg: PLANE, surf: SURFACES, area: WING_AREA, rest: REST_ANGLE },
  jet: { cfg: JET, surf: JET_SURFACES, area: JET_SURFACES.filter(s => s.wing).reduce((a, s) => a + s.area, 0), rest: 0 },
};

// The near ground of a tile (tiles.js) in 4 × 4 parts: middle, radius, and its triangles with corners of their own.
const NOW = 130, CUT = 4;   // ground closer than NOW (m) is made at once
function cut(g) {
  const K = CUT * CUT, lists = Array.from({ length: K }, () => []);
  if (g.mesh) { const { idx, mesh } = g, uv = mesh.uv; for (let q = 0; q < idx.length; q += 3) { const a = 2 * idx[q], b = 2 * idx[q + 1], c = 2 * idx[q + 2], u = (uv[a] + uv[b] + uv[c]) / 196608, v = (uv[a + 1] + uv[b + 1] + uv[c + 1]) / 196608; lists[Math.min(CUT - 1, Math.floor(v * CUT)) * CUT + Math.min(CUT - 1, Math.floor(u * CUT))].push(idx[q], idx[q + 1], idx[q + 2]); } }
  else { const I = gridOf(g.N), N = g.N, m = N / CUT; for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q += 6) { const l = lists[Math.floor(j / m) * CUT + Math.floor(i / m)]; for (let k = 0; k < 6; k++) l.push(I[q + k]); } }
  const P = g.pos;
  return lists.filter(l => l.length).map(l => {
    const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const v of l) for (let k = 0; k < 3; k++) { const x = P[3 * v + k]; if (x < a[k]) a[k] = x; if (x > b[k]) b[k] = x; }
    return { c: a.map((x, k) => (x + b[k]) / 2), r: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, shape() {
      const at = new Map(), idx = new Uint32Array(l.length), pos = []; for (let i = 0; i < l.length; i++) { let v = at.get(l[i]); if (v === undefined) { at.set(l[i], v = at.size); pos.push(P[3 * l[i]], P[3 * l[i] + 1], P[3 * l[i] + 2]); } idx[i] = v; }
      return { pos: Float32Array.from(pos), idx };
    } };
  });
}
const GRID = {}, gridOf = N => (GRID[N] ||= gridIndex(N));   // triangle lists per grid size (rough tiles are finer)

export class Physics {
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = STEP;
    this.groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.ground = new Map();   // number of the piece → collider, streamed in around the plane
    this.pieces = new Map();   // tile id → its ground cut into 16 parts, those within reach with a collider
    this.patient = false;
    this.decks = [];   // floating strips (addDeck)
  }
  // A long flat deck on floats, bent to follow the curve of the sea, that wheels can roll on. at: the unit direction of its
  // middle; along: the unit vector it runs along; top: the height of its boards (m). Take it away with removeDeck.
  // It is one closed mesh: with a row of boxes the wheels caught on the joints and threw the plane into the air.
  addDeck({ at, along, length, width, top, thick = 1 }) {
    const up = { x: at[0], y: at[1], z: at[2] }, f = { x: along[0], y: along[1], z: along[2] }, rt = crs(f, up), n = Math.ceil(length / 10), pos = [], idx = [];
    const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);   // seen from outside, counter-clockwise
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * length / R, c = Math.cos(a), k = Math.sin(a), u = { x: up.x * c + f.x * k, y: up.y * c + f.y * k, z: up.z * c + f.z * k };
      for (const [r, w] of [[top, -1], [top, 1], [top - thick, 1], [top - thick, -1]]) pos.push(u.x * (R + r) + rt.x * w * width / 2, u.y * (R + r) + rt.y * w * width / 2, u.z * (R + r) + rt.z * w * width / 2);
    }
    for (let i = 0, o = 0; i < n; i++, o += 4) for (let s = 0; s < 4; s++) quad(o + s, o + (s + 1) % 4, o + 4 + (s + 1) % 4, o + 4 + s);   // top, right, bottom, left
    quad(3, 2, 1, 0); quad(n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3);   // the two ends
    const cols = [this.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pos), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8), this.groundBody)];
    const deck = { cols, top, height: u => { const x = Math.asin(clamp(dot(u, f), -1, 1)) * R, w = dot(u, rt) * R; return dot(u, up) > 0 && Math.abs(x) <= length / 2 && Math.abs(w) <= width / 2 ? top : -1e9; } };
    cols.forEach((c, i) => this.ground.set(`deck${this.decks.length}.${i}`, c)); this.decks.push(deck);
    return deck;
  }
  removeDeck(deck) {
    const i = this.decks.indexOf(deck); if (i < 0) return; this.decks.splice(i, 1);
    for (const [k, c] of [...this.ground]) if (deck.cols.includes(c)) { this.ground.delete(k); this.world.removeCollider(c, false); }
  }
  // Keep the ground within reach (m) of a point as something to hit, and give the rest back. A whole mountain tile took 20 to 200 ms (its heights, then the collision library's tree of
  // triangles), and the flight stood still for that long; now it comes in 16 pieces of ~290 m. What lies right below is made at once, of the others `most` per call, the nearest first.
  // patient: the ground workers will bring a tile's heights (putGrid in tiles.js); what is not urgent waits for them.
  stream(x, y, z, reach = 700, most = 4) {
    const r = Math.hypot(x, y, z), ux = x / r, uy = y / r, uz = z / r, want = []; let under = null;   // under: the tiles below the wheels and the wing tips, up to four where tiles meet (the home strip begins at such a place)
    for (const t of tiles) {
      const dot = t.c[0] * ux + t.c[1] * uy + t.c[2] * uz; if (dot < 0.98) { if (this.pieces.has(t.id)) this.drop(t.id); continue; }   // over 2.4 km away
      const off = (tileAngle(t, ux, uy, uz) - t.half * 1.02) * R, have = this.pieces.get(t.id); if (off > reach + 60) { if (have) this.drop(t.id); continue; }
      if (off > reach && !have) continue;
      const g = have?.g || nearGrid(t) || (off < NOW && (this.patient ? this.over(t, ux, uy, uz) && (under ||= this.below(ux, uy, uz)).includes(t) : true) || !this.patient ? (isBaked(t) ? tileMesh(t) : tileGrid(t, tileDetail(t).near)) : null); if (!g) continue;
      const P = have || { g, parts: cut(g), cols: [] }; if (!have) this.pieces.set(t.id, P);
      P.parts.forEach((q, i) => {
        const d = Math.hypot(q.c[0] - x, q.c[1] - y, q.c[2] - z) - q.r; if (P.cols[i]) { if (d > reach + 60) { this.world.removeCollider(P.cols[i], false); this.ground.delete(t.id * 16 + i); P.cols[i] = null; } }
        else if (d < reach) want.push([d, t.id * 16 + i, P, i]);
      });
    }
    want.sort((a, b) => a[0] - b[0]); let made = 0;
    for (const [d, key, P, i] of want) {
      if (d > NOW && made >= most) break; made++; const { pos, idx } = P.parts[i].shape();
      this.ground.set(key, P.cols[i] = this.world.createCollider(RAPIER.ColliderDesc.trimesh(pos, idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8), this.groundBody));
    }
  }
  over(t, x, y, z) { return tileAngle(t, x, y, z) < t.half * 1.42 + 12 / R; }   // may a part of it lie right below?
  below(x, y, z) { const a = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y], l = Math.hypot(...a) / (8 / R), [e, f, g] = a.map(v => v / l), h = [y * g - z * f, z * e - x * g, x * f - y * e], out = []; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) { const p = [x + e * i + h[0] * j, y + f * i + h[1] * j, z + g * i + h[2] * j], m = Math.hypot(...p), t = tileOfDir(p[0] / m, p[1] / m, p[2] / m); if (!out.includes(t)) out.push(t); } return out; }   // within 8 m
  drop(id) { const P = this.pieces.get(id); P.cols.forEach((c, i) => { if (c) { this.world.removeCollider(c, false); this.ground.delete(id * 16 + i); } }); this.pieces.delete(id); }
  step() { this.world.step(); }
}

export class PlaneSim {
  constructor(phys) {
    this.phys = phys;
    this.kind = 'racer'; this.cfg = PLANE; this.surf = SURFACES; this.wingArea = WING_AREA; this.rest = REST_ANGLE; this.tuned = false;
    this.wind = null;                              // jet streams: a function (position, out) → the air's own speed (m/s); null = still air
    this.tow = 0;                                  // drag area of what is towed (m²): the banner of Match Day
    const w = phys.world, I = PLANE.inertia;
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(PLANE.mass, { x: 0, y: 0, z: 0 }, { x: I.x, y: I.y, z: I.z }, { x: 0, y: 0, z: 0, w: 1 })
      .setCcdEnabled(true).setCanSleep(false));
    const add = d => w.createCollider(d.setDensity(0).setFriction(0).setRestitution(0.05)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min), this.body);
    this.hull = add(RAPIER.ColliderDesc.cuboid(3.3, 0.5, 0.55).setTranslation(-0.2, 0.05, 0));
    // The low wing, in two halves tilted up by the dihedral.
    const half = 2.3, wy = -0.42 + half * Math.tan(DIH);
    this.wingL = add(RAPIER.ColliderDesc.cuboid(0.75, 0.09, half).setTranslation(0.25, wy, -half).setRotation(axisQuat(1, 0, 0, DIH)));
    this.wingR = add(RAPIER.ColliderDesc.cuboid(0.75, 0.09, half).setTranslation(0.25, wy, half).setRotation(axisQuat(1, 0, 0, -DIH)));
    this.wheels = [add(RAPIER.ColliderDesc.ball(0.42).setTranslation(0.9, -1.35, 1.45)), add(RAPIER.ColliderDesc.ball(0.42).setTranslation(0.9, -1.35, -1.45))];
    this.tail = add(RAPIER.ColliderDesc.ball(0.15).setTranslation(-3.2, -1.0, 0));
    this.parts = { racer: { hull: this.hull, wingL: this.wingL, wingR: this.wingR, wheels: this.wheels, tail: this.tail } };   // colliders per plane; the jet's are made when it is first flown
    this.throttle = 0; this.pitch = 0; this.roll = 0; this.yaw = 0; this.spool = 0; this.rpm = 450;
    this.ctl = { elev: 0, ail: 0, rud: 0 };       // where the control surfaces are (−1..1), for drawing them
    this.assist = true;                            // helpers for young pilots (wings level, turn help, stall guard)
    this.contact = { wheel: false, tail: false, hull: false, wing: false };
    this.forces = { lift: [0, 0, 0], weight: [0, 0, 0], thrust: [0, 0, 0], drag: [0, 0, 0] };
    this.touchdown = null; this.airTime = this.offWheels = 0; this.braking = false;
    this.rho = 1.225; this.engine = 1; this.alpha = 0; this.wingAlpha = 0; this.beta = 0; this.cl = 0; this.stalled = false; this.thrust = 0; this.bank = 0; this.roll360 = 0;
    this.qbar = 0; this.gLoad = 1; this.holdGamma = 0; this.letGo = 1; this.misfire = 0; this.seed = 12345; this.starving = false;
    // Gear (1 down, 0 up) and flaps (0..1): where they are and where they're asked to go. autoGear: the helper
    // handles the gear until the pilot touches it. brake: the brake key. park: where a stopped plane is held.
    this.gear = 1; this.gearCmd = 1; this.autoGear = true; this.flaps = 0; this.flapCmd = 0; this.flapsBlown = false;
    this.brake = false; this.park = null; this.torque = 0;
    this.ride ??= 0; this.cargo ??= 0; this.thin ??= 1;   // set by a mission (setKind clears them)
    // Engine and fuel. boost: the pilot's boost switch; boosting: whether it is actually on. temp: cylinder heads (°C).
    // wear: 0 fine … 1 seized. negG: time spent below zero g (the float carburettor runs dry).
    this.fuel = 1; this.mass = PLANE.mass; this.boost = false; this.boosting = false; this.temp = 90; this.wear = 0;
    this.negG = 0; this.cut = false; this.seized = false; this.power = 0;
    // The jet engine. lit: the fire burns. n: fan speed (1 = full). push: thrust as a share of full power on the ground.
    // egt: how hot the gas in the pipe is (°C). relight: what came of a try to light it in this step ('ok', 'high', 'slow', 'dry').
    this.lit = false; this.n = 0; this.push = 0; this.egt = 15; this.relight = null; this.relightAsk = false; this.starter = false; this.starveT = 0;
    this.airbrake = 0;                             // the jet's speed brakes: 0 shut … 1 open
    this.chute = 0; this.chuteOut = false; this.landed = false;   // the jet's brake parachute: 0 packed … 1 full of air
    this.aDot = 0; this.elevBase = 0.6;   // the stall guard's memory: how fast the wing angle grows, the stick at the limit
    // Wing tip bend (m, + up) and its speed; the load the wing structure feels (g).
    this.flex = 0; this.flexV = 0; this.wingG = 1; this.nz = 1; this.vPrev = null; this.sit = 1;
    this.update();
  }

  // Rest on the wheels at (s, w) facing along the route, or fly level at alt with speed.
  place(s, { w = 0, alt = 0, speed = 0, ground = false, throttle = 0 } = {}) {
    const d = dirOf(s, w), th = s / R; this.put(d, { x: Math.cos(th), y: -Math.sin(th), z: 0 }, ground ? heightDir(d[0], d[1], d[2]) : alt, { speed, ground, throttle });
  }
  // On its wheels at a place away from home: d and way are unit vectors (the place, the way it faces), top: how high the surface there lies (a deck, see addDeck).
  stand(d, way, top) { this.put(d, { x: way[0], y: way[1], z: way[2] }, top, { ground: true }); }
  put(d, east0, h, { speed = 0, ground = false, throttle = 0 } = {}) {
    const up = { x: d[0], y: d[1], z: d[2] }, alt = h;
    const k = dot(east0, up), e = { x: east0.x - up.x * k, y: east0.y - up.y * k, z: east0.z - up.z * k }, el = Math.hypot(e.x, e.y, e.z);
    const east = { x: e.x / el, y: e.y / el, z: e.z / el }, right = crs(east, up);
    const a = ground ? this.rest : 0, ca = Math.cos(a), sa = Math.sin(a);
    const f = { x: east.x * ca + up.x * sa, y: east.y * ca + up.y * sa, z: east.z * ca + up.z * sa };
    const u = { x: up.x * ca - east.x * sa, y: up.y * ca - east.y * sa, z: up.z * ca - east.z * sa };
    const r = ground ? R + h + this.cfg.gearH + 0.02 : R + h;
    const b = this.body;
    this.phys.stream(up.x * r, up.y * r, up.z * r);
    b.setTranslation({ x: up.x * r, y: up.y * r, z: up.z * r }, true);
    b.setRotation(quatFromBasis(f, u, right), true);
    b.setLinvel({ x: east.x * speed, y: east.y * speed, z: east.z * speed }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.resetForces(true); b.resetTorques(true);
    this.throttle = throttle; this.spool = throttle; this.rpm = 450 + 2300 * throttle; this.misfire = 0;
    if (this.cfg.jet) this.setJet(throttle, ground);
    this.touchdown = null; this.airTime = this.offWheels = ground ? 0 : 1; this.sit = ground ? 1 : 0; this.park = null;
    this.setGear(ground || alt < 40 ? 1 : 0, true); this.autoGear = true; this.flaps = this.flapCmd = 0; this.airbrake = this.chute = 0; this.chuteOut = this.landed = false;
    this.refuel(1);
    this.update(); this.postContacts(true);
  }

  // Fly level from a world position along a world direction (used to resume at a checkpoint).
  placeAt(pos, dir, speed, throttle = 0.6) {
    const r = Math.hypot(pos.x, pos.y, pos.z), up = { x: pos.x / r, y: pos.y / r, z: pos.z / r };
    const k = dot(dir, up); let f = { x: dir.x - up.x * k, y: dir.y - up.y * k, z: dir.z - up.z * k }; const l = Math.hypot(f.x, f.y, f.z);
    f = { x: f.x / l, y: f.y / l, z: f.z / l };
    const b = this.body; this.phys.stream(pos.x, pos.y, pos.z);
    b.setTranslation(pos, true); b.setRotation(quatFromBasis(f, up, crs(f, up)), true);
    b.setLinvel({ x: f.x * speed, y: f.y * speed, z: f.z * speed }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.throttle = this.spool = throttle; this.rpm = 450 + 2300 * throttle; this.touchdown = null; this.airTime = this.offWheels = 1; this.sit = 0; this.misfire = 0;
    if (this.cfg.jet) this.setJet(throttle, false);
    this.setGear(0, true); this.autoGear = true; this.flaps = this.flapCmd = 0; this.airbrake = this.chute = 0; this.chuteOut = this.landed = false; this.park = null;
    this.refuel(Math.max(this.fuel, 0.6));
    this.update(); this.postContacts(true);
  }

  // Fill the tank (0..1) and give the engine a fresh start.
  refuel(f = 1) {
    this.fuel = f; this.temp = 90; this.wear = 0; this.seized = false; this.cut = false; this.negG = 0; this.boosting = false; this.boostLock = false;
    this.flex = 0; this.flexV = 0; this.vPrev = null; this.setMass();
  }
  // Mass follows the fuel left: `mass` is with half a tank.
  setMass() {
    const m = this.cfg.mass + this.cfg.fuelKg * (this.fuel - 0.5) + (this.cargo || 0), I = this.cfg.inertia;
    if (Math.abs(m - this.mass) < 0.5 && this._massSet) return;
    this.mass = m; this._massSet = true;
    this.body.setAdditionalMassProperties(m, { x: 0, y: 0, z: 0 }, { x: I.x, y: I.y, z: I.z }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  // Gear up (0) or down (1). now: jump there (used when placing the plane). The wheels only work when locked down.
  setGear(down, now = false) {
    this.gearCmd = down ? 1 : 0;
    if (now) this.gear = this.gearCmd;
    this.lockWheels(this.gear > 0.85);
  }
  lockWheels(on) { for (const w of this.wheels) w.setEnabled(on); if (this.cfg.jet) this.tail.setEnabled(on); }   // the jet's "tail" is its nose wheel
  // The pilot's gear switch. On the ground a squat switch keeps the wheels down.
  toggleGear() {
    if (this.contact.wheel || this.contact.tail) return false;
    this.autoGear = false; this.setGear(!this.gearCmd); return true;
  }
  // Flaps: up, half, full, then back up.
  cycleFlaps() { this.flapCmd = this.flapCmd >= 0.99 ? 0 : this.flapCmd + 0.5; return this.flapCmd; }

  update() {
    const b = this.body, p = b.translation(), v = b.linvel(), q = b.rotation(), om = b.angvel();
    const r = Math.hypot(p.x, p.y, p.z);
    this.p = p; this.v = v; this.q = q; this.om = om; this.r = r;
    this.up = { x: p.x / r, y: p.y / r, z: p.z / r };
    this.fwd = rot(q, { x: 1, y: 0, z: 0 }); this.bup = rot(q, { x: 0, y: 1, z: 0 }); this.right = rot(q, { x: 0, y: 0, z: 1 });
    this.s = sOfDir(p.x, p.y, p.z); this.w = wOfDir(p.x, p.y, p.z);
    this.ground = heightDir(this.up.x, this.up.y, this.up.z);
    for (const d of this.phys.decks) this.ground = Math.max(this.ground, d.height(this.up));
    this.alt = r - R; this.agl = r - R - this.ground - this.cfg.gearH;
    this.speed = Math.hypot(v.x, v.y, v.z);
    this.vRad = dot(v, this.up);
    this.pitchDeg = Math.asin(clamp(dot(this.fwd, this.up), -1, 1)) / D2R;
    this.bank = Math.asin(clamp(dot(this.right, this.up), -1, 1)) / D2R;   // + = right wing up (banked left)
    // The same, all the way round: 0 upright, ±180 upside down.
    this.roll360 = Math.atan2(dot(this.right, this.up), dot(this.bup, this.up)) / D2R;
    // Heading along the route: + means pointing east, as a compass angle from the route direction.
    const th = this.s / R, east = { x: Math.cos(th), y: -Math.sin(th), z: 0 };
    this.vEast = dot(v, east);
  }

  rand() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  // Fly another plane: 'racer' or 'jet'. tune: numbers to change for this flight (Mission 2's bigger tank); the next
  // setKind puts them back. Call it before place() or placeAt().
  setKind(kind = 'racer', tune = null) {
    if (!KINDS[kind]) kind = 'racer';
    this.wind = null; this.tow = 0; this.cargo = 0; this.thin = 1; this.ride = 0;   // cargo: kilos on board · thin: how dense the air is beside the usual (hot air is thinner) · ride: how fast the air itself goes up here (m/s): the helper lets it take her along
    if (kind === this.kind && !tune && !this.tuned) return;
    const K = KINDS[kind], old = this.parts[this.kind];
    if (kind !== this.kind) {
      this.parts[kind] ||= this.jetParts();
      for (const c of [old.hull, old.hull2, old.wingL, old.wingR, old.tail, ...old.wheels]) c?.setEnabled(false);
      const n = this.parts[kind]; for (const c of [n.hull, n.hull2, n.wingL, n.wingR, n.tail, ...n.wheels]) c?.setEnabled(true);
      this.hull2 = null; Object.assign(this, n);
    }
    this.kind = kind; this.cfg = tune ? { ...K.cfg, ...tune } : K.cfg; this.tuned = !!tune; this.surf = K.surf; this.wingArea = K.area; this.rest = K.rest;
    this.spool = 0; this.power = 0; this.torque = 0; this.starving = false; this.misfire = 0; this.lit = false; this.n = 0; this.push = 0; this.relight = null; this.relightAsk = false;
    this.elevBase = 0.6; this.aDot = 0; this.waPrev = undefined; this._massSet = false;
    if (!this.cfg.jet) this.lockWheels(this.gear > 0.85);
    this.refuel(1); this.update();
  }
  // The jet's shape for the physics: fuselage in two pieces (so the tail can come down on landing without scraping),
  // swept wings, two main wheels behind the centre of mass and a nose wheel.
  jetParts() {
    const add = d => this.phys.world.createCollider(d.setDensity(0).setFriction(0).setRestitution(0.02).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min), this.body);
    const sweep = 33 * D2R, w = z => add(RAPIER.ColliderDesc.cuboid(0.75, 0.07, 2.35).setTranslation(-0.95, 0.26, z * 2.75).setRotation(axisQuat(0, 1, 0, z * sweep)));
    return {
      hull: add(RAPIER.ColliderDesc.cuboid(3.1, 0.68, 0.55).setTranslation(1.9, 0, 0)), hull2: add(RAPIER.ColliderDesc.cuboid(2.0, 0.48, 0.42).setTranslation(-3.0, 0.02, 0)),
      wingL: w(-1), wingR: w(1),
      wheels: [add(RAPIER.ColliderDesc.ball(0.34).setTranslation(-0.55, -1.21, 1.35)), add(RAPIER.ColliderDesc.ball(0.34).setTranslation(-0.55, -1.21, -1.35))],
      tail: add(RAPIER.ColliderDesc.ball(0.27).setTranslation(3.1, -1.28, 0)),
    };
  }
  // The jet engine running at a lever setting, or cold on the ground with the electric starter turning the fan.
  setJet(throttle, cold) {
    const C = this.cfg; this.spool = 0; this.relight = null; this.relightAsk = false; this.starveT = 0;
    this.lit = !cold; this.starter = cold; this.n = cold ? 0.06 : C.idle + (1 - C.idle) * throttle; this.egt = cold ? 15 : 450 + 380 * throttle; this.push = 0;
  }
  // Ask for a spark: the engine answers in the next step (see `relight`). Only a jet whose fire is out listens.
  askRelight() { if (this.cfg.jet && !this.lit && !this.starter) this.relightAsk = true; }

  // A turbojet: a fan, a fire and a turbine on one heavy shaft. The fire heats the air the fan takes in, the turbine turns
  // the fan with it, and what is left is push. The shaft needs 3 to 4 seconds from idle to full. With less air there is
  // less push, and above 650 m too little to burn: the fire goes out. The wind then keeps the fan turning slowly.
  // Returns the thrust in newtons.
  turbine(h, rho, V) {
    const C = this.cfg, air = rho / 1.225, idle = C.idle;
    this.relight = null; this.spool = 0;   // spool belongs to the propeller (its smoke, its sound)
    if (this.relightAsk) {
      this.relightAsk = false;
      this.relight = this.fuel <= 0 ? 'dry' : rho < AIR_CATCH ? 'high' : V < C.millV ? 'slow' : 'ok';
      if (this.relight === 'ok') { this.lit = true; this.starveT = 0; this.egt = Math.max(this.egt, 620); }
    }
    if (this.starter) { this.n += h * 0.14; if (this.n > 0.3) { this.starter = false; this.lit = true; } }
    if (this.lit) {
      this.starveT = rho < AIR_OUT ? this.starveT + h : 0;
      if (this.starveT > 0.15 || this.fuel <= 0) { this.lit = false; this.starveT = 0; }
    }
    const want = this.lit ? idle + (1 - idle) * this.throttle : 0, up = C.spin[0] + C.spin[1] * clamp((this.n - idle) / (1 - idle), 0, 1);
    if (this.lit) this.n += clamp((want - this.n) * 2.6, -C.slow, up) * h;
    else if (!this.starter) this.n += (Math.min(0.42, V / 300) - this.n) * 0.24 * h;   // running down; the wind keeps it turning
    this.engine = air ** C.lapse;
    this.push = this.lit ? this.n ** C.curve * this.engine * (1 - C.ram * Math.min(V, 200)) : 0;
    this.power = this.push;
    if (this.lit) this.fuel = Math.max(0, this.fuel - h * C.burn * ((C.sip ?? 0.1) + 0.9 * this.push));
    if ((this._massT = (this._massT || 0) + h) > 0.5) { this._massT = 0; this.setMass(); }
    // The gas gets hottest while the lever is ahead of the fan: plenty of fuel, not enough air yet.
    const hot = this.lit ? 450 + 380 * this.n + 260 * clamp(want - this.n, 0, 0.5) + 60 * (1 - air) : 15;
    this.egt += (hot - this.egt) * Math.min(1, h * (this.lit ? 2.2 : 0.35));
    return C.Tstatic * this.push;
  }

  // The jet's pitch helper: the same promises as the racer's (hands off it flies level, turns hold their height, it won't
  // stall and won't pull past gMax), over a far wider range of speeds. The stick asks for load: all the way back is as much
  // as the wing or the limit allows, all the way forward is a gentle push.
  byLoad(h, gamma, bank, steep, rolling, q, V, rho, g, ob) {
    const C = this.cfg, cb = Math.cos(bank * D2R), pull = this.pitch;
    // A fast plane is lighter: going round the Earth carries part of its weight (more flying east, with the Earth's turn).
    const F = this._fa, level = Math.max(0.1, 1 - V * V / (this.r * g) - (F[0] * this.up.x + F[1] * this.up.y + F[2] * this.up.z) / g);
    const most = q * this.wingArea * this.surf[0].slope * (C.alphaMax + 2.5 + this.flaps * C.flap * (C.slot - 0.44)) / (this.mass * g), top = Math.min(C.gMax, most);
    if (Math.abs(pull) > 0.12 || steep > 45) this.holdGamma = clamp(gamma, -15, 15);
    else if (!rolling) this.holdGamma *= Math.exp(-h / 3);
    const turn = Math.min(1 / Math.max(cb, 0.3), 2.2), ab = Math.abs(bank);
    let n = level * (turn + (cb - turn) * smooth(62, 105, ab));
    if (rolling) n = Math.max(n, 0);
    // Without engine the helper glides nose-down (about 9°, less near the ground), so the speed stays and the fan keeps turning.
    // Wheels down, throttle back, close to the ground: let go and it lands by itself, down at 3 m/s and slower and slower as the
    // ground comes near. Even a pushed stick can't slam it onto the strip: the lower, the slower it may sink.
    const low = Math.max(this.over, 0), landing = low < 60 && this.gear > 0.85 && this.throttle < 0.35 && V > 25 && V < 80 && ab < 40, sink = v => -Math.asin(clamp(v / V, 0, 0.5)) / D2R;
    const path = landing ? sink(Math.min(0.6 + 0.4 * low, 3.4)) : this.lit ? this.holdGamma : Math.min(this.holdGamma, -3 - 6 * smooth(40, 220, this.agl));
    if (Math.abs(pull) <= 0.12) n += clamp((path - gamma) * D2R * V / (g * (landing ? 1.3 : 2.2)), -1, 1.4) * (1 - smooth(35, 75, steep)) * Math.max(cb, 0);
    if (Math.abs(pull) <= 0.12 && cb > 0) n = Math.max(n, 0.05);   // letting go never throws anyone out of the seat
    n = Math.min(n, (landing ? 0.9 : 0.6) * top);                              // too slow or too high to hold level: let the nose follow the path
    n += pull >= 0 ? pull * (top - n) : pull * (n + 1.4);
    if (landing) n = Math.max(n, Math.min(level * turn + clamp((sink(1.6 + 0.3 * low) - gamma) * D2R * V / (g * 0.7), -0.45, 1.2), 0.9 * top));
    const e = this.elevatorFor(n, level * cb, q, V, rho, g);
    return e.elev - (ob.z - e.om) * 0.22;
  }

  // The jet's helper thinks in loads. How much elevator (−1..1) does it take to carry n times the plane's weight at this
  // speed and height? Worked out from the wing and the tail themselves, so it is right at any speed, high or low.
  elevatorFor(n, nLevel, q, V, rho, g) {
    q = Math.max(q, 15); rho = Math.max(rho, 1e-3);   // above the air: nothing to push on, but no dividing by zero either
    const C = this.cfg, tl = this.surf[4], sw = this.surf[0].slope, fl = this.flaps * C.flap; let area = 0, flapped = 0;
    for (const s of this.surf) if (s.wing) { area += s.area; if (!s.ctl) flapped += s.area; }
    const shift = fl * flapped / area, om = clamp((n - nLevel) * g / V, -1, 1) - V / this.r * Math.sign(nLevel); let a = 0, clT = 0;   // om: how fast the nose turns; even level flight dips it, following the round Earth
    for (let k = 0; k < 2; k++) {   // twice: the second time knowing how much the tail itself carries
      a = clamp((n * this.mass * g / q - tl.area * clT) / (area * sw) - 2.5 - shift, -11, C.alphaMax - fl * (1 - C.slot));   // the wing angle for that load
      let mw = 0.1; for (const s of this.surf) if (s.wing) mw += s.area * (s.at.x * sw * (a + 2.5 + (s.ctl ? 0 : fl)) - (0.05 + (s.ctl ? 0 : 0.035 * this.flaps)) * C.chord);
      clT = (om * (rho * V * C.damp[4] + C.damp[5]) / q - mw) / (tl.area * tl.at.x);
    }
    const flow = a - C.inc + tl.inc - 0.35 * (a + 2.5) - om * tl.at.x / V / D2R;
    return { elev: -(clT / tl.slope - 2.5 - flow) / (C.elevator * this.feel), om };
  }

  // The piston engine and its propeller. Returns the thrust in newtons.
  piston(h, rho, V, onGround) {
    const C = this.cfg;
    // Engine and propeller. Power follows the air; thrust is power over speed, up to the static pull.
    // Boost works at full throttle only. The helper switches it off before the engine gets too hot.
    if (this.boosting && this.assist && this.temp > C.tempHot) this.boostLock = true;
    if (this.boostLock && this.temp < C.tempHot - 25) this.boostLock = false;
    this.boosting = this.boost && this.throttle > 0.97 && this.fuel > 0 && !this.seized && !(this.assist && this.boostLock);
    const breath = this.boosting ? Math.min(1.225, rho * C.boostAir) : rho;   // the supercharger squeezes in more air
    this.engine = pistonFactor(breath) * (1 - 0.7 * this.wear);
    this.starving = breath / 1.225 < STARVE && this.throttle > 0.05;
    // In thin air the mixture is wrong and the engine misfires: short gaps in power, more often the higher you go.
    if (this.misfire > 0) this.misfire -= h;
    else if (this.starving && this.rand() < h * 6 * (1 - breath / 1.225 / STARVE + 0.15)) this.misfire = 0.08 + this.rand() * 0.22;
    // Hot and worn, it starts to miss as well.
    else if (this.wear > 0.3 && this.rand() < h * 4 * this.wear) this.misfire = 0.1 + this.rand() * 0.2;
    // Below zero g the fuel in the float carburettor lifts away from the jet: the engine cuts out until g comes back.
    this.negG = this.gLoad < -0.05 && !onGround ? this.negG + h : Math.max(0, this.negG - h * 2);
    this.cut = this.negG > 0.25;
    const fuelOk = this.fuel > 0 && !this.seized && !this.cut;
    const firing = !fuelOk ? 0 : this.misfire > 0 ? 0.25 : 1;
    this.spool += (this.throttle * this.engine * firing - this.spool) * Math.min(1, h * (firing ? 2.6 : 1.2));
    const boostK = this.boosting ? C.boostPower : 1;
    this.power = this.spool * boostK;   // share of rated power being made
    // Fuel burns with the power made (plus a trickle at idle); boost runs rich and burns much more.
    if (fuelOk) this.fuel = Math.max(0, this.fuel - h * (C.burn * this.power * (this.boosting ? C.boostBurn : 1) + 0.0002));
    if ((this._massT = (this._massT || 0) + h) > 0.5) { this._massT = 0; this.setMass(); }
    // Heat: made by the power, carried away by the air through the cowl (the propeller blows some through on the
    // ground; thin air carries less away). Past the red line the engine wears; worn out, it seizes.
    const cool = (0.18 + 0.006 * (V + 14 * this.spool)) * (0.35 + 0.65 * rho / 1.225);
    const heatIn = C.heat * this.power * (this.boosting ? C.boostHeat : 1);
    this.temp += (heatIn - cool * (this.temp - 15)) / C.heatCap * h;
    if (this.temp > C.tempRed) this.wear = Math.min(1, this.wear + (this.temp - C.tempRed) / 30 * 0.08 * h);
    if (this.wear >= 1 && !this.seized) { this.seized = true; this.boosting = false; }
    const T = this.spool * Math.min(C.Tstatic * boostK, C.eta * C.power * boostK / Math.max(V, 1));
    // A dead engine still windmills in the airflow; a seized one stops.
    const rpmWant = this.seized ? 0 : (fuelOk || V > 15 ? 450 * (fuelOk ? 1 : 0.6) : 0) + 2300 * this.spool + V * 6 * (this.seized ? 0 : 1);
    this.rpm += (rpmWant - this.rpm) * Math.min(1, h * 3);
    return T;
  }

  throughAir() { const w = this.wind(this.p, this._w || (this._w = { x: 0, y: 0, z: 0 })); return { x: this.v.x - w.x, y: this.v.y - w.y, z: this.v.z - w.z }; }

  preStep(h) {
    this.update();
    const C = this.cfg, va = this.wind ? this.throughAir() : this.v;   // the plane's speed through the air (jet streams move the air itself)
    const m = this.mass, V = this.airV = this.wind ? Math.hypot(va.x, va.y, va.z) : this.speed, f = this.fwd, u = this.bup, rt = this.right, up = this.up;
    const rho = airDensity(this.alt) * (this.thin || 1), g = G0 * (R / this.r) ** 2;
    const F = { x: -up.x * g * m, y: -up.y * g * m, z: -up.z * g * m };
    // The world spins with the Earth: Coriolis and centrifugal forces, plus the Moon's pull and the Sun's tide.
    const fa = frameAccel(this.p, this.v, undefined, this._fa || (this._fa = [0, 0, 0]));
    F.x += fa[0] * m; F.y += fa[1] * m; F.z += fa[2] * m;
    this.forces.weight = [F.x, F.y, F.z];
    const onGround = this.contact.wheel, air = !onGround && !this.contact.tail;
    // Leaving the ground is not a switch: `sit` (1 on the wheels … 0 flying) goes down over 0.45 s, and with it everything that only belongs on the ground hands over to what only works in the air.
    // Switched from one step to the next, the ailerons, the helpers and the propeller's swing all jumped at the same moment, and she lurched as she took off.
    this.sit = clamp(this.sit + (onGround ? h / 0.1 : -h / 0.45), 0, 1); const aloft = 1 - this.sit * this.sit * (3 - 2 * this.sit);
    // Rapier's guard against flying through thin things stops a body where it first touches something. Rolling wheels touch the ground all the time, so it held the jet back by up to 0.3 m in single steps (15 m on one take-off run):
    // she trembled along the runway. On the wheels, and just before they touch, it is off.
    this.phys.world.integrationParameters.maxCcdSubsteps = onGround || this.contact.tail || (this.gear > 0.85 && this.agl < 2.5 && this.vRad > -7) ? 0 : 1;

    const T = C.jet ? this.turbine(h, rho, V) : this.piston(h, rho, V, onGround);
    add3(F, f, T);
    this.forces.thrust = [f.x * T, f.y * T, f.z * T];
    // The engine turns the propeller clockwise (seen from the cockpit), so the airframe is twisted the other way.
    const Om = Math.max(this.rpm, 300) * Math.PI / 30;
    this.torque = C.jet ? 0 : this.power * C.power / Math.max(Om, C.rpmMax * Math.PI / 30 * 0.55);

    // Body-frame velocity and turn rate.
    const vb = { x: dot(va, f), y: dot(va, u), z: dot(va, rt) };
    const ob = { x: dot(this.om, f), y: dot(this.om, u), z: dot(this.om, rt) };
    const alpha = V > 0.3 ? Math.atan2(-vb.y, vb.x) : 0, beta = V > 0.3 ? Math.atan2(vb.z, Math.hypot(vb.x, vb.y)) : 0;
    const qbar = 0.5 * rho * V * V;
    this.alpha = alpha / D2R; this.beta = beta / D2R; this.qbar = qbar; this.thrust = T; this.rho = rho;
    this.rollRate = ob.x / D2R;   // degrees per second, + = rolling right
    this.feel = C.qFeel ? 1 / Math.max(1, qbar / C.qFeel) : 1;

    // ---- Gear and flaps ----
    if (onGround || this.contact.tail) { if (!this.gearCmd) this.gearCmd = 1; }   // squat switch
    else if (this.assist && this.autoGear) {
      // The helper tucks the wheels away after take-off and drops them for landing (low, slow, descending, throttle back),
      // and always before the ground gets close.
      if (this.gearCmd && this.agl > 12 && this.vRad > 0.5 && V > C.upV && this.throttle > 0.4) this.gearCmd = 0;
      else if (!this.gearCmd && V < C.lowV && ((this.agl < C.downAgl && this.vRad < -0.3 && V < C.downV && this.throttle < 0.45) || this.agl < C.lowAgl
        || (this.vRad < -0.5 && this.agl < -this.vRad * (C.gearTime + 2)))) this.gearCmd = 1;
    }
    this.gear = clamp(this.gear + clamp(this.gearCmd - this.gear, -h / C.gearTime, h / C.gearTime), 0, 1);
    const locked = this.gear > 0.85;
    if (this.wheels[0].isEnabled() !== locked) this.lockWheels(locked);
    this.flapsBlown = this.flapCmd > 0 && V > C.flapMax;    // too fast: the air pushes them back up
    // Speed brakes (jet): the brake key opens them in the air, and with helpers on so does closing the throttle.
    if (C.jet) this.airbrake += clamp((air && (this.brake || (this.assist && this.lit && this.throttle < 0.02 && (V > 48 || this.gear < 0.85))) ? 1 : 0) - this.airbrake, -h / 0.6, h / 0.9);
    const flapWant = this.flapsBlown ? 0 : this.flapCmd;
    this.flaps += clamp(flapWant - this.flaps, -h / 2.5, h / 2.5);

    // ---- The pilot's stick, plus the helpers ----
    let elev = this.pitch, ail = this.roll * aloft, rud = this.yaw;
    if (this.assist && air && V > 8) {
      const bankAll = this.roll360, steep = Math.abs(this.pitchDeg);
      // Let go of the stick and the wings come level again, even from upside down (not while you pull a loop).
      // It eases in over half a second, so small stick movements still bank the plane.
      if (!C.jet) ail += Math.min(this.torque / (17.6 * Math.max(qbar, 1)), 0.25) * aloft;   // a little aileron against the engine's twist, more of it the slower she flies: or she leans over right after the take-off
      this.letGo = Math.abs(this.roll) < 0.015 ? Math.min(1, this.letGo + h * 2) : 0;
      if (this.letGo > 0 && (Math.abs(this.pitch) < 0.35 || this.agl < 40 && Math.abs(bankAll) < 90) && steep < 70) {   // low over the ground also with the stick pulled right back: that is a take-off, not a loop
        const upside = Math.abs(bankAll) > 90;   // upside down: roll back harder, and push a little to hold the nose up
        ail += (clamp(bankAll / 40, -1, 1) * (upside ? 0.9 : 0.55) * (1 - steep / 70) - ob.x * 0.25) * this.letGo;
      }
      // Let go of the stick and the climb or dive eases back to level flight instead of bobbing up and down.
      // While rolling, the path the roll started on is kept (and eased to level afterwards).
      const gamma = Math.asin(clamp((this.vRad - this.ride) / V, -1, 1)) / D2R, rolling = Math.abs(this.roll) > 0.3;
      if (C.jet) elev = this.byLoad(h, gamma, bankAll, steep, rolling, qbar, V, rho, g, ob);
      else {
      const ab = Math.abs(bankAll), cb = Math.cos(bankAll * D2R), hands = 1 - 0.7 * smooth(0.12, 0.5, Math.abs(this.pitch));
      if (Math.abs(this.pitch) > 0.12 || steep > 45) this.holdGamma = clamp(gamma, -15, 15);
      else {
        if (!rolling) this.holdGamma *= Math.exp(-h / 3);
        // Path hold, turned with the wings: upside down the same correction is a push.
        if (ab < 70 || rolling) elev += clamp((this.holdGamma - gamma) * 0.045, -0.35, 0.35) * (1 - steep / 45) * (rolling ? Math.max(cb, 0) : 1);
      }
      // The load the wings should carry, fed forward (elevator per g falls with the square of speed): a little over
      // 1 g in a gentle bank so the turn doesn't sink; in a steep bank only the share of 1 g that points up. Hands off
      // upside down, that is a push (it holds the line until the wings come level). While rolling it stops at zero g:
      // a fast roll is flown unloaded, because rolling at a negative wing angle turns that angle into sideslip.
      if (steep < 60) {
        const turnG = Math.min(1 / Math.max(cb, 0.3), 2.2);   // a level turn: 2 g at 60° of bank
        let nWant = turnG + (cb - turnG) * smooth(62, 105, ab);
        if (rolling) nWant = Math.max(nWant, 0);
        elev += clamp((nWant - 1) * 0.2 * (55 / V) ** 2, -0.55, 0.4) * hands * (1 - steep / 60);
      }
      }
      // Smooth out the bobbing, and keep the tail behind the nose (a turn coordinator: rudder against sideslip and the
      // aileron's adverse yaw; a yaw damper only when not rolling, or it would fight the roll).
      elev = this.pitch + (elev - this.pitch) * aloft; if (!C.jet) elev -= ob.z * 0.18;
      rud += clamp(this.beta / 6, -0.6, 0.6) + ob.y * (rolling ? 0.05 : 0.3) + ail * 0.12;
    }
    // On the ground left/right steers the tail wheel; the ailerons stay still so they can't tip a wing into the grass.
    if (onGround) ail = 0;
    // The racer: with the stick pulled right back she would jump off nose high, stall at once and tip over. The helper takes the nose up to about 11° and holds it there until she flies, and not before she is fast enough to.
    if (!C.jet && this.assist && this.sit > 0 && V > 12) elev += (Math.min(elev, clamp((5 + 6 * smooth(21, 26, V) - this.pitchDeg) * 0.16 - ob.z * 1.2, -1, 1)) - elev) * (1 - aloft);
    // The jet's tail pipe hangs low behind the wheels: on the runway the helper lifts the nose to about 9° and no further.
    // After landing it puts the nose wheel down as well and keeps it there, so the jet doesn't hop.
    if (C.jet && this.assist && this.sit > 0) { elev += (Math.min(elev, clamp((9 - this.pitchDeg) * 0.14 - ob.z * 1.1, -1, 1)) - elev) * (1 - aloft); if (!air && this.landed && this.throttle < 0.35) elev = Math.min(elev, clamp(-this.pitchDeg * 0.2 - ob.z * 1.6, -1, 1)); }
    // Close to the ground the helper lets the jet bank only a little, so that no wing tip digs in.
    if (C.jet && this.assist && air && this.gear > 0.85 && this.agl < 8) { const over = Math.abs(this.roll360) - 5 - 7 * Math.max(this.agl, 0); if (over > 0) ail = Math.sign(this.roll360) * Math.min(over * 0.09, 1) - ob.x * 0.3; }
    elev = clamp(elev, -1, 1); ail = clamp(ail, -1, 1); rud = clamp(rud, -1, 1);
    // Stall guard and g limit: pulling back won't take the wing past alphaMax, nor (at high speed) the airframe past
    // 6.5 g; pushing still works. The g limit becomes an angle limit too (g grows with the wing's angle above its
    // zero-lift angle). The stick gets a ceiling: a learned base (the elevator that sits at the limit), plus a gentle
    // share of the room left, minus how fast the angle is still growing, so it settles on the limit instead of pumping.
    const wa = this.alpha + C.inc;   // the wing sits a little nose-up on the airframe
    this.aDot += ((wa - (this.waPrev ?? wa)) / h - this.aDot) * Math.min(1, h * 20); this.waPrev = wa;
    if (this.assist && air && V > 8 && !C.jet) {
      const aLim = Math.min(C.alphaMax, this.gLoad > 1.2 && wa > 0 ? (wa + 2.5) * C.gMax / this.gLoad - 2.5 : 99);
      const room = aLim - wa, ceil = this.elevBase + room / 8 - this.aDot * 0.025;
      if (elev >= ceil) { elev += (ceil - elev) * aloft; this.elevBase = clamp(this.elevBase + room * 0.08 * h, 0.15, 1.1); }
      else this.elevBase += (0.6 - this.elevBase) * Math.min(1, h * 0.5);
    }
    // The surfaces move at a finite speed.
    const ease = (cur, want, rate) => cur + clamp(want - cur, -rate * h, rate * h);
    this.ctl.elev = ease(this.ctl.elev, elev, 6); this.ctl.ail = ease(this.ctl.ail, ail, 7); this.ctl.rud = ease(this.ctl.rud, rud, 6);

    // ---- Aerodynamics, one surface at a time ----
    const lift = { x: 0, y: 0, z: 0 }, drag = { x: 0, y: 0, z: 0 }, M = { x: 0, y: 0, z: 0 };   // body frame
    const washQ = 0.5 * T / C.propArea;      // extra dynamic pressure in the propeller's wash
    // Ground effect: near the ground the wingtip vortices are squashed, so induced drag drops (a little float on landing).
    const hb = Math.max(0.2, this.agl + 1.2) / C.span, ge = (16 * hb) ** 2 / (1 + (16 * hb) ** 2);
    let wingA = 0, wingCl = 0, stalledL = false, stalledR = false;
    for (const s of this.surf) {
      // Air speed at the surface: the plane's motion plus the turning of the airframe (ω × r).
      const vs = add3({ ...vb }, crs(ob, s.at));
      const vn = dot(vs, s.n), vx = vs.x, vsp = Math.hypot(vx, vn);
      if (vsp < 0.5) continue;
      let a = Math.atan2(-vn, vx) / D2R + s.inc;
      if (s.tail) a -= 0.35 * (wingA + 2.5);   // downwash from the wing behind it
      let d = 0;
      if (s.ctl === 'elev') d = -this.ctl.elev * C.elevator * this.feel;   // stick back: the tail pushes down, the nose comes up
      else if (s.ctl === 'rud') d = -this.ctl.rud * C.rudder * this.feel;
      // At high speed the air twists the flexible wing against the aileron, so it does less (aileron fade).
      else if (s.ctl) d = -s.ctl * this.ctl.ail * C.aileron * (C.jet ? 1 / Math.max(1, V / C.rollV) : 1 - 0.3 * clamp(qbar / 3200, 0, 1));
      else if (s.wing) d = this.flaps * C.flap;   // the flaps sit on the inner panels
      const aa = a + d;
      // The jet's slotted flaps bend the wing: most of their lift comes on top, and the stall waits.
      const slot = C.jet && s.wing && !s.ctl ? d * C.slot : 0;
      const cl = s.sym ? liftCoef(aa - 2.5, s.slope) : liftCoef(aa - slot, s.slope) + s.slope * slot;
      const stall = Math.abs(aa - slot + (s.sym ? 0 : 2.5)) > STALL + 2.5;
      const cd = s.cd0 + cl * cl * s.k * (s.wing ? 0.45 + 0.55 * ge : 1) + (stall ? 1.0 : 0.15) * Math.sin(aa * D2R) ** 2
        + (s.wing && !s.ctl ? this.flaps * C.flapCd : 0);
      const qs = 0.5 * rho * (vx * vx + vn * vn) + rho / 1.225 * washQ * s.wash;
      // Lift is square to the airflow in the surface's own plane; drag is along the airflow.
      const vh = { x: vx / vsp, y: vn * s.n.y / vsp, z: vn * s.n.z / vsp };
      const ld = crs(s.span, vh), L = qs * s.area * cl, D = qs * s.area * cd;
      const Fs = { x: ld.x * L - vh.x * D, y: ld.y * L - vh.y * D, z: ld.z * L - vh.z * D };
      add3(lift, ld, L); add3(drag, vh, -D);
      add3(M, crs(s.at, Fs));
      if (s.wing) {
        wingA += a / 4; wingCl += cl * s.area / this.wingArea;
        if (stall) { if (s.at.z < 0) stalledL = true; else stalledR = true; }
        // The wing pitches the nose down a little because of its camber.
        M.z += -(0.05 + (s.ctl ? 0 : 0.035 * this.flaps)) * qs * s.area * C.chord;
      }
    }
    // Fuselage, gear and struts: drag along the airflow, plus a sideways push when the air comes from the side.
    if (V > 0.3) {
      const vh = { x: vb.x / V, y: vb.y / V, z: vb.z / V };
      const Dp = C.jet ? qbar * (C.f / (1 - C.gearF) * (1 - C.gearF * (1 - this.gear)) * (1 + clamp((V - C.soundV) / C.soundW, 0, 4) ** 2) + (this.lit ? 0 : C.deadDrag) + C.airbrake * this.airbrake)
        : qbar * (C.f * (1 - C.gearF * (1 - this.gear)) + C.idleDrag * (1 - this.spool) + (this.tow || 0));   // an idling propeller drags like an air brake; tow: a banner behind (m²)
      add3(drag, vh, -Dp);
      // The jet's brake parachute: out once the wheels are down and the throttle is shut, dropped when the jet has slowed down.
      if (C.chute) {
        if (!this.chuteOut && onGround && this.landed && this.throttle < 0.05 && V > 14) this.chuteOut = true;
        else if (this.chuteOut && (V < 3 || this.throttle > 0.3 || this.agl > 4)) { this.chuteOut = false; this.landed = false; }
        this.chute += clamp((this.chuteOut ? 1 : 0) - this.chute, -h / 0.3, h / 0.7);
        if (this.chute > 0) add3(drag, vh, -qbar * C.chute * this.chute);
      }
      const side = -qbar * C.side * Math.sin(beta) * Math.abs(Math.cos(beta));
      drag.z += side;
    }
    // Rotational air damping of the whole airframe (fuselage and wing tips beyond the panel centres).
    M.x -= ob.x * (rho * V * C.damp[0] + C.damp[1]); M.y -= ob.y * (rho * V * C.damp[2] + C.damp[3]); M.z -= ob.z * (rho * V * C.damp[4] + C.damp[5]);
    // The propeller: torque reaction rolls the plane left; the corkscrew slipstream hits the fin and the down-going
    // blade bites harder when the nose is high (P-factor): both swing the nose left, most at full power and low speed.
    // The spinning propeller is a gyroscope: pitching makes it yaw and yawing makes it pitch.
    if (!C.jet) {
    const swing = T * (0.028 + 0.0025 * clamp(this.alpha, 0, 15)) * (1 - clamp(V / 70, 0, 0.7));
    M.x -= this.torque * (this.assist ? aloft : 1); M.y += this.assist ? swing * aloft : swing;   // the helper keeps straight on the take-off run, and the wheels carry the engine's twist: in the air both come back little by little
    const H = C.propI * Om;
    M.y -= H * ob.z; M.z += H * ob.y;
    }
    this.wingAlpha = wingA; this.cl = wingCl; this.stalled = V > 3 && (stalledL || stalledR) && !onGround;

    const toWorld = v => ({ x: f.x * v.x + u.x * v.y + rt.x * v.z, y: f.y * v.x + u.y * v.y + rt.y * v.z, z: f.z * v.x + u.z * v.y + rt.z * v.z });
    const Lw = toWorld(lift), Dw = toWorld(drag);
    add3(F, Lw); add3(F, Dw);
    this.forces.lift = [Lw.x, Lw.y, Lw.z]; this.forces.drag = [Dw.x, Dw.y, Dw.z];
    this.gLoad = dot(lift, { x: 0, y: 1, z: 0 }) / (m * g);
    // Wing bending. The wing is pushed up by its lift and pulled down by its own weight times the load the whole
    // airframe feels (nz, which includes bumps from the wheels). The tip springs toward that bend and wobbles a little.
    if (this.vPrev) {
      const a = { x: (this.v.x - this.vPrev.x) / h, y: (this.v.y - this.vPrev.y) / h, z: (this.v.z - this.vPrev.z) / h };
      const nz = (dot(a, u) + g * dot(up, u)) / g;
      this.nz += (clamp(nz, -6, 10) - this.nz) * Math.min(1, h * 25);
    }
    this.vPrev = { x: this.v.x, y: this.v.y, z: this.v.z };
    this.wingG = this.gLoad - C.flexMass * this.nz;
    const wf = 2 * Math.PI * C.flexHz, flexWant = C.flex * this.wingG;
    this.flexV += (wf * wf * (flexWant - this.flex) - 2 * C.flexDamp * wf * this.flexV) * h;
    this.flex += this.flexV * h;

    // Wheels: grip sideways, roll forwards, brake when the throttle is closed, steer with the tail wheel.
    this.braking = onGround && (this.brake || this.throttle < 0.02);
    if (onGround) {
      const lat = -vb.z * m * 6;
      const roll = -Math.sign(vb.x) * Math.min(Math.abs(vb.x) * m * 3, (this.brake ? C.brakes[0] : this.braking ? C.brakes[1] : 0.02) * m * g);
      add3(F, rt, lat); add3(F, f, roll);
      M.y += -this.roll * C.steer * Math.min(1, V / 4 + 0.2) - ob.y * (C.swerve[0] + C.swerve[1] * V);   // the tail wheel steers and damps swerves
      M.x -= ob.x * C.rock;   // the wide gear resists rocking
    }
    // Parked: once stopped with the brakes on, static friction holds the plane where it stands, so small slopes and
    // bumps can't make it creep or swivel. It lets go when the throttle opens or the pilot steers.
    const steer = Math.abs(this.roll) > 0.05 || Math.abs(this.yaw) > 0.05;
    if (onGround && this.braking && !steer && (this.park || V < 0.4)) {
      if (!this.park) this.park = { p: { ...this.p }, f: { ...f } };
      const k = this.park, e = { x: this.p.x - k.p.x, y: this.p.y - k.p.y, z: this.p.z - k.p.z }, cap = 0.6 * m * g;
      add3(F, f, clamp(-dot(e, f) * m * 6 - vb.x * m * 5, -cap, cap));
      add3(F, rt, clamp(-dot(e, rt) * m * 6 - vb.z * m * 5, -cap, cap));
      M.y += clamp(-dot(crs(k.f, f), u) * C.hold[0] - ob.y * C.hold[1], -C.hold[2], C.hold[2]);
      if (Math.hypot(e.x, e.y, e.z) > 0.5) this.park = null;   // pushed hard enough to break free
    } else this.park = null;

    const tw = toWorld(M);
    const b = this.body;
    b.resetForces(true); b.resetTorques(true);
    b.addForce(F, true);
    b.addTorque(tw, true);
    this.vRadPre = this.vRad;
  }

  // Height over what is below, land, deck or water. (agl counts from the sea floor.)
  get over() { return this.agl - Math.max(0, WATER - this.ground); }

  // Does a part of the plane touch the ground? Only the pieces the collision library has found close to it are looked at.
  touching(col) {
    let t = false; const w = this.phys.world, mine = this.phys.groundBody.handle;
    w.contactPairsWith(col, g => { if (!t && g.parent()?.handle === mine) w.contactPair(g, col, m => { for (let i = 0; i < m.numContacts(); i++) if (m.contactDist(i) < 0.05) { t = true; break; } }); });
    return t;
  }

  postContacts(silent = false) {
    const c = this.contact, was = c.wheel;
    c.wheel = this.touching(this.wheels[0]) || this.touching(this.wheels[1]); c.tail = this.touching(this.tail);
    c.hull = this.touching(this.hull) || (!!this.hull2 && this.touching(this.hull2)); c.wing = this.touching(this.wingL) || this.touching(this.wingR);
    this.touchdown = null;
    if (!silent && c.wheel && !was && this.offWheels > 0.25) { this.touchdown = { descent: Math.max(0, -this.vRadPre), s: this.s, w: this.w }; this.landed = true; }
  }

  postStep(h) {
    this.update(); this.postContacts();
    this.airTime = (this.contact.wheel || this.contact.tail) ? 0 : this.airTime + h;
    this.offWheels = this.contact.wheel ? 0 : this.offWheels + h;   // the main wheels alone: landing on the third wheel first is a touchdown too
  }
}

function axisQuat(x, y, z, a) { const s = Math.sin(a / 2); return { x: x * s, y: y * s, z: z * s, w: Math.cos(a / 2) }; }
