// Mission 10: who waits at the landing ring. A few fishing boats lie on the sea along the ring, and Nico's own boat with the drummers of La Boca, blue and gold. While the
// capsule hangs under its parachutes the boat comes nearer, and after the splash it lies alongside, drums and all (story/trips/orbit.js: ni10ring, ni10row).
import * as THREE from 'three';
import { D2R, R, WATER, smooth } from '../sim/planet.js';
import { mats, merge, prep } from './toy.js';
import { figure } from './airfield.js';

const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), BLUE = '#1f4f9c', GOLD = '#f2bd2c', WOOD = '#c8925a', CREAM = '#f7f1e0';
const mesh = (g, m = mats.toy) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; }, box = (l, h, w, x, y, z, c) => prep(new THREE.BoxGeometry(l, h, w).translate(x, y, z), c), tube = (r, h, x, y, z, c, n = 10) => prep(new THREE.CylinderGeometry(r, r, h, n).translate(x, y, z), c);
// A slice of the hull between two heights; grow: how wide it is at the bottom and at the top.
function slice(y0, y1, k0, k1, color) {
  const s = new THREE.Shape(); s.moveTo(-6.4, -1.7); s.lineTo(1.6, -2); s.quadraticCurveTo(5.4, -1.7, 7.2, 0); s.quadraticCurveTo(5.4, 1.7, 1.6, 2); s.lineTo(-6.4, 1.7); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 1, k = k0 + (k1 - k0) * t; p.setXYZ(i, p.getX(i) * (0.5 + 0.5 * k), y0 + (y1 - y0) * t, p.getZ(i) * k); } g.computeVertexNormals(); return prep(g, color);
}
function sign(text) { const c = document.createElement('canvas'), t = new THREE.CanvasTexture(c); c.width = 1024; c.height = 160; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const draw = () => { const g = c.getContext('2d'); g.fillStyle = GOLD; g.fillRect(0, 0, 1024, 160); g.fillStyle = BLUE; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 146, 1024, 14); g.font = '700 116px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 86); t.needsUpdate = true; }; draw(); document.fonts?.load('700 116px Fredoka').then(draw).catch(() => {}); return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); }
function nicosBoat() {
  const g = new THREE.Group(), body = [slice(-0.7, 0.35, 0.62, 0.92, '#17396f'), slice(0.35, 1.15, 0.92, 1, BLUE), slice(1.15, 1.4, 1, 1.04, GOLD), slice(1.24, 1.42, 0.9, 0.9, WOOD), box(2.3, 1.5, 2.1, -4.3, 2.1, 0, CREAM), box(2.8, 0.22, 2.6, -4.3, 2.95, 0, BLUE), box(0.06, 0.6, 1.3, -3.13, 2.35, 0, '#3f6f9a'), tube(0.1, 6.4, -2.4, 4.4, 0, WOOD, 8), tube(0.07, 1.8, 6.3, 2.2, 0, WOOD, 8)];
  // little flags on a line from the bow over the mast to the stern
  const line = (A, B, n) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = A[1] + (B[1] - A[1]) * t - 0.9 * 4 * t * (1 - t) * 0.5, x = A[0] + (B[0] - A[0]) * t, f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([x - 0.24, y, 0, x + 0.24, y, 0, x, y - 0.62, 0, x + 0.24, y, 0.02, x - 0.24, y, 0.02, x, y - 0.62, 0.02], 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2)); f.computeVertexNormals(); body.push(prep(f, i % 2 ? GOLD : BLUE)); } }; line([6.3, 3.1], [-2.4, 7.5], 13); line([-2.4, 7.5], [-6.2, 3.1], 7);
  g.add(mesh(merge(body.map(x => x.index ? x.toNonIndexed() : x)))); const cloth = sign('¡HOLA, TOMI!'); for (const s of [1, -1]) { const p = mesh(new THREE.PlaneGeometry(6.6, 1.02), cloth); p.position.set(-1.6, 0.86, s * 2.06); p.rotation.y = s > 0 ? 0 : Math.PI; g.add(p); }
  const crew = [[-0.9, 0.95, BLUE, '#2b1d18'], [0.9, -0.85, GOLD, '#4a2c22', '#c98f64'], [2.5, 0.75, '#d9483b', '#6b4a2a'], [3.9, -0.3, BLUE, '#d9d4c8'], [-1.6, -0.9, GOLD, '#2b1d18', '#a8704a']].map(([x, z, coat, hair, skin], i) => { const p = figure(coat, hair, skin), side = z > 0 ? 1 : -1, d = mesh(merge([tube(0.5, 0.62, 0, 0, 0, i % 2 ? BLUE : GOLD, 16), tube(0.53, 0.08, 0, 0.31, 0, CREAM, 16), tube(0.53, 0.08, 0, -0.31, 0, CREAM, 16)].map(x => x.index ? x.toNonIndexed() : x))); p.position.set(x, 1.3, z); p.scale.setScalar(1.15); if (i !== 3) { d.position.set(0.58, 0.72, 0); p.add(d); } p.rotation.y = -side * Math.PI / 2; g.add(p); p.at = i; return p; }); g.crew = crew; return g;
}

export class DrumBoats {
  constructor(game) { this.game = game; this.group = new THREE.Group(); this.t = 0; this.fleet = []; }
  async load() {
    if (this.nico) return; this.nico = nicosBoat(); this.nico.scale.setScalar(1.25); this.group.add(this.nico);
    for (const [n, a, r, turn] of [['boat_fish_a', 20, 1.13, 40], ['boat_lobster', 78, 0.9, 200], ['ship_schooner', 140, 1.2, 100], ['boat_fish_b', 205, 0.88, 300], ['boat_fish_c', 262, 1.12, 10], ['boat_fish_a', 318, 0.9, 150]]) { const m = this.game.models?.[n]; if (!m) continue; const o = mesh(m.geo, m.mat); o.scale.setScalar(1.35); this.group.add(o); this.fleet.push({ o, a, r, turn }); }
  }
  open() { this.game.scene.add(this.group); this.group.visible = false; this.at = this.beat = null; }
  close() { this.group.removeFromParent(); this.game.sound.loopTo('drums', 0, 1, 0.4); }
  // Lay a boat on the sea: dir (unit vector), heading, and a little rocking.
  lay(o, dir, head, i) { const q = this.t, up = V.copy(dir).normalize(), m = Q.setFromUnitVectors(Y, up); o.position.copy(up).multiplyScalar(R + WATER + 0.12 * Math.sin(q * 1.1 + i * 2)); o.quaternion.copy(m).multiply(new THREE.Quaternion().setFromAxisAngle(Y, head)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05 * Math.sin(q * 0.9 + i), 0, 0.035 * Math.sin(q * 1.2 + i * 1.7)))); }
  update(f, fr, dt) {
    this.t += dt; const k = f.k, s = k.s, z = f.m.zone, show = !!z && k.alt < 1500 && f.leg?.name === 'the fire'; this.group.visible = show; if (!show) { this.game.sound.loopTo('drums', 0, 1, 0.4); return; }
    const D = new THREE.Vector3(...z.dir).normalize(), E = new THREE.Vector3(0, 1, 0).cross(D).normalize(), F = D.clone().cross(E); this.fleet.forEach((b, i) => { const a = b.a * D2R, r = b.r * 230 / R; this.lay(b.o, W.copy(D).addScaledVector(E, Math.cos(a) * r).addScaledVector(F, Math.sin(a) * r), b.turn * D2R, i); });
    // Nico: beside the place where the capsule comes down, on the side the camera looks to. Nobody sees him jump there: at that moment the picture shows the fire and the sky.
    const G = this.game, down = s.landed ? fr.pos.clone().normalize() : new THREE.Vector3(...(f.fallAt?.dir || z.dir)).normalize(), eye = G.camera.position, away = V.copy(down).multiplyScalar(R).sub(eye); away.addScaledVector(down, -away.dot(down)).normalize(); const right = W.copy(away).cross(down), far = s.landed ? 19 : s.chute ? 44 : 75, goal = down.clone().multiplyScalar(R).addScaledVector(away, far).addScaledVector(right, s.landed ? -1.5 : 14);
    if (!this.at || !s.chute && !s.landed) this.at = goal; else { const d = goal.sub(this.at), l = d.length(); this.speed = Math.min(s.landed ? 9 : 16, l * 0.7); if (l > 0.3) this.at.addScaledVector(d, Math.min(1, this.speed * dt / l)); }
    // broadside to the camera, so that everybody can be seen
    const u = this.at.clone().normalize(), x = away.clone().cross(u).normalize(), q0 = new THREE.Quaternion().setFromUnitVectors(Y, u), x0 = new THREE.Vector3(1, 0, 0).applyQuaternion(q0), head = Math.atan2(new THREE.Vector3().crossVectors(x0, x).dot(u), x0.dot(x)); this.head = this.head === undefined || !s.landed ? head : this.head + Math.atan2(Math.sin(head - this.head), Math.cos(head - this.head)) * Math.min(1, dt * 0.8); this.lay(this.nico, u, this.head, 9);
    const wild = s.landed ? 1 : 0.45, b = this.t * 7.6; this.nico.crew.forEach((p, i) => { p.position.y = 1.3 + Math.abs(Math.sin(b / 2 + i * 0.4)) * 0.22 * wild; p.arm.rotation.z = i === 3 ? 0.5 * Math.sin(b * 0.7) : -0.7 - 0.55 * Math.max(0, Math.sin(b + i * Math.PI * 0.5)); });
    const d = this.nico.position.distanceTo(eye); G.sound.loopTo('drums', f.over === 'fail' ? 0 : 0.5 * smooth(520, 40, d) * (f.telling ? 0.55 : 1), 1, 0.3);
  }
  event() {}
}
