// Mission 1: To the Ice and Back. Take off near Buenos Aires, fly the hoops south along Patagonia
// to Antarctica, come home and land on the same strip. Beats, hoops, checkpoint, landing rules, stamps.
import { M1, R, inStrip, dirOfGeo } from '../sim/planet.js';

const kmh = P => P.speed * 3.6;
const lastHoop = () => M1.hoops.length - 1;

export const BEATS = [
  { id: 'start', note: 'Push the throttle up (hold Shift) to spin the propeller.', touch: 'Slide the throttle lever up to spin the propeller.', when: () => true },
  { id: 'rolling', note: 'Faster! Wait for the speed dial to turn green.', when: (m, P) => m.phase === 'ground' && !m.flown && kmh(P) > 35 },
  { id: 'green', note: 'Green! Lift the nose gently: pull back with {up}.', touch: 'Green! Drag the stick up gently to lift the nose.', when: (m, P) => m.phase === 'ground' && !m.flown && kmh(P) >= 88 },
  { id: 'air', note: 'You’re flying! Head south and aim for the dashed circle.', when: m => m.phase === 'air' },
  { id: 'home', note: 'Home! The strip is ahead. Throttle down and glide in.', when: m => m.next > lastHoop() && m.phase === 'air' },
  { id: 'flare', note: 'Nearly down: raise the nose a little and touch softly.', when: (m, P) => m.next > lastHoop() && m.phase === 'air' && inStrip(P.s, 0, { s0: M1.home.s0 - 260, s1: M1.home.s1 + 260 }) && P.agl < 12 },
  { id: 'brake', note: 'Touchdown! Throttle to zero (or hold B) to brake. Stop in the gold box for Ace.', when: m => m.phase === 'rollout' },
];

export const FAILS = {
  FLUTTERED: { stamp: 'FLUTTERED', why: 'The wing stalled and the plane dropped. When you’re slow, keep the nose lower.' },
  CRUMPLED: { stamp: 'CRUMPLED', why: 'Hit the ground too hard. Come down gently, slower than 3 m/s.' },
  RIDGE: { stamp: 'CRUMPLED', why: 'Flew into the hills. Climb earlier and watch the ground ahead.' },
  SPLASH: { stamp: 'SPLASH!', why: 'Into the sea! Keep some height over the water.' },
  MOWED: { stamp: 'MOWED THE MEADOW', why: 'Rolled off the strip. Pull the throttle to zero sooner so the brakes work, and steer to stay on it.' },
  BELLY: { stamp: 'BELLY FLOP', why: 'Landed with the wheels tucked away! Lower the gear (G) before you land, or turn the helpers on (H).' },
  OVERSTRESS: { stamp: 'WING SNAPPED', why: 'Pulled too hard: the wings bent past 9 g and broke. With the helpers off, pull gently at high speed.' },
  WRONG_FIELD: { stamp: 'WRONG FIELD', why: 'That’s a farm field, not a runway. Land on the grass strip by the garage.' },
};

// Hoop centres and facing directions (same rule as the view: along the path between neighbours).
export const HOOPS = (() => {
  const pts = [[0, 1, 0], ...M1.hoops.map(h => dirOfGeo(h.lat, h.lon)), [0, 1, 0]];
  return M1.hoops.map((h, i) => {
    const up = pts[i + 1], a = pts[i], b = pts[i + 2];
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const k = d[0] * up[0] + d[1] * up[1] + d[2] * up[2];
    d = [d[0] - up[0] * k, d[1] - up[1] * k, d[2] - up[2] * k]; const l = Math.hypot(...d);
    const r = R + h.alt;
    return { c: [up[0] * r, up[1] * r, up[2] * r], n: d.map(x => x / l), up };
  });
})();

export class Mission1 {
  constructor() { this.listeners = []; this.reset(); }
  get hour() { return 15 + this.t / 60; }   // the time of day at home (main.js sets the clock)
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }

  reset(keepCheckpoint = false) {
    const cp = keepCheckpoint ? this.checkpoint : null;
    this.phase = cp ? 'air' : 'ground';
    this.t = cp ? cp.t : 0; this.beat = cp ? BEATS.findIndex(b => b.id === 'air') : 0;
    this.rings = cp ? this.rings.slice() : M1.hoops.map(() => 'open');
    this.next = cp ? cp.next : 0; this.flown = !!cp;
    this.checkpoint = cp; this.result = null; this.fail = null;
    this.lastStall = -9; this.stopT = 0; this.prevSide = null; this.touch = null;
  }

  start(P) {
    const cp = this.checkpoint;
    if (cp) P.placeAt(cp.pos, cp.dir, cp.speed, 0.6);
    else P.place(M1.spawnS, { ground: true });
    this.prevSide = null;
    this.emit('note', cp ? { note: M1.hoops[this.next].note } : BEATS[this.beat]);
  }

  get over() { return !!(this.result || this.fail); }
  failWith(key, P) { if (this.over) return; this.fail = { key, ...FAILS[key] }; this.phase = 'failed'; this.emit('fail', this.fail); }

  tick(h, P) {
    if (this.over) return;
    this.t += h;
    // The next hoop: passed when the plane crosses its plane close to its centre.
    if (this.next <= lastHoop() && this.phase === 'air') {
      const H = HOOPS[this.next], dx = P.p.x - H.c[0], dy = P.p.y - H.c[1], dz = P.p.z - H.c[2];
      const side = dx * H.n[0] + dy * H.n[1] + dz * H.n[2], dist = Math.hypot(dx, dy, dz);
      if (this.prevSide != null && this.prevSide < 0 && side >= 0 && dist < 60) {
        const ok = Math.sqrt(Math.max(0, dist * dist - side * side)) < M1.ringR - 0.8;
        this.rings[this.next] = ok ? 'hit' : 'miss'; this.emit('ring', { i: this.next, ok, off: Math.round(Math.sqrt(Math.max(0, dist * dist - side * side))), up: Math.round((P.r - R) - M1.hoops[this.next].alt), hoop: M1.hoops[this.next] });
        if (this.next === M1.turn) {
          this.checkpoint = { pos: { x: P.p.x, y: P.p.y, z: P.p.z }, dir: { ...P.fwd }, speed: Math.max(42, P.speed), next: this.next + 1, t: this.t };
          this.emit('checkpoint');
        }
        this.next++; this.prevSide = null;
        if (this.next <= lastHoop()) this.emit('note', { note: M1.hoops[this.next].note });
        return;
      }
      // Flown past a hoop and on toward the next one: count it as missed and move on.
      const after = this.next < lastHoop() ? HOOPS[this.next + 1].c : [0, R, 0];
      const dNext = Math.hypot(P.p.x - after[0], P.p.y - after[1], P.p.z - after[2]);
      if (side > 20 && dist > 120 && dNext < dist) { this.rings[this.next] = 'miss'; this.emit('ring', { i: this.next, ok: false, hoop: M1.hoops[this.next] }); this.next++; this.prevSide = null; return; }
      this.prevSide = side;
    }
    if (P.stalled && this.phase === 'air' && P.agl > 0.8) this.lastStall = this.t;

    const c = P.contact;
    if (!P.assist && Math.abs(P.wingG ?? 0) > 9 && this.phase === 'air') return this.failWith('OVERSTRESS', P);
    if (c.hull && P.gear < 0.85 && P.agl < 1.5 && Math.abs(P.roll360 ?? 0) < 30 && P.vRad > -4) return this.failWith('BELLY', P);
    if (c.hull || c.wing) return this.failWith(this.t - this.lastStall < 1.6 ? 'FLUTTERED' : P.ground > 6 ? 'RIDGE' : 'CRUMPLED', P);
    if (this.phase === 'air' && P.r < R - 1.6 + 0.6) return this.failWith('SPLASH', P);    // touched the sea

    if (this.phase === 'ground') {
      if (P.airTime > 0.5 && P.agl > 2.5) { this.phase = 'air'; this.flown = true; this.emit('takeoff'); }
      else if (c.wheel && P.speed > 3 && !inStrip(P.s, P.w, M1.home)) return this.failWith('MOWED', P);
    }
    if (this.phase === 'air' && P.touchdown) {
      const d = P.touchdown.descent; this.touch = { descent: d, s: P.s };
      if (inStrip(P.s, P.w, M1.home)) {
        if (d > 3) return this.failWith('CRUMPLED', P);
        this.phase = this.next > lastHoop() ? 'rollout' : 'ground';
        if (this.phase === 'rollout') this.emit('touchdown', d);
      } else return this.failWith(P.ground > 6 ? 'RIDGE' : 'WRONG_FIELD', P);
    }
    if (this.phase === 'rollout') {
      if (!inStrip(P.s, P.w, M1.home) && P.speed > 2) return this.failWith('MOWED', P);
      if (P.airTime > 0.8 && P.agl > 2.5) this.phase = 'air';
      if (P.speed < 0.4) { this.stopT += h; if (this.stopT > 0.7) this.finish(P); } else this.stopT = 0;
    }
    for (let i = BEATS.length - 1; i > this.beat; i--) {
      if (BEATS[i].when(this, P)) { this.beat = i; this.emit('note', BEATS[i]); break; }
    }
  }

  // Where the aim marker points: the next hoop, then the home strip.
  target() {
    if (this.phase !== 'air') return null;
    if (this.next <= lastHoop()) return HOOPS[this.next].c;
    return [0, R + 2, 0];
  }

  finish(P) {
    const hits = this.rings.filter(r => r === 'hit').length;
    this.result = { done: true, clean: hits === M1.hoops.length, ace: P.s >= M1.ace.s0 && P.s <= M1.ace.s1 && Math.abs(P.w) <= M1.stripHalf,
      hits, total: M1.hoops.length, descent: this.touch ? this.touch.descent : 0, stopS: P.s, time: this.t };
    this.phase = 'done'; this.emit('done', this.result);
  }
}
