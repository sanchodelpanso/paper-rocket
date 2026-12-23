// The place to splash down: a giant red and white life ring floating on the sea.
import * as THREE from 'three';
import { R, WATER } from '../sim/planet.js';

export class SeaRing {
  constructor(scene) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true })); this.mesh.visible = false; scene.add(this.mesh); this.key = ''; }
  // dir: unit vector to the middle (world), r: radius (m); null hides it
  set(dir, r = 230) {
    this.mesh.visible = !!dir; if (!dir) return; const key = dir.map(x => x.toFixed(6)).join(); if (key === this.key) return; this.key = key; const N = 160, M = 9, D = new THREE.Vector3(...dir), E = new THREE.Vector3(0.3, 0.1, 0.9).cross(D).normalize(), F = D.clone().cross(E), pos = [], col = [], idx = [], c = new THREE.Vector3(), out = new THREE.Vector3(), p = new THREE.Vector3(), O = D.clone().multiplyScalar(R), red = [0.8, 0.09, 0.06], white = [0.93, 0.9, 0.84], w = r * 0.045;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; out.copy(E).multiplyScalar(Math.cos(a)).addScaledVector(F, Math.sin(a)); c.copy(D).addScaledVector(out, r / R).normalize().multiplyScalar(R + WATER + w * 0.12); for (let j = 0; j < M; j++) { const b = j / (M - 1) * Math.PI; p.copy(c).addScaledVector(out, Math.cos(b) * w).addScaledVector(D, Math.sin(b) * w * 0.55).sub(O); pos.push(p.x, p.y, p.z); col.push(...(Math.floor(i / N * 16) % 2 ? red : white)); } if (i < N) for (let j = 0; j < M - 1; j++) { const k = i * M + j; idx.push(k, k + 1, k + M, k + 1, k + M + 1, k + M); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.position.copy(O); this.mesh.material.side = THREE.DoubleSide;
  }
}
