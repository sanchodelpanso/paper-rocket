// A rocket (or a piece of one) to look at in a "Why?" page: the parts of the real one (view/rocketView.js) standing on each other, with their flames.
// Its own frame: metres, y up through the nose, origin at its balance point. Put it into the page with show.g and its place, turn and size.
import * as THREE from 'three';
import { finY, makeStack, weigh } from '../sim/parts.js';

export class Ship {
  // ids: parts, bottom first · space: true for pages in the second scene (orbit, moon, round)
  constructor(view, ids, { space = false, fill } = {}) {
    const was = view.high; view.high = space; this.g = new THREE.Group(); this.body = new THREE.Group(); this.g.add(this.body); const S = makeStack(ids, fill), W = weigh(S.parts); this.parts = S.parts; this.h = S.h; this.W = W; this.items = S.parts.map(p => { const it = view.make(p.id); it.g.position.y = (p.id === 'fins' ? finY(S.parts, p) : p.y) - W.cm; this.body.add(it.g); return it; }); view.high = was;
    this.g.traverse(o => { if (o.isMesh) o.userData.shared = true; });   // the parts belong to the library: a page that ends must not throw them away
  }
  // power: 0 … 1 of the lowest engine (or of the part with this number), air: 1 at the ground, 0 in space
  fire(power, air, t, which = null) { this.items.forEach((it, i) => { for (const f of it.flames) f.set(which === null || which === i ? power : 0, air, t); }); }
  dispose() { for (const it of this.items) for (const f of it.flames) for (const m of f.shells) { m.userData.main.dispose(); m.userData.over.dispose(); } this.g.removeFromParent(); }
}
