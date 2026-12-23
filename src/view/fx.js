// Effects: soft round puffs for exhaust, runway dust and confetti, and the fluffy smoke trail.
import * as THREE from 'three';
import { puffBall, rng, paint, shadeBottom } from './toy.js';

// Smoke and dust are see-through; confetti is solid.
const SMOKE = new Set(['#ece6da', '#8f8a86', '#e8dcc0']);
const p0 = c => (SMOKE.has(c) ? 0.5 : 1);

// Lumpy little cartoon clouds for the smoke trail: white on top, a soft grey underside.
export const cloudPuffs = () => [3, 8, 21].map(seed =>
  shadeBottom(paint(puffBall(0.8, 7, rng(seed), { detail: 2, spread: 0.85, squashY: 0.9 }), '#ffffff'), -0.7, 0.5, 0.78));

const near = new THREE.Vector3(), seg = new THREE.Vector3();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Puffs {
  // o.drag: share of a puff's speed kept after one second. spawn's `down` is a steady pull (m/s²), e.g. sinking smoke.
  // o.clearView: fade puffs that come close to the camera or sit between it and the plane. o.glow/glowK: self-lighting.
  constructor(scene, max = 80, geos = new THREE.IcosahedronGeometry(1, 1), o = {}) {
    const list = Array.isArray(geos) ? geos : [geos];
    this.drag = o.drag ?? 0.28; this.clearView = !!o.clearView;
    this.list = []; this.free = [];
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(list[i % list.length], new THREE.MeshLambertMaterial({
        color: '#ffffff', emissive: o.glow ?? '#777777', emissiveIntensity: o.glowK ?? 0.4, transparent: true, depthWrite: false, vertexColors: !!o.vertexColors }));
      m.visible = false; scene.add(m); this.free.push(m);
    }
  }
  spawn(pos, vel, color, size, life, grow = 1.8, down = null) {
    const m = this.free.pop(); if (!m) return;
    m.material.color.set(color); m.material.opacity = p0(color); m.visible = true; m.position.copy(pos);
    m.scale.setScalar(size * 0.4); m.rotation.set(Math.random() * 6.3, Math.random() * 6.3, 0);
    this.list.push({ m, vel: vel.clone(), size, life, t: 0, grow, o: m.material.opacity, down: down && down.clone() });
  }
  // view: { cam, target } world positions, used with clearView.
  step(dt, view) {
    const keep = Math.pow(this.drag, dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.m.visible = false; this.free.push(p.m); this.list.splice(i, 1); continue; }
      if (p.down) p.vel.addScaledVector(p.down, dt);
      p.m.position.addScaledVector(p.vel, dt); p.vel.multiplyScalar(keep);
      const s = p.size * (0.4 + p.grow * Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5));
      p.m.scale.setScalar(s);
      let a = p.o * (k > 0.55 ? (1 - k) / 0.45 : 1) * Math.min(1, p.t * 8);
      if (this.clearView && view) {
        // Distance from the puff to the camera→plane sight line, and to the camera itself.
        seg.subVectors(view.target, view.cam); const L = seg.length(); seg.divideScalar(L || 1);
        const along = Math.min(L, Math.max(0, near.subVectors(p.m.position, view.cam).dot(seg)));
        const off = near.addScaledVector(seg, -along).length();
        // ...and fade any puff close enough to the camera to fill a big part of the screen.
        // The chase camera flies down the trail, so puffs just below it would fill the bottom of the screen: fade them
        // out within ~6 puff sizes of the camera.
        a *= smooth(s * 0.9, s * 1.8 + 1.5, off) * smooth(s * 5.5, s * 11 + 4, p.m.position.distanceTo(view.cam))
          * (along < L ? smooth(0.5, 0.85, along / (L || 1)) : 1);   // puffs in the near half of the way to the plane hang below the view
      }
      p.m.material.opacity = a;
      p.m.visible = a > 0.01;
    }
  }
}
