// The parachutes of the game's own capsule for a page of the second scene: a small one, then three big ones, on one point (`g`). Metres of the capsule, drawn at half their size.
import * as THREE from 'three';
import { clamp, tall } from './_orbit.js';

export class Chutes {
  constructor(view, top) { const was = view.high; view.high = true; this.g = new THREE.Group(); this.g.position.y = top; this.l = [0, 1, 2, 3].map(i => { const o = new THREE.Group(), m = view.clone(i < 3 ? 'chute_main' : 'chute_small'); o.add(m); this.g.add(o); let c = null; m.traverse(x => { if (x.isMesh) { x.userData.shared = true; c = x; if (x.morphTargetInfluences) x.morphTargetInfluences = x.morphTargetInfluences.slice(); } }); return { o, c, i }; }); view.high = was; this.lie = 0; }
  // small, main: how far they are open (0 … 1), lie: 0 up in the air … 1 fallen over into the sea
  set(small, main, lie, t) {
    const big = tall() ? 0.3 : 0.38, lean = tall() ? 0.26 : 0.33;
    for (const { o, c, i } of this.l) {
      const f = i === 3 ? (main > 0.25 ? 0 : small) : main, on = f > 0.01 && lie < 0.99; o.visible = on; if (!on) continue; const a = i * 2.094 + 0.5, s = (i === 3 ? 0.9 : big) * (1 - 0.55 * lie), sway = Math.sin(t * 1.9 + i * 1.7) * 0.04; o.scale.set(s, s * (1 - 0.35 * lie), s); o.rotation.set(i === 3 ? 0 : Math.sin(a) * lean + sway, 0, (i === 3 ? 0 : -Math.cos(a) * lean) - lie * 1.35 + sway);
      const w = c?.morphTargetInfluences; if (w) { const b = Math.sin(t * 2.3 + i * 2) * 0.5, q = f * (1 - 0.7 * lie); w[0] = clamp(1 - q / 0.12, 0, 1); w[1] = clamp(Math.min(q / 0.12, 1 - (q - 0.12) / 0.3), 0, 1); w[2] = clamp(Math.min((q - 0.12) / 0.3, 1 - (q - 0.42) / 0.5), 0, 1); const e = clamp((q - 0.8) * 5, 0, 1); w[3] = Math.max(0, b) * e; w[4] = Math.max(0, -b) * e; }
    }
  }
}
