// Holds things that never move: the ground, the water, whatever grows and stands on it. Three.js works out the place of everything in the scene for every picture, and every pass
// walks past everything that is hidden; with 1,536 tiles that was most of what it did. Here nothing is worked out (what is held is in the world's own coordinates),
// and only what is shown at the moment is in `children`, so nobody walks past the rest.
import * as THREE from 'three';
export class Still extends THREE.Group {
  constructor() { super(); this.matrixAutoUpdate = false; this.all = new Set(); this.stale = false; }
  add(...os) { for (const o of os) { o.parent = this; this.all.add(o); if (o.visible) this.stale = true; } return this; }
  remove(...os) { for (const o of os) if (this.all.delete(o)) { o.parent = null; if (o.visible) this.stale = true; } return this; }
  show(o, on) { if (o.visible === on) return; o.visible = on; this.stale = true; }
  // After all of a picture's calls of `show`.
  sort() { if (!this.stale) return; this.stale = false; const c = this.children; c.length = 0; for (const o of this.all) if (o.visible) c.push(o); }
  updateMatrixWorld() {}
}
