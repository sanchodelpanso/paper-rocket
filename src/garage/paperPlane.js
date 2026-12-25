// The paper plane of the opening: a slim dart, folded from a big sheet of squared school paper, with Tomi's name on it. Body frame as everywhere: x forward, y up, z right, metres.
import * as THREE from 'three';
import { matte, mesh } from './things.js';

export const NOSE = 0.25, TAIL = -0.19, HALF = 0.12;   // where it begins and ends, half its span (sim/paper.js: PAPER.len, half)
// Where the front edge and the back edge of the wing lie at s metres from the middle, for the air round it (garage/wingflow.js).
export const paperWing = s => { const le = NOSE - 0.02 - (NOSE - 0.02 - TAIL - 0.05) * s / HALF; return { le, chord: le - TAIL, y: s * 0.14 }; };

// The sheet: pale squares, the fold's shadow, the name on the wings and on the keel. Left half of the picture's height: the wings from above, below them the keel's two sides.
function sheet() {
  const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 1024, g = c.getContext('2d'); g.fillStyle = '#fffdf4'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#a9cbe8'; g.lineWidth = 2.2; g.globalAlpha = 0.75; g.beginPath(); for (let i = 0; i <= 32; i++) { const p = i * 32 + 6; g.moveTo(p, 0); g.lineTo(p, H); g.moveTo(0, p); g.lineTo(W, p); } g.stroke(); g.globalAlpha = 1;
  g.strokeStyle = '#ee7f72'; g.lineWidth = 5; g.beginPath(); g.moveTo(118, 0); g.lineTo(118, H); g.stroke();   // the red margin
  g.fillStyle = '#2b57a8'; g.textAlign = 'center'; g.textBaseline = 'middle'; const name = (size, x, y, flip) => { g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.rotate(-0.03); g.font = `${size}px "Patrick Hand", "Comic Sans MS", cursive`; g.fillText('Tomi', 0, 0); g.restore(); };
  name(150, 330, 400, false); name(112, 300, 640, false); name(112, 300, 900, true); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const L = NOSE - TAIL, U = x => (x - TAIL) / L;
export function paperPlane() {
  const g = new THREE.Group(), pos = [], uv = [], tri = (...p) => { for (const [x, y, z, v] of p) { pos.push(x, y, z); uv.push(U(x), v); } }, wv = z => 1 - (0.25 - z / HALF * 0.24), kv = (y, s) => 1 - (s > 0 ? 0.625 : 0.88) + (y + 0.022) / 0.05 * 0.11;
  for (const s of [1, -1]) {
    const w = (x, z, y) => [x, y, s * z, wv(s * z)], k = (x, y, z) => [x, y, s * z, kv(y, s)];
    // The wing: the flat part, and the folded edge that lies on it (two layers of paper, so it stands out a little).
    tri(w(NOSE, 0.002, 0), w(TAIL, 0.007, 0), w(TAIL, HALF, 0.018)); tri(w(NOSE - 0.03, 0.006, 0.004), w(TAIL + 0.01, 0.052, 0.012), w(TAIL + 0.004, 0.010, 0.005));
    tri(w(NOSE, 0.002, 0), w(TAIL, HALF, 0.018), w(TAIL + 0.055, HALF - 0.002, 0.021));   // the front edge, cut off at the tip
    // The keel: both sides meet in the fold at the bottom.
    tri(k(NOSE, 0, 0.002), k(TAIL, 0, 0.007), k(TAIL + 0.02, -0.052, 0.001)); tri(k(NOSE, 0, 0.002), k(TAIL + 0.02, -0.052, 0.001), k(NOSE - 0.05, -0.020, 0.001));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const m = mesh(geo, matte('#ffffff', { map: sheet(), side: THREE.DoubleSide, emissive: '#fff6e0', emissiveIntensity: 0.1 }), g); m.material.userData.ink = 0.8; return g;
}
const F = new THREE.Vector3(), Rt = new THREE.Vector3(), Up = new THREE.Vector3(), M = new THREE.Matrix4();
// Stands it at p, nose along f, its right wing down by `roll` (radians).
export function pose(o, p, f, roll = 0) { F.copy(f).normalize(); Rt.crossVectors(F, Up.set(0, 1, 0)).normalize(); Up.crossVectors(Rt, F); const c = Math.cos(roll), s = Math.sin(roll), u = Up.clone().multiplyScalar(c).addScaledVector(Rt, s), r = Rt.clone().multiplyScalar(c).addScaledVector(Up, -s); o.quaternion.setFromRotationMatrix(M.makeBasis(F, u, r)); o.position.copy(p); }
