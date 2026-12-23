// What a plane or a rocket does to a cloud it flies through: a chain of round openings along its path. Each opens within a second,
// stays, and closes again half a minute later. volume.js cuts them out of the clouds; the lumps of the cloud tear their edges.
// Everything lives in the clouds' own frame, so a hole drifts along with its cloud.
// The list of holes that open and close follows the bullet holes in smoke of https://orcenhaze.github.io/projects/procedural_smokes
// (after Acerola's CS2 smoke video); no code was taken.
import * as THREE from 'three';

const HOLES = 60, GAP = 9, STAY = 15, GONE = 30;    // at most; metres between them; seconds until one starts to close and until it is gone
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = () => new THREE.Vector3();

export class Wake {
  constructor(clouds) { this.clouds = clouds; this.holes = []; this.last = null; this.wasIn = 0; this.time = 0; }
  radius(h) { const t = this.time - h.t; return h.R * (0.35 + 0.65 * (1 - Math.exp(-t * 1.6))) * (1 - smooth(STAY, GONE, t)); }

  // Once a frame. flyer: { at: world position, size } or null.
  step(flyer, time, dt, toClouds) {
    this.time = time; if (flyer) this.follow(V().copy(flyer.at).applyQuaternion(toClouds), flyer.size || 1, dt); else this.last = null;
    while (this.holes.length && (time - this.holes[0].t > GONE || this.holes.length > HOLES)) this.holes.shift();
  }
  // Every GAP metres inside a cloud leave a hole.
  follow(p, size, dt) {
    const last = this.last, far = last ? last.distanceTo(p) : 0; if (!last || far > 90) { this.last = p.clone(); this.wasIn = this.clouds.density(p, this.time); return; }   // the first sight of it, or it was moved
    if (far < GAP) return; const d = V().copy(p).sub(last).divideScalar(far), side = V().set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    for (let s = GAP; s <= far; s += GAP) {
      const at = V().copy(last).addScaledVector(d, s), inside = this.clouds.density(at, this.time);
      if (inside > 0.02 || this.wasIn > 0.02) this.holes.push({ p: at.addScaledVector(side, 5 * size), t: this.time - (far - s) / Math.max(far / Math.max(dt, 0.008), 1), R: (23 + 9 * Math.random()) * size });
      this.wasIn = inside;
    }
    this.last = V().copy(last).addScaledVector(d, Math.floor(far / GAP) * GAP);
  }
}
