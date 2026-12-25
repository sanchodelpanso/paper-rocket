// What the player has done, kept in this browser: stamps, best results, rocket builds and settings.
import { STEPS, EXTRAS } from './steps.js';

const KEY = 'paperRocket.save';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

class Progress {
  constructor() {
    const d = read(KEY);
    this.d = d && d.v === 1 ? d : { v: 1, stamps: {}, best: {}, builds: {}, seen: {}, set: {}, last: null };
    for (const k of ['stamps', 'best', 'builds', 'seen', 'set']) this.d[k] ||= {};
    // Stamps from before there was a journey (Mission 1 only).
    const old = read('paperRocket.m1'); if (old && !this.d.stamps.m1 && old.done) { this.d.stamps.m1 = { done: !!old.done, clean: !!old.clean, ace: !!old.ace }; this.save(); }
    this.all = typeof location !== 'undefined' && new URLSearchParams(location.search).has('all');
    this.dry = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev');   // opened by dev.html: nothing played there is kept
  }
  save() { if (!this.dry) try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch {} }
  stamps(id) { return this.d.stamps[id] || {}; }
  done(id) { return !!this.stamps(id).done; }
  // Add stamps (never takes one away). best: numbers to remember, with a rule per name: { time: 'min', height: 'max' }.
  award(id, got, best = null, rule = {}) {
    const s = this.d.stamps[id] ||= {}, fresh = []; for (const k of ['done', 'clean', 'ace']) if (got[k] && !s[k]) { s[k] = true; fresh.push(k); }
    if (best) { const b = this.d.best[id] ||= {}; for (const k in best) if (Number.isFinite(best[k]) && (b[k] == null || (rule[k] === 'min' ? best[k] < b[k] : best[k] > b[k]))) b[k] = best[k]; }
    this.d.last = id; this.save(); return fresh;
  }
  // A step opens when the one before it is done, a mission beside the journey after the step it names; the passport switch (or ?all) opens everything.
  open(id) { const i = STEPS.findIndex(s => s.id === id), x = i < 0 && EXTRAS.find(s => s.id === id); if (x) return this.all || !!this.d.set.all || this.done(id) || this.done(x.after); return i <= 0 || this.all || !!this.d.set.all || this.done(id) || this.done(STEPS[i - 1].id) || (id === 'm1'); }
  next() { return STEPS.find(s => !this.done(s.id)) || null; }
  get count() { let n = 0; for (const s of STEPS) for (const k of ['done', 'clean', 'ace']) if (this.stamps(s.id)[k]) n++; return n; }
  get finished() { return STEPS.every(s => this.done(s.id)); }
  // Free flight keeps records instead of stamps. Returns the mark that stood before (undefined: this is the first one).
  record(id, key, v, low = false) { const b = (this.d.best.free ||= {})[id] ||= {}, old = b[key]; if (old === undefined || (low ? v < old : v > old)) { b[key] = v; this.save(); } return old; }
  get(k, dflt) { return this.d.set[k] ?? dflt; }
  set(k, v) { this.d.set[k] = v; this.save(); }
  seen(k) { const s = !!this.d.seen[k]; if (!s) { this.d.seen[k] = 1; this.save(); } return s; }
  build(id, v) { if (v !== undefined) { this.d.builds[id] = v; this.save(); } return this.d.builds[id]; }
  reset() { this.d = { v: 1, stamps: {}, best: {}, builds: {}, seen: {}, set: {}, last: null }; try { localStorage.removeItem('paperRocket.m1'); } catch {} this.save(); }
}
export const progress = new Progress();
