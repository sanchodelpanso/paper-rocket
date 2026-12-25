// The opening: the tiny Earth in space and a fall through the sky to Argentina. There a paper plane comes in from the side (PAPER), and garage/lessons/paper.js goes on with it to the garage.
// Who knows the film (quick) falls and glides straight to the field near Buenos Aires where an old racing plane waits in a wooden garage.
import * as THREE from 'three';
import { R, dirOf, dirOfGeo, smooth, clamp } from '../sim/planet.js';

const V = a => new THREE.Vector3(a[0], a[1], a[2]);
const at = (s, w, alt) => V(dirOf(s, w)).multiplyScalar(R + alt);
const ease = t => t * t * (3 - 2 * t);

// Caption cards: [from, to, text, kind]. kind 'tell': a line of the narrator (story/lines.js)
export const CAPTIONS = [
  [1.2, 6.6, 'Cielito', 'title'],
  [2.4, 6.6, 'a little sky over a tiny Earth', 'sub'],
  [2.7, 7.0, 'planet', 'tell'],
  [8.3, 13.4, 'begins', 'tell'],
];
export const PAPER = 14.2;   // when the paper plane takes over
export const OPENING_LENGTH = 28, HAND_OVER = 21.2;   // from there on the garage's camera carries on (garage.js, arrive)

export class Opening {
  constructor(camera) {
    this.cam = camera; this.t = 0; this.active = false;
    this.north = V(dirOfGeo(89.9, 0));
    this.d0 = V(dirOfGeo(-22, -46)); this.d1 = V(dirOfGeo(-27, -52));
    this.bEnd = at(190, 140, 150);
    this.keys = [[15, this.bEnd], [19.5, at(110, 58, 44)], [23, at(42, 24, 7.5)], [OPENING_LENGTH, at(27, 14, 4.2)]];
    this.look1 = at(-6, -14, 4); this.look2 = at(-12, -17, 5.5);
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.up = new THREE.Vector3();
  }
  start(quick = false) { if (!quick) this.t = 0; this.quick = quick; this.rate = quick ? 3 : 1; this.active = true; }   // quick: the fall alone, for those who know the film
  get done() { return this.t >= OPENING_LENGTH; }

  update(dt) {
    this.t = Math.min(OPENING_LENGTH, this.t + dt);
    const t = this.t, cam = this.cam;
    if (t < 15) {
      // Space drift, then a long fall: direction turns toward the field, height drops on a log scale.
      const a = ease(clamp(t / 7, 0, 1)), b = ease(clamp((t - 7) / 8, 0, 1));
      const dirA = this.d0.clone().lerp(this.d1, a).normalize();
      const dirB = this.bEnd.clone().normalize();
      const dir = dirA.clone().lerp(dirB, b).normalize();
      const altA = 26000 - 5200 * a, altEnd = this.bEnd.length() - R;
      const alt = Math.exp(Math.log(altA) * (1 - b) + Math.log(altEnd) * b);
      this.pos.copy(dir).multiplyScalar(R + alt);
      const lb = smooth(9.5, 15, t);
      this.look.set(0, 0, 0).lerp(this.look1, lb);
      this.up.copy(this.north).lerp(dir, smooth(10, 15, t)).normalize();
    } else {
      // Glide over the pampas toward the garage on a smooth path through the key positions.
      let i = 0; while (i < this.keys.length - 2 && t > this.keys[i + 1][0]) i++;
      const [ta, pa] = this.keys[i], [tb, pb] = this.keys[i + 1];
      const k = ease(clamp((t - ta) / (tb - ta), 0, 1));
      this.pos.copy(pa).lerp(pb, k);
      // Keep the height above the planet following the keys smoothly (no cutting through the ground).
      const ra = pa.length(), rb = pb.length(); this.pos.setLength(ra + (rb - ra) * k);
      this.look.copy(this.look1).lerp(this.look2, smooth(21, OPENING_LENGTH, t));
      this.up.copy(this.pos).normalize();
    }
    cam.position.copy(this.pos); cam.up.copy(this.up); cam.lookAt(this.look);
    return this.done;
  }
}

// Stars: soft round dots of different sizes on a sphere that travels with the camera.
export function makeStars(scene) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,250,235,0.8)'); gr.addColorStop(1, 'rgba(255,250,235,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group(); let a = 7;
  const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const mats = [];
  for (const [n, size] of [[1400, 3], [400, 5], [90, 8]]) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z);
      pos[3 * i] = q * Math.cos(t) * 4500; pos[3 * i + 1] = q * Math.sin(t) * 4500; pos[3 * i + 2] = z * 4500;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size, map: tex, transparent: true, depthWrite: false, sizeAttenuation: false, fog: false, opacity: 0, toneMapped: false });
    const pts = new THREE.Points(geo, mat); pts.renderOrder = -9; pts.frustumCulled = false; group.add(pts); mats.push(mat);
  }
  scene.add(group);
  // Same interface as one Points object: .material.opacity and .position.
  group.material = { set opacity(v) { for (const m of mats) m.opacity = v; } };
  return group;
}

// A soft blue rim of air around the planet, seen from space.
export function makeAtmosphere(scene) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float uK; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.45, 0.72, 1.0) * f * uK * 1.3, 1.0); }',
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(R + 260, 128, 64), mat); m.renderOrder = 2; scene.add(m);
  return m;
}
