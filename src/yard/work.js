// Moving parts about: tapped ones go by crane, one after the other; carried ones hang under the finger; parts taken off float home to their wagon.
import * as THREE from 'three';
import { PARTS } from '../sim/parts.js';
import { spread, mass, holdOf } from './pieces.js';
import { DECK } from './stack.js';
import { CX, CZ, HANG, SLING } from './crane.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = t => t * t * (3 - 2 * t), lerp = (a, b, k) => a + (b - a) * k, P = new THREE.Vector3(), H = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3();
const T1 = 0.19, T2 = 0.8;   // of a flight's time: the hook has the part; it is over its place

export class Work {
  constructor(yard) { this.yard = yard; this.queue = []; this.homes = []; this.job = null; this.held = null; this.fast = 1; }
  get busy() { return !!(this.job || this.queue.length || this.held); }
  get idle() { return !this.busy && !this.homes.length; }

  // ---------- By crane ----------
  // A tapped part. Its place is kept from this moment, so the next tap can come at once.
  pick(item) {
    const Y = this.yard, p = Y.stack.placeFor(item.id); if (p.no) { Y.refuse(p.no, item); return false; } Y.train.take(item); item.state = 'due'; Y.stack.book(p, item); this.queue.push(this.flight(item)); return true;
  }
  flight(item) { return { item, c: item.cell, t: 0, k: 0, from: null, sec: 1.02, side: !!PARTS[item.id].side, over: PARTS[item.id].cover ? 2.9 : 0.6 }; }
  // One step of the flight of a part.
  fly(j, dt) {
    const Y = this.yard, { item, c } = j, S = item.size, g = item.g, crane = Y.crane; j.t += dt * this.fast * (1 + 0.55 * this.queue.length); const u = Math.min(1, j.t / j.sec), y1 = DECK + c.ty; j.near = clamp((u - 0.55) / 0.25, 0, 1); const hangs = q => H.set(q.x, q.y + S.top + HANG + SLING, q.z);
    if (!j.from) { j.from = g.position.clone(); j.a0 = g.rotation.y; j.hook = crane.at.clone(); j.under = Y.stack.above(c); if (j.under) j.over = 0.1; j.hand = !!j.short; Y.page.play('servo', 0.13, 1.35); }
    if (u < T1 && !j.hand) { const k = u / T1, e = smooth(k); if (item.wagon && !j.gone) { const f = Y.train.seatAt(item.wagon, item.seat, S); j.from.copy(f.p); j.a0 = f.a; } P.copy(j.from); P.y += 0.22 * Math.sin(Math.min(1, k * 1.6) * Math.PI); g.position.copy(P); g.rotation.set(0, j.a0, 0); g.scale.setScalar(1); hangs(j.from); crane.to(O.copy(j.hook).lerp(H, e)); return false; }
    if (!j.gone) { j.gone = true; Y.page.play('click', 0.35, 0.8); const p = j.from; j.r0 = Math.hypot(p.x - CX, p.z - CZ); j.b0 = Math.atan2(-(p.z - CZ), p.x - CX); j.r1 = Math.hypot(CX, CZ); j.b1 = Math.atan2(CZ, -CX); let d = j.b0 - j.b1; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; j.b0 = j.b1 + d; j.lift = Math.max(0.6, Math.min(3, y1 + j.over - p.y)); }
    const k = clamp((u - (j.hand ? 0 : T1)) / (T2 - (j.hand ? 0 : T1)), 0, 1), e = j.hand ? smooth(k) : k * k * k * (k * (k * 6 - 15) + 10), low = clamp((u - T2) / (1 - T2), 0, 1);
    const b = lerp(j.b0, j.b1, e), r = lerp(j.r0, j.r1, e); if (j.hand) { P.x = lerp(j.from.x, 0, e); P.z = lerp(j.from.z, 0, e); } else P.set(CX + Math.cos(b) * r, 0, CZ - Math.sin(b) * r);
    const up = 1 - (1 - Math.min(1, k * 1.7)) ** 3; P.y = lerp(j.from.y, y1 + j.over, up) - j.over * low * low; if (j.side) spread(item, j.hand ? lerp(j.wide ??= item.wide || 0, 1, Math.min(1, k * 4)) * (1 - low * low) : lerp(j.wide ??= item.wide || 0, 1, smooth(clamp((u - T1) / 0.2, 0, 1))) * (1 - low * low)); const loose = 1 - smooth(clamp((u - 0.62) / 0.3, 0, 1)); g.position.copy(P); g.position.x += crane.s.x * loose; g.position.z += crane.s.z * loose; g.rotation.set(0, j.a0 * (1 - e), 0); if (loose > 0) { crane.lean(g); g.rotation.z *= loose; g.rotation.x *= loose; } g.scale.setScalar(1);
    const far = Math.hypot(P.x, P.z); if (!(j.under && far < 2.7)) crane.to(hangs(P), low > 0.92 ? null : { ...j.hold ||= holdOf(item.id, S.r), a: g.rotation.y }); if (u < 1) return false; this.land(item, c); return true;
  }
  land(item, c) {
    const Y = this.yard, m = mass(item.id); Y.stack.set(c, item); c.y = c.ty; c.v = 0; if (item.id === 'fins') for (let i = 0; i < 3; i++) setTimeout(() => !Y.page.dead && Y.page.play('tick', 0.3, 1.1 + i * 0.12), i * 45); Y.stack.hit(m); Y.thud(DECK + c.ty + (PARTS[item.id].side ? 0.6 : 0), clamp(m / 1200, 0.35, 1)); Y.landed(item, c);
  }

  // ---------- By hand ----------
  hands(c) {
    const W = this; let far = 0, on = false; const Y = this.yard;
    return { can: () => Y.canTouch(c), start() { far = 0; on = false; }, move(p, dx, dy) { if (on) return W.carry(p); far += Math.hypot(dx, dy); if (far > 9 && c.has && c.has.state === 'stack') { const it = c.has, y = it.g.position.clone(); Y.stack.out(it); on = true; W.lift(it, y); } }, end(p, tap) { if (on) return W.release(p); if (tap || far < 9) Y.tapCell(c); } };
  }
  // From the wagon into the hand: only if there is room for it.
  grab(item) { const Y = this.yard; if (this.held || this.job) return false; Y.train.take(item); this.lift(item, item.g.position.clone()); return true; }
  lift(item, p) { const Y = this.yard; item.state = 'hand'; this.held = { item, p, k: 0, c: null }; Y.page.play('click', 0.4, 0.9); Y.changed(null, true); this.carry(); }
  // Where the finger points: near the train the part is over the train, higher up it is in front of the rocket.
  carry() {
    const h = this.held, Y = this.yard, e = Y.last; if (!h || !e) return; Y.aim(e); O.copy(Y.ray.ray.origin).applyMatrix4(Y.inv); D.copy(Y.ray.ray.direction).transformDirection(Y.inv); const at = z => P.copy(O).addScaledVector(D, (z - O.z) / D.z), y0 = at(21).y, k = smooth(clamp((y0 - 2.4) / 4.2, 0, 1)), z = lerp(21, 2.9, k); at(z); const mid = (h.item.size.top + h.item.size.foot) / 2, up = e.pointerType === 'touch' ? 1.6 : 0; h.to = (h.to || new THREE.Vector3()).set(P.x, Math.max(P.y + up - mid, z > 12 ? 0.6 : DECK - 3 + 0.2), z);
    let c = null; if (k > 0.35 && Math.abs(P.x) < 4.6) { let best = 1e9; const y = P.y + up - DECK; for (const q of Y.stack.places(h.item.id)) { const d = Math.abs(q.y - y) - q.pull; if (d < best) { best = d; c = q; } } }
    const same = c && h.c && c.slot === h.c.slot && c.before === h.c.before; if (!same && (c || h.c)) { h.c = c; Y.stack.hot = c?.slot || null; Y.stack.gap = c && !c.slot ? { id: h.item.id, before: c.before } : null; Y.stack.aim(); if (c) Y.page.play('tick', 0.3); }
  }
  release() {
    const h = this.held, Y = this.yard; this.held = null; if (!h) return; Y.stack.hot = null; Y.stack.gap = null; const it = h.item; if (h.c) { const fit = Y.stack.placeFor(it.id); if (fit.no === 'tall') { Y.stack.aim(); Y.refuse('tall', it); return this.home(it); } if (!Y.stack.cells.includes(h.c.slot || h.c.before) && (h.c.slot || h.c.before)) return this.home(it); it.state = 'due'; it.wagon = null; Y.stack.book(h.c, it); const j = this.flight(it); j.short = true; j.sec = 0.42; this.queue.unshift(j); } else { Y.stack.aim(); this.home(it); } }

  // ---------- Home to the wagon ----------
  // extra: one that was only made to be looked at; it shrinks away
  home(item, extra = false) {
    const Y = this.yard, w = Y.train.wagonOf(item.id); item.state = 'home'; const j = w && !extra ? Y.train.freeSeat(w) : -1; if (w && j >= 0) { w.items[j] = item; item.wagon = w; item.seat = j; } const h = { item, w, seat: Math.max(0, j), gone: !w || j < 0, t: 0, p: item.g.position.clone(), wide: item.wide || 0, r: item.g.rotation.clone() }; this.homes.push(h); return h;
  }
  off(item) { const Y = this.yard; if (item.state !== 'stack') return; Y.stack.out(item); Y.page.play('decouple', 0.22, 1.5); this.home(item); Y.changed(null); }
  flyHome(h, dt) {
    const Y = this.yard, it = h.item; h.t += dt * Math.max(1, this.fast * 0.8); const u = Math.min(1, h.t / 0.62), e = smooth(u), f = h.w ? Y.train.seatAt(h.w, h.seat, it.size) : { p: P.set(0, 2, 21), a: 0 }, side = PARTS[it.id].side; if (side) { const out = u < 0.3 ? lerp(h.wide, 1, u / 0.3) : u > 0.75 ? lerp(1, it.id === 'booster' ? -1 : 0, (u - 0.75) / 0.25) : 1; spread(it, out); }
    const z = side ? smooth(clamp((u - 0.22) / 0.78, 0, 1)) : e; it.g.position.set(lerp(h.p.x, f.p.x, z), lerp(h.p.y, f.p.y, e) + Math.sin(u * Math.PI) * 1.5, lerp(h.p.z, f.p.z, z)); it.g.rotation.set(h.r.x * (1 - e), lerp(h.r.y, f.a, e) + Math.sin(u * Math.PI) * 0.5, h.r.z * (1 - e)); it.g.scale.setScalar(h.gone ? 1 - 0.75 * u * u : 1); if (u < 1) return false; if (h.gone) it.g.removeFromParent(); else { it.state = 'train'; it.spin = 0; Y.train.dirty = true; } Y.page.play('pop', 0.25, 0.8); return true;
  }

  update(dt) {
    const Y = this.yard; if (this.held) { const h = this.held, g = h.item.g, k = 1 - Math.exp(-dt * 22); h.p.lerp(h.to || h.p, k); g.position.copy(h.p); g.position.x += Y.crane.s.x * 0.8; g.position.z += Y.crane.s.z * 0.4; g.rotation.set(0, g.rotation.y * (1 - k * 0.4), 0); Y.crane.lean(g); g.scale.setScalar(1); g.visible = true; if (h.item.pair) spread(h.item, lerp(h.item.wide ?? -1, 0.25, k)); Y.crane.to(H.set(h.p.x, h.p.y + h.item.size.top + HANG + SLING, h.p.z), h.hold ||= holdOf(h.item.id, h.item.size.r)); }
    else if (this.job || this.queue.length) { this.job ||= this.queue.shift(); if (this.fly(this.job, dt)) { this.job = null; if (this.queue.length) this.fly(this.job = this.queue.shift(), 0); } } else Y.crane.idle(dt);
    for (const j of this.queue) if (!j.from && j.item.wagon) { const f = Y.train.seatAt(j.item.wagon, j.item.seat, j.item.size); j.item.g.visible = true; j.item.g.position.copy(f.p); j.item.g.position.y += 0.12 + 0.05 * Math.sin(performance.now() * 0.02); j.item.g.rotation.set(0, f.a, 0); }
    this.homes = this.homes.filter(h => !this.flyHome(h, dt));
  }
  // Whatever is still in the air is where it should be, now (before a launch or on the way out).
  settle() { if (this.held) this.release(); for (const j of [this.job, ...this.queue]) if (j) { this.yard.stack.set(j.c, j.item); j.c.y = j.c.ty; } this.job = null; this.queue = []; for (const h of this.homes) this.flyHome(h, 9); this.homes = []; }
}
export { DECK };
