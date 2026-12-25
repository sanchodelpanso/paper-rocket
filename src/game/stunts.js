// Aerobatics: has she really flown all the way round? Watches the plane's body, so it works the same however she is flown, by the helper or by hand (trips/bcn.js uses it). Rules only: runs in Node, too.
//   roll: once round her own long axis · loop: up, over on her back, down and level again
import { clamp } from '../sim/planet.js';
import { dot, list } from './onSphere.js';

const D2R = Math.PI / 180;
export class Stunt {
  constructor() { this.reset(); }
  reset(kind = null) { this.kind = kind; this.turned = 0; this.still = 0; this.leg = 0; this.rounds = 0; this.k = 0; this.under = false; }
  // How far round she is with the trick that is asked for (0 … 1); `rounds` counts the finished ones since reset.
  feel(h, P) {
    const f = list(P.fwd), up = list(P.up), b = list(P.bup), nose = dot(f, up), top = dot(b, up), rate = this.kind === 'loop' ? dot(list(P.om), list(P.right)) / D2R : P.rollRate || 0;
    if (Math.abs(rate) < (this.kind === 'loop' ? 7 : 22)) this.still += h; else this.still = 0;
    if (this.still > 0.7 && top > 0.5) { this.turned = 0; this.leg = 0; this.under = false; return this.k = 0; }   // flying straight on: from the beginning
    if (this.kind === 'roll') {
      if (Math.abs(nose) < 0.82) this.turned += rate * h; this.under ||= top < -0.6; this.k = clamp(Math.abs(this.turned) / 340, 0, 1);
      if (this.under && this.k >= 1 && top > 0.75) { this.rounds++; this.turned = 0; this.under = false; }
    } else if (this.kind === 'loop') {
      this.turned = Math.max(0, this.turned + rate * h); const L = this.leg; if (L === 0 && Math.abs(dot(list(P.right), up)) > 0.6) this.turned = 0;   // a steep turn is no loop
      if (L === 0 && nose > 0.8) this.leg = 1; else if (L === 1 && top < -0.6) this.leg = 2; else if (L === 2 && nose < -0.75) this.leg = 3; else if (L === 3 && nose > -0.3 && top > 0.6) { this.rounds++; this.leg = 0; this.turned = 0; }
      this.k = clamp(this.turned / 350, [0, 0.2, 0.42, 0.68][L], [0.3, 0.55, 0.8, 1][L]);
    }
    return this.k;
  }
}
