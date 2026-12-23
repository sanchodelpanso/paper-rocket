// The rocket on the pad: a list of cells, bottom first. A cell is a place in the plan (want), a part (has), or both. Empty places are clear glass
// shapes that hold up what stands above them. Heights come from the same rules as in the flight (sim/workshop.js).
import * as THREE from 'three';
import { PARTS } from '../sim/parts.js';
import { align, canStandIn, spotFor, tidy, MAX_H } from '../sim/workshop.js';
import { heights, makeGhost, setNext, thinOut, makeItem, spread, grip, mass, sizeOf } from './pieces.js';

export const DECK = 4;   // the pad's launch table over the ground
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), A = new THREE.Vector3(), Q = new THREE.Quaternion();

export class Stack {
  constructor(yard, plan) { this.yard = yard; this.plan = plan; this.cells = []; this.q = 0; this.qv = 0; this.gap = null; this.firm = false; this.T = null; this.lift = null; this.h = 0; this.fit = 0; for (const want of plan) this.cells.push(this.cell(want)); this.order = this.teach(); this.aim(true); }
  cell(want) { const c = { want, has: null, due: null, y: 0, ty: 0, v: 0, up: 0, ghost: null, box: new THREE.Group() }; if (want) { c.ghost = makeGhost(this.yard.view, want); this.yard.root.add(c.ghost); } this.yard.root.add(c.box); this.boxes(c); c.box.userData.drag = this.yard.work.hands(c); return c; }
  // The unseen boxes the pointer hits: a little wider than the part, for fat fingers.
  boxes(c) { const id = c.has?.id || c.due?.id || c.want; if (c.boxed === id || !id) return; c.boxed = id; for (const m of [...c.box.children]) { m.geometry.dispose(); m.removeFromParent(); } const s = sizeOf(this.yard.view, id), h = Math.max(0.7, s.top); if (id === 'booster') for (const x of [-1.7, 1.7]) grip(1.3, h, 1.4, c.box).position.x = x; else if (id === 'fins') for (const x of [-1.6, 1.6]) grip(1.1, h, 3, c.box).position.set(x, h / 2, 0); else grip(2.5, h, 2.5, c.box); }
  // The order in which the parts are asked for: from the bottom up, but side parts after the first thing they can hang on.
  // The boosters come last: until then the two arrows show what they are for.
  teach() { return this.teachFrom(this.cells); }
  get next() { return this.order.find(c => !c.has && !c.due) || null; }
  get full() { return this.order.every(c => c.has); }
  get exact() { return this.cells.every(c => c.want && c.has && c.has.id === c.want); }
  idOf(c) { return c.has?.id || c.due?.id || c.want; }
  ids() { return tidy(this.cells.filter(c => c.has).map(c => c.has), q => q.id).map(q => q.id); }
  get items() { return this.cells.filter(c => c.has).map(c => c.has); }
  // A rocket that is there from the start (after a failed flight).
  start(ids) { for (const c of this.cells) this.drop(c); this.cells = []; const list = this.plan.length ? align(ids, this.plan) : ids.map(id => ({ want: null, has: id })), used = []; for (const { want, has } of list) { const c = this.cell(want); if (has) { const q = this.yard.train.next(has), it = q || makeItem(this.yard.view, has); if (q) this.yard.train.take(q); else this.yard.root.add(it.g); this.set(c, it); } this.cells.push(c); used.push(c); } const pool = this.cells.slice(); this.order = this.plan.length ? this.teachFrom(pool) : []; this.aim(true); }
  teachFrom(cells) { const all = cells.filter(c => c.want), last = all.filter(c => c.want === 'booster'), own = all.filter(c => c.want !== 'booster'), out = []; let sides = []; for (const c of own) if (PARTS[c.want].side) sides.push(c); else { out.push(c); if (PARTS[c.want].prop && sides.length) { out.push(...sides); sides = []; } } return [...out, ...sides, ...last]; }

  // ---------- Heights ----------
  aim(now = false) {
    const list = this.cells.filter(c => !this.firm || c.has), ids = list.map(c => this.idOf(c)), g = this.gap; let k = -1; if (g) { k = g.before ? list.indexOf(g.before) : list.length; if (k < 0) k = list.length; ids.splice(k, 0, g.id); }
    const r = heights(ids); this.h = r.h; list.forEach((c, i) => { c.ty = r.ys[i + (g && i >= k ? 1 : 0)] + (g && i >= k && !PARTS[g.id].side ? 0.5 : 0); if (now) { c.y = c.ty; c.v = 0; } }); if (g) g.y = r.ys[k] + (PARTS[g.id].side ? 0 : 0.25); this.tall = heights(this.cells.filter(c => c.has || c.due).map(c => this.idOf(c))).h;
  }
  heightOf(c) { return c.ty; }
  // Is a real part standing over this place?
  above(c) { const i = this.cells.indexOf(c); return this.cells.slice(i + 1).some(q => q.has && !PARTS[q.has.id].side); }

  // ---------- Where a part can go ----------
  // Every place for it: an empty shape of the plan, or between any two parts. { slot } or { before }, with the height y of its middle.
  places(id) {
    const out = [], n = this.cells.length, side = i => PARTS[this.idOf(this.cells[i])].side, h = PARTS[id].h; this.cells.forEach(c => { if (!c.has && !c.due && (c.want === id || canStandIn(id, c.want))) out.push({ slot: c, pull: c.want === id ? 1.6 : 0.6 }); });
    if (PARTS[id].side) { this.cells.forEach((c, i) => { if (!c.has || side(i)) return; for (let j = i - 1; j >= 0 && side(j); j--) if (this.idOf(this.cells[j]) === id && (this.cells[j].has || this.cells[j].due)) return; out.push({ before: c, pull: 0 }); }); if (!n) out.push({ before: null, pull: 0 }); }
    else for (let i = 0; i <= n; i++) if (!i || !side(i - 1)) out.push({ before: this.cells[i] || null, pull: 0 });
    for (const p of out) { const ids = this.cells.map(c => this.idOf(c)); let k; if (p.slot) { k = this.cells.indexOf(p.slot); ids[k] = id; } else { k = p.before ? this.cells.indexOf(p.before) : n; ids.splice(k, 0, id); } p.y = heights(ids).ys[k] + h / 2; } return out;
  }
  // A tap: the part finds its place by itself. { slot } | { before } | { no: why }
  placeFor(id) {
    if (heights([...this.cells.filter(c => c.has || c.due).map(c => this.idOf(c)), id]).h > MAX_H + 0.01) return { no: 'tall' }; const free = this.cells.filter(c => !c.has && !c.due); let c = free.find(c => c.want === id); if (c) return { slot: c }; if (!PARTS[id].side) { c = free.find(c => c.want && canStandIn(id, c.want)); if (c) return { slot: c }; }
    const now = tidy(this.cells.filter(c => c.has || c.due).slice(), c => this.idOf(c)), i = spotFor(id, now.map(c => this.idOf(c))); if (PARTS[id].side && now.some((q, j) => this.idOf(q) === id && j === i)) return { no: 'twice' }; return { before: now[i] || null };
  }
  // Keep a place for a part that is on its way.
  book(p, item) { let c = p.slot; if (!c) { c = this.cell(null); this.cells.splice(p.before ? this.cells.indexOf(p.before) : this.cells.length, 0, c); const under = this.cells[this.cells.indexOf(c) - 1]; c.y = under ? under.y + (PARTS[this.idOf(under)].side ? 0 : PARTS[this.idOf(under)].h) : 0; } c.due = item; item.cell = c; this.gap = null; this.boxes(c); this.aim(); return c; }
  set(c, item) { c.has = item; c.due = null; item.cell = c; item.state = 'stack'; this.boxes(c); spread(item, 0); item.g.scale.setScalar(1); item.g.visible = true; this.aim(); }
  // Out it comes; its glass shape shows again, or the gap closes.
  out(item) { const c = item.cell; if (!c) return; c.has = c.due = null; item.cell = null; if (!c.want) { this.cells.splice(this.cells.indexOf(c), 1); this.drop(c); } else this.boxes(c); this.aim(); }
  drop(c) { c.ghost?.removeFromParent(); for (const m of c.box.children) m.geometry.dispose(); c.box.removeFromParent(); }

  // ---------- Every frame ----------
  hit(m) { this.qv += clamp(m / 700, 0.35, 2.2); }   // something heavy has landed: the stack gives a little
  update(dt, next) {
    this.qv += (-320 * this.q - 17 * this.qv) * dt; this.q = clamp(this.q + this.qv * dt, -0.05, 0.09); let clunk = 0;
    const L = this.lift, cut = L ? this.cells[L.i] : null; let up = L?.i === -1; for (const c of this.cells) { const e = c.ty - c.y; if (e > 0.001) { c.v = 0; c.y += e * (1 - Math.exp(-dt * 15)); if (c.ty - c.y < 0.004) c.y = c.ty; } else if (e < -0.001) { c.v -= 42 * dt; c.y += c.v * dt; if (c.y <= c.ty) { if (c.v < -1.5 && c.has) clunk = Math.max(clunk, -c.v); c.y = c.ty; c.v = 0; } } else { c.y = c.ty; c.v = 0; }
      c.box.position.set(0, DECK + c.y, 0); c.box.visible = !this.T; if (c.has && c.has.state === 'stack') this.pose(c.has, c.y + (up ? L.y : 0)); if (c === cut) up = true; if (c.ghost) { const j = this.yard.work.job, near = c.due && j?.item === c.due ? j.near || 0 : 0, on = !c.has && !this.firm && !this.hide && near < 1; c.ghost.visible = on; if (on) { c.ghost.position.set(0, DECK + c.y, 0); const hot = near > 0 ? 'near' : c === next || c === this.hot; if (c.lit !== hot) { c.lit = hot; if (!near) setNext(c.ghost, hot); } if (near) thinOut(c.ghost, 1 - near); } } }
    if (clunk) { this.hit(420 * Math.min(2, clunk / 5)); this.yard.thud(DECK + 0.1, Math.min(1, clunk / 8)); }
  }
  // Where a part of the rocket stands: on the pad, or turned with the whole rocket on the crane (T: { p: where its balance point is, q, cm })
  pose(it, y) { const T = this.T, q = this.q; if (T) { it.g.position.copy(A.set(0, y - T.cm, 0).applyQuaternion(T.q)).add(T.p); it.g.quaternion.copy(T.q); it.g.scale.setScalar(1); return; } it.g.position.set(0, DECK + y * (1 - q), 0); it.g.quaternion.copy(Q.identity()); it.g.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5); }
  dispose() { for (const c of this.cells) { c.has?.g.removeFromParent(); c.due?.g.removeFromParent(); this.drop(c); } this.cells = []; }
}
