// The machines that stand in the garage: the racer, the jet, a rocket on its cradles, the ion probe. Each can come apart: every part floats out
// along its own way, one after the other, and hangs there gently. The parts that belong to a lesson glow; every other part can tell one thing
// about itself. BAYS (at the end) says which machine stands there for which step of the journey, from where it is looked at and what is said.
import * as THREE from 'three';
import { paintPlane } from '../view/paint.js';
import { paintOf } from '../game/paints.js';
import { progress } from '../game/progress.js';
import { paintRocket } from '../view/paint.js';
import { loadRocketParts } from '../view/rocketView.js';
import { PARTS, makeStack, finY } from '../sim/parts.js';
import { matte, paint as steel, mesh } from './things.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), back = t => { const c = 1.35, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }, soft = t => t * t * (3 - 2 * t);

// ---------- The racer ----------
// [node names, name, one fact]. The order is the order in which they come off: the canopy before the nose's skin, the wings before the sides, or they would slide through each other.
export const RACER = [
  [['spinner'], 'The spinner', 'A pointed cap. The air slides round it instead of bumping into the hub.'],
  [['prop'], 'The propeller', 'Two small wings that go round and round. They pull the plane through the air.'],
  [['cowl_ring', 'cowl_L', 'cowl_R'], 'The cowling', 'A smooth coat for the engine. Cool air streams in at the front, over the hot pots, and out at the back.'],
  [['engine'], 'The engine', ''],
  [['canopy'], 'The canopy', 'A clear roof. Without it, 260 km/h of wind would blow your hat off.'],
  [['wing_top_L', 'wing_bot_L', 'wing_frame_L', 'ail_L', 'wing_top_R', 'wing_bot_R', 'wing_frame_R', 'ail_R'], 'The wings', ''],
  [['flap_L', 'flap_R'], 'The flaps', 'They come down for landing: more lift and more brake, so you can come in slowly.'],
  [['centre'], 'The heart of the wing', 'Both wings pull up right here. It is the strongest piece of the whole plane.'],
  [['skin_nose', 'skin_L', 'skin_R', 'skin_tail_L', 'skin_tail_R', 'deck'], 'The skin', 'Thin and smooth, so the wind has nothing to hold on to. Smooth is fast!'],
  [['tank'], 'The fuel tank', 'Seventy kilos of petrol. That is seven and a half minutes at full power.'],
  [['mount'], 'The engine mount', 'Steel tubes carry the engine. The shiny wall behind it keeps fire and heat away from the pilot.'],
  [['panel'], 'The dials', 'How high, how fast, how hot? Good pilots look here again and again.'],
  [['seat'], 'The seat', 'With a strong belt: in a loop you would fall out of your chair without it.'],
  [['stick', 'pedals'], 'Stick and pedals', 'Hands move the stick, feet push the pedals. Together they steer the plane.'],
  [['rods'], 'Rods and cables', 'They carry every move of your hand all the way to the tail.'],
  [['gear_L', 'gear_R'], 'The wheels', 'After take-off they fold into the wings, out of the wind.'],
  [['tailplane_L', 'tailplane_R', 'fin', 'elev', 'rudder'], 'The tail', ''],
  [['tailgear'], 'The tail wheel', 'Tiny, but on the ground it does all the steering.'],
  [['frame'], 'The skeleton', 'Hoops and long thin rails, light as a kite and very strong. Everything else hangs on it.'],
];
// Which parts open which lesson, and what a sign there says. `dive`: where the camera goes, if not to the floating part (the tail is back on the plane by then).
export const DOORS = {
  tunnel: { nodes: ['wing_top_L', 'wing_bot_L', 'wing_frame_L', 'ail_L', 'wing_top_R', 'wing_bot_R', 'wing_frame_R', 'ail_R'], sign: 'wing_top_L', at: [0, 0.25, -0.5], tall: [0.2, 0.25, 1.35], name: 'The wing', ask: 'What holds a plane up?', side: 'r', done: 'wing' },
  prop: { nodes: ['prop', 'spinner'], sign: 'prop', at: [0.12, 0.45, 0], name: 'The propeller', ask: 'What pulls a plane forward?', side: 't', done: 'propeller' },   // no step of the journey: a part of the story, before the engine
  piston: { nodes: ['engine'], sign: 'engine', at: [0.1, 0.55, 0], name: 'The engine', ask: 'How can fire turn a propeller?', side: 't', done: 'engine' },
  steer: { nodes: ['tailplane_L', 'tailplane_R', 'fin', 'elev', 'rudder'], sign: 'fin', at: [0, 0.35, 0], dive: [0, 1.95, -4.4], name: 'The tail', ask: 'How do you steer in thin air?', side: 't', done: 'tail' },
};
const INSIDE = ['frame', 'tank', 'rods', 'pedals', 'wing_frame_L', 'wing_frame_R', 'mount'];   // what nobody sees while it is closed

// ---------- A machine: things that can come apart ----------
export class Machine {
  // model: { root, nodes }, the nodes with userData.pull (metres in the root's frame), axis and turn (degrees about it when it floats)
  // list: [[node names], name, fact] in the order in which they come off · doors: { lesson: { nodes, sign, at, … } } · inside: what nobody sees while it is closed
  constructor(id, { root, nodes }, { list, doors = {}, inside = [] }) {
    Object.assign(this, { id, root, nodes, list, doors, inside }); this.k = 0; this.to = 0; this.t = 0; this.rate = 1 / 3.4; this.sound = null; this.parts = []; this.byNode = new Map(); this.glow = {}; this.boost = null; this.spin = 0; this.roll = 0; this.out = 0; this.free = null; this.facts = list.filter(r => r[2]);
    const paints = new Map();   // the glowing groups need materials of their own
    let i = 0; for (const [names, name, fact] of list) for (const n of names) { const o = nodes[n]; if (!o) continue; const p = { n, o, name, fact, home: o.position.clone(), q: o.quaternion.clone(), s: o.scale.x, pull: new THREE.Vector3(...(o.userData.pull || [0, 0, 0])), axis: o.userData.axis ? new THREE.Vector3(...o.userData.axis).normalize() : null, turn: (o.userData.turn || 0) * Math.PI / 180, at: 0, ph: (i * 2.399) % 6.283, on: false, bump: 0 }; p.i = i++; this.parts.push(p); this.byNode.set(n, p); }
    const N = this.parts.length; for (const p of this.parts) p.at = p.i / N * 0.62;
    for (const [id, d] of Object.entries(doors)) { this.glow[id] = []; for (const n of d.nodes) nodes[n]?.traverse(o => { if (!o.isMesh) return; const k = `${id}:${o.material.uuid}`; let m = paints.get(k); if (!m) { m = o.material.clone(); m.name = o.material.name; m.userData = { ...o.material.userData }; m.emissive ||= new THREE.Color(); m.userData.e0 = m.emissive.clone(); m.emissiveIntensity = 1; paints.set(k, m); this.glow[id].push(m); } o.material = m; }); }
  }
  stance() {}   // (lift 0 … 1, seconds): how the whole thing stands, and hangs when it is open: sets root.position and root.rotation
  turns() {}    // (dt): what goes round while this.spin > 0
  get apart() { return this.k > 0.98; } get closed() { return this.k < 0.02; }
  open(on = true, sec = 3.4) { this.to = on ? 1 : 0; this.rate = 1 / sec; }
  // The middle of a part (or a point in its own frame) in the garage's frame.
  place(n, off = null, out = new THREE.Vector3()) { const o = this.nodes[n]; out.set(0, 0, 0); if (off) out.set(off[0], off[1], off[2]); this.root.updateMatrix(); return out.applyQuaternion(o.quaternion).add(o.position).applyMatrix4(this.root.matrix); }
  pose(dt) {
    const a = this.k; this.k = this.to > this.k ? Math.min(this.to, this.k + dt * this.rate) : Math.max(this.to, this.k - dt * this.rate); this.t += dt; const lift = soft(clamp(this.k / 0.45, 0, 1)), t = this.t; this.stance(lift, t);
    const F = this.free; if (F) { this.root.position.copy(F.p); this.root.quaternion.copy(F.q); }   // a lesson holds the machine itself: { p, q, hinge: { node: radians }, off: { node: Vector3 }, open }
    const inside = this.k > 0.004 || !!F?.open; for (const n of this.inside) if (this.nodes[n]) this.nodes[n].visible = inside;
    for (const p of this.parts) {
      const u = clamp((this.k - p.at) / 0.38, 0, 1), e = this.to ? back(u) : soft(u), on = u > 0.02 && this.to === 1; if (on !== p.on) { p.on = on; if (dt > 0) this.sound?.(p, on); } if (!this.to && u < 0.02 && p.was > 0.02 && dt > 0) this.sound?.(p, false); p.was = u;
      p.bump *= Math.exp(-dt * 5); const b = p.bump, h = this.boost?.includes(p.n) ? (p.h = Math.min(1, (p.h || 0) + dt * 7)) : (p.h = Math.max(0, (p.h || 0) - dt * 5)), w = u * 0.022;
      p.o.position.copy(p.home).addScaledVector(p.pull, e * (1 + 0.10 * h) + 0.10 * b); p.o.position.y += Math.sin(t * 0.9 + p.ph) * 0.028 * u + 0.05 * h * u;
      this.e ||= new THREE.Euler(); this.dq ||= new THREE.Quaternion(); p.o.quaternion.copy(p.q).multiply(this.dq.setFromEuler(this.e.set(Math.sin(t * 0.6 + p.ph) * w + Math.sin(b * 9) * b * 0.25, Math.sin(t * 0.47 + p.ph * 2) * w, Math.sin(t * 0.53 + p.ph * 3) * w))); p.o.scale.setScalar(p.s * (1 + 0.05 * h * u)); if (p.turn && u > 0) p.o.quaternion.multiply(this.dq.setFromAxisAngle(p.axis, p.turn * soft(u)));
    }
    if (F) for (const p of this.parts) { const o = F.off?.[p.n], h = F.hinge?.[p.n]; if (o) p.o.position.add(o); if (h && p.axis) p.o.quaternion.multiply(this.dq.setFromAxisAngle(p.axis, h)); }
    this.turns(dt); return a !== this.k;
  }
  // How strongly the parts of a lesson glow, 0 … 1.
  shine(id, v, col) { for (const m of this.glow[id] || []) m.emissive.copy(m.userData.e0).lerp(this.c ||= new THREE.Color(), 0).add((this.c2 ||= new THREE.Color()).set(col || '#ffb83a').multiplyScalar(v)); }
  repaint() {}
  dispose() { this.root.removeFromParent(); }
}

// ---------- The racer ----------
export class Racer extends Machine {
  constructor(model) {
    super('racer', model, { list: RACER, doors: DOORS, inside: INSIDE }); const { root, nodes } = this;
    // How it stands on its three wheels.
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true); const low = n => { const v = new THREE.Vector3(), b = new THREE.Vector3(0, 1e9, 0); nodes[n].traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let j = 0; j < a.count; j++) { v.fromBufferAttribute(a, j).applyMatrix4(o.matrixWorld); if (v.y < b.y) b.copy(v); } }); return b; };
    const inv = root.parent ? root.parent.matrixWorld.clone().invert() : null, m = low('gear_L'), t = low('tailgear'); if (inv) { m.applyMatrix4(inv); t.applyMatrix4(inv); } this.pitch = Math.atan2(t.y - m.y, m.x - t.x); this.wheel = [m.x, m.y]; this.stand = this.standAt(this.pitch); this.z = -1.5; this.repaint(); this.pose(0);
  }
  // How high the middle of the plane stands on its main wheels when its nose is up by `a` (radians).
  standAt(a) { return -(this.wheel[0] * Math.sin(a) + this.wheel[1] * Math.cos(a)); }
  repaint() { paintPlane(this.root, paintOf(progress.get('paint', 'red'))); }
  stance(lift, t) { this.root.position.set(this.x || 0, this.stand + (2.72 - this.stand) * lift + Math.sin(t * 0.7) * 0.03 * lift, this.z + this.out); this.root.rotation.set(0, -Math.PI / 2, this.pitch * (1 - lift) + (0.03 + Math.sin(t * 0.43) * 0.008) * lift, 'YXZ'); }
  turns(dt) { if (!this.spin) return; const pr = this.nodes.prop, sp = this.nodes.spinner; this.turn = (this.turn || 0) + this.spin * dt; this.dq.setFromAxisAngle(this.e2 ||= new THREE.Vector3(1, 0, 0), this.turn); pr.quaternion.multiply(this.dq); sp.quaternion.multiply(this.dq); }
}

// ---------- The jet (tools/build_jet_kit.py), with the engine of its lesson in the bay ----------
const JET = [
  [['nose', 'fan'], 'The mouth', 'At full power it swallows a whole room full of air. Every second!'],
  [['canopy'], 'The canopy', 'It looks thin, but it is strong. At this speed a raindrop hits like a pebble.'],
  [['seat'], 'The seat', 'Too fast to climb out in the air. So the chair has a little rocket of its own, and a parachute.'],
  [['tail'], 'The tail', 'The whole back end comes off. That is how mechanics reach the engine of a jet.'],
  [['engine', 'shell'], 'The engine', ''],
  [['wing_L', 'wing_R'], 'The wings', 'They lean back like the feathers of an arrow. Very fast air slips off them more gently.'],
  [['gear_N', 'gear_L', 'gear_R'], 'The wheels', 'One in front, two behind. So it stands level, and the hot breath does not burn the grass.'],
  [['front'], 'The body', 'Half of it is a pipe. The air runs round the pilot on both sides to reach the engine.'],
];
export class Jet extends Machine {
  constructor(kit, engine) {
    const { root, nodes } = kit; if (!nodes.engine) {   // the engine: its front cover and the rest, both turned so that the open side looks at the visitor
      const all = engine.root.clone(true), E = new THREE.Group(), S = new THREE.Group(), take = [...(all.getObjectByName('engine_jet') || all).children]; nodes.rotors = [];
      for (const o of take) { (o.name === 'shell_front' ? S : E).add(o); if (/^(fan|compressor|turbine|shaft)$/.test(o.name)) nodes.rotors.push(o); }
      for (const [g, n, pull] of [[E, 'engine', [-0.80, 1.34, 0]], [S, 'shell', [-0.62, 1.60, -1.0]]]) { g.name = n; g.position.set(-1.6, 0, 0); g.rotation.x = Math.PI; g.scale.setScalar(0.52); g.userData.pull = pull; root.add(g); nodes[n] = g; }
    }
    super('jet', { root, nodes }, { list: JET, doors: { globe: { nodes: ['wing_L', 'wing_R'], sign: 'wing_L', at: [-0.4, 0.25, -2.6], name: 'One tank of fuel', ask: 'How far does it take you?', side: 'b', done: 'tank' }, jet: { nodes: ['engine', 'shell'], sign: 'engine', at: [0.1, -1.15, 0], tall: [0.4, -1.15, 0], body: [-0.8, 0, 0], into: [-0.1, 0, 0], name: 'The jet engine', ask: 'What if an engine had no pistons at all?', side: 't', done: 'jet engine', glow: 0.45 } }, inside: ['engine', 'shell'] }); this.z = 1.15; this.repaint(); this.pose(0);
  }
  repaint() { paintPlane(this.root, paintOf(progress.get('paint', 'red'))); }
  stance(lift, t) { this.root.position.set(0, 1.55 + 0.62 * lift + Math.sin(t * 0.7) * 0.03 * lift, this.z + this.out); this.root.rotation.set(0, -Math.PI / 2, (0.02 + Math.sin(t * 0.43) * 0.007) * lift, 'YXZ'); }
  turns(dt) { this.turn = (this.turn || 0) + (this.spin + 1.1 * this.k) * dt; const d = this.dq.setFromAxisAngle(this.e2 ||= new THREE.Vector3(1, 0, 0), this.turn); this.nodes.fan?.quaternion.multiply(d); if (this.k > 0.01) for (const o of this.nodes.rotors) o.rotation.x = -this.turn * 1.4; }
}

// What a machine stands on goes along with it.
function cartWith(M) { const c = M.cart; if (!c) return; c.position.set(0, 0, M.z + M.out); for (const w of M.wheels) w.rotation.x = M.out / w.position.y; if (M.root.parent && c.parent !== M.root.parent) M.root.parent.add(c); c.visible = M.root.visible; }

// ---------- A rocket on its cradles ----------
// It lies in the hall as real ones do before they are stood up, nose to the door. Which parts depends on the step of the journey: the top end of its
// plan (sim/parts.js), as much as fits between the walls.
const SHOP = {
  m4: ['fins', 'solid', 'chutepack', 'nose'], m5: ['fins', 'engine_l', 'tank_s', 'chutepack', 'nose'], m7: ['engine_l', 'tank_s', 'fairing_base', 'glasssat', 'fairing'], m8: ['engine_v', 'tank_s', 'fairing_base', 'glasssat', 'fairing'],
  m10: ['service', 'capsule'], m11: ['engine_v', 'tank_s', 'decoupler', 'service', 'capsule'], m12: ['engine_v', 'tank_s', 'fairing_base', 'lander', 'fairing'],
}, AS = { solid: 'm4', liquid: 'm5', m6: 'm5', vacuum: 'm8', m9: 'm8' };
export const shopOf = step => SHOP[AS[step] || step] ? AS[step] || step : 'm5';   // which of these rockets a step wants
const FACT = {
  solid: 'Fuel and oxygen, baked into one long cake. Once it burns, nothing can stop it.', engine_l: 'This engine has a throttle: it can go slowly, stop, and start again.', engine_v: 'Out in space there is no air to squeeze the flame. So it needs a very wide bell.',
  chutepack: 'A parachute as big as a house, folded into a box as flat as a cake tin.', fins: 'Feathers for an arrow: they keep the pointy end in front.', nose: 'A point parts the air, so it slides past instead of piling up.',
  tank_s: 'Two tanks in one: fuel, and the oxygen to burn it with. A rocket brings its own air.', decoupler: 'A ring that lets go. Then everything behind it falls away, and the rest is lighter.',
};
const ROCKET_DOORS = {
  solid: { nodes: ['solid'], sign: 'solid', at: [0, 2.8, 0], name: 'The solid motor', ask: 'How can a fire burn without any air?', side: 't', done: 'solid motor' },
  liquid: { nodes: ['engine_l'], sign: 'engine_l', at: [0, 0.8, 0], name: 'The liquid engine', ask: 'How do you switch a rocket off, and on again?', side: 't', done: 'liquid engine' },
  vacuum: { nodes: ['engine_v'], sign: 'engine_v', at: [0, 0.9, 0], name: 'The wide bell', ask: 'Why are space engines so huge at the end?', side: 't', done: 'wide bell' },
};
export class Rocket extends Machine {
  constructor(lib, step) {
    const ids = SHOP[shopOf(step)], parts = makeStack(ids).parts, root = new THREE.Group(), nodes = {}, list = [], H = Math.max(...parts.map(p => p.y + PARTS[p.id].h)), mid = (parts.filter(p => !PARTS[p.id].side).length - 1) / 2, gap = Math.min(0.62, 3.2 / Math.max(1, mid * 2)); let i = 0;
    const clone = n => { const c = lib.nodes[n].clone(true); c.position.set(0, 0, 0); c.traverse(o => { if (o.isMesh) o.material = lib.main[o.userData.mat]; }); return c; }, put = (n, o, y, pull) => { const g = new THREE.Group(); g.name = n; g.add(o); g.position.y = y - H / 2; g.userData.pull = pull; root.add(g); nodes[n] = g; return n; };
    for (const p of parts) {
      const d = PARTS[p.id], far = (i - mid) * gap, names = []; if (p.id === 'fairing') { names.push(put('fairing_a', clone('fairing_a'), p.y, [0, far + 0.5, 1.15]), put('fairing_b', clone('fairing_b'), p.y, [0, far + 0.5, -1.15])); } else if (p.id === 'fins') names.push(put('fins', clone('fins'), finY(parts, p), [0, -mid * gap - 0.95, 0])); else names.push(put(p.id, clone(p.id), p.y, [0, p.id === 'glasssat' || p.id === 'lander' ? far - 0.1 : far, 0]));
      if (!d.side) i++; list.push([names, d.name === 'Fairing' ? 'The shells' : `The ${d.name.toLowerCase()}`, Object.values(ROCKET_DOORS).some(q => q.nodes.includes(p.id)) ? '' : FACT[p.id] || d.tip]);
    }
    const mine = Object.fromEntries(Object.entries(ROCKET_DOORS).filter(([, d]) => ids.includes(d.nodes[0])));
    super('rocket', { root, nodes }, { list: list.reverse(), doors: mine }); this.lib = lib; this.H = H; this.r = ids.includes('fairing') ? 1.28 : 1; this.z = 0.3; this.repaint(); this.dolly(); this.pose(0);
  }
  // The cradles it lies on: two long beams on wheels, and padded half rings.
  dolly() {
    const L = Math.min(this.H, 7.4), g = this.cart = new THREE.Group(), wood = matte('#a9733f'), iron = steel('#4a5560', { metalness: 0.4 }), felt = matte('#b8433a'), tyre = matte('#23272c'), box = (w, h, d, x, y, z, m) => mesh(new THREE.BoxGeometry(w, h, d), m, g).position.set(x, y, z);
    for (const x of [-0.62, 0.62]) box(0.2, 0.2, L, x, 0.46, 0, wood); const at = [-L * 0.36, L * 0.36]; for (const z of [-L / 2 + 0.2, 0, L / 2 - 0.2]) box(1.7, 0.16, 0.22, 0, 0.6, z, wood);
    this.axis = 0.72 + this.r; for (const z of at) { for (const [r, t, m] of [[this.r + 0.09, 0.07, iron], [this.r + 0.02, 0.05, felt]]) { const a = mesh(new THREE.TorusGeometry(r, t, 8, 30, Math.PI * 0.86), m, g); a.scale.z = 2.6; a.rotation.z = Math.PI * 1.07; a.position.set(0, this.axis, z); } for (const x of [-0.62, 0.62]) box(0.14, this.axis - 0.5 - Math.sqrt((this.r + 0.1) ** 2 - 0.62 ** 2), 0.26, x, (this.axis - Math.sqrt((this.r + 0.1) ** 2 - 0.62 ** 2) + 0.5) / 2, z, iron); }
    this.wheels = []; for (const x of [-0.86, 0.86]) for (const z of [-L * 0.4, L * 0.4]) { const w = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 22).rotateZ(Math.PI / 2), tyre, w); mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.18, 16).rotateZ(Math.PI / 2), steel('#e8dcc0'), w); w.position.set(x, 0.27, z); g.add(w); this.wheels.push(w); }
  }
  repaint() { paintRocket(this.lib, paintOf(progress.get('paint', 'red'))); }
  stance(lift, t) { this.root.position.set(0, this.axis + (2.35 - this.axis + (this.r > 1 ? 0.12 : 0)) * lift + Math.sin(t * 0.7) * 0.03 * lift, this.z + this.out); this.root.rotation.set(Math.PI / 2 - 0.012 * Math.sin(t * 0.43) * lift, Math.PI / 2 * (this.r > 1 ? 1 : 0), 0); cartWith(this); }
  dispose() { this.cart.traverse(o => o.geometry?.dispose()); this.cart.removeFromParent(); super.dispose(); }
}

// ---------- The ion probe ----------
const PROBE = [
  [['wing_l', 'wing_r'], 'The sun wings', 'Sunlight falls on them, and electricity comes out. No sun, no push.'],
  [['probe'], 'The probe', 'Inside sits a bottle of xenon, a heavy, lazy gas. Thirty-six kilos of it last for years.'],
  [['grid'], 'The ion thruster', ''],
];
export class Probe extends Machine {
  constructor(lib) {
    const root = new THREE.Group(), nodes = {}, c = lib.nodes.probe.clone(true); c.position.set(0, 0, 0); c.traverse(o => { if (o.isMesh) o.material = lib.main[o.userData.mat]; }); root.add(c); root.updateMatrixWorld(true); nodes.probe = c; c.name = 'probe'; c.userData = { ...c.userData, pull: [0, 0, 0] };
    for (const [n, pull] of [['grid', [0, -0.62, 0]], ['wing_l', [-0.55, 0.06, 0]], ['wing_r', [0.55, 0.06, 0]]]) { const o = c.getObjectByName(n) || [...c.children].find(q => q.userData.name === n); if (!o) continue; root.attach(o); o.userData = { ...o.userData, pull }; delete o.userData.axis; nodes[n] = o; }
    super('probe', { root, nodes }, { list: PROBE, doors: { ion: { nodes: ['grid'], sign: 'grid', at: [0, 0, 0.2], name: 'The ion thruster', ask: 'Can a push as light as paper win a race?', side: 'r', done: 'ion thruster' } } }); this.lib = lib; this.z = 0.4; this.stand(); this.pose(0);
  }
  // The little cart it stands on.
  stand() {
    const g = this.cart = new THREE.Group(), wood = matte('#a9733f'), felt = matte('#b8433a'), tyre = matte('#23272c'), box = (w, h, d, x, y, z, m) => mesh(new THREE.BoxGeometry(w, h, d), m, g).position.set(x, y, z);
    box(1.7, 0.12, 1.3, 0, 0.5, 0, wood); for (const x of [-0.7, 0.7]) box(0.14, 0.16, 1.3, x, 0.36, 0, wood); mesh(new THREE.TorusGeometry(0.5, 0.075, 10, 32).rotateX(Math.PI / 2), felt, g).position.set(0, 0.62, 0); mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.02, 28), matte('#3a3f46'), g).position.set(0, 0.57, 0);
    this.wheels = []; for (const x of [-0.92, 0.92]) for (const z of [-0.46, 0.46]) { const w = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 20).rotateZ(Math.PI / 2), tyre, w); mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14).rotateZ(Math.PI / 2), steel('#e8dcc0'), w); w.position.set(x, 0.2, z); g.add(w); this.wheels.push(w); }
  }
  dispose() { this.cart.traverse(o => o.geometry?.dispose()); this.cart.removeFromParent(); super.dispose(); }
  stance(lift, t) { cartWith(this); this.root.scale.setScalar(1.3); this.root.position.set(0, 0.66 + 1.0 * lift + Math.sin(t * 0.7) * 0.04 * lift, this.z + this.out); this.root.rotation.set(0.05 * Math.sin(t * 0.4) * lift, (0.10 + 0.06 * Math.sin(t * 0.3)) * lift, 0); }
}

// ---------- Which machine for which step ----------
// label, icon: the button that calls it · chapter: from when on it is there · view: tall (upright phone), square and wide screens · hello, pick: what is said the first time and later
export const BAYS = {
  racer: { label: 'Racer', chapter: 1, icon: '<path d="M8 15.500h31l9-4 3 1-4 5-10 3.500H14L8 17z" fill="currentColor"/><path d="M12 8.500v14" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/><path d="M20 18l-3 6h6z" fill="currentColor"/>', load: async G => new Racer(await G.model('racer_kit')), hello: 'An old racing plane. It hasn’t flown for years. <b>Let’s look inside!</b>', view: { tall: { at: [0.25, 2.45, -0.2], w: 6.4, h: 6, az: 21, el: 10, fov: 70 }, square: { at: [0.15, 2.5, -0.45], w: 13.6, h: 7.4, az: 31, el: 10, fov: 62 }, wide: { at: [0.15, 2.55, -0.45], w: 14.2, h: 7.4, az: 39, el: 11, fov: 55 } } },
  jet: { label: 'Jet', chapter: 2, icon: '<path d="M6 16l6-2.500h22l8-8h4l-3 8 6 1.500v3l-8 1.500H12L6 18z" fill="currentColor"/><path d="M22 17l10 8h5l-6-8z" fill="currentColor"/>', load: async G => { const [k, e] = await Promise.all([G.model('jet_kit'), G.model('engine_jet')]); return new Jet(k, e); }, hello: 'A <b>jet!</b> No propeller anywhere. So what pushes it? Let’s look inside.', view: { tall: { at: [0.1, 2.5, 1.2], w: 6.6, h: 7, az: 24, el: 13, fov: 70 }, square: { at: [0.5, 2.35, 0.9], w: 16, h: 7.6, az: 40, el: 13, fov: 62 }, wide: { at: [0.75, 2.45, 0.6], w: 19, h: 7.8, az: 44, el: 13, fov: 60 } } },
  rocket: { label: 'Rocket', chapter: 3, icon: '<path d="M6 11h27c7 0 13 1.500 18 4-5 2.500-11 4-18 4H6l-2 4H1l2-8-2-8h3z" fill="currentColor"/>', load: async (G, step) => new Rocket(await loadRocketParts(G.renderer), step), hello: 'A <b>rocket.</b> It lies on its side until everything is in place. Let’s see what is in it!', view: { tall: { at: [0, 2.35, 0.6], w: 5.6, h: 7, az: 26, el: 14, fov: 70 }, square: { at: [0, 2.3, 0.4], w: 12.5, h: 7, az: 48, el: 12, fov: 60 }, wide: { at: [0, 2.3, 0.4], w: 13, h: 6.6, az: 58, el: 12, fov: 54 } } },
  probe: { label: 'Probe', chapter: 6, icon: '<path d="M1 9h22v10H1zM37 9h22v10H37zM25 7h10v14H25zM27 23h6l2 4H25z" fill="currentColor"/>', load: async G => new Probe(await loadRocketParts(G.renderer)), hello: 'The smallest engine of all sits under this <b>probe.</b> It runs on sunlight.', view: { tall: { at: [0, 2.0, 0.4], w: 7.6, h: 5.4, az: 12, el: 6, fov: 66 }, square: { at: [0, 2.0, 0.4], w: 15, h: 5, az: 8, el: 6, fov: 58 }, wide: { at: [0, 2.0, 0.4], w: 15, h: 4.8, az: 9, el: 6, fov: 52 } } },
};
export const bayOf = step => !step || step.ch === 1 ? 'racer' : step.ch === 2 ? 'jet' : step.ch === 6 ? 'probe' : 'rocket';
