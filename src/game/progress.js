// What the player has done, kept in this browser: stamps, best results, rocket builds, settings, and where he is right now (`at`, written by main.js every few seconds; saves.js).
// There can be several games. The one being played lies under KEY, the others are parked, each under a key of its own. "New game" on the title parks the old one; nothing is ever written over (ui/games.js).
import { STEPS, EXTRAS } from './steps.js';

const KEY = 'paperRocket.save', PARK = 'paperRocket.game.', PHOTO = 'paperRocket.photo.', MOST = 8;   // MOST: so many games at once
const blank = () => ({ v: 1, stamps: {}, best: {}, builds: {}, seen: {}, set: {}, last: null }), keys = () => { try { return Object.keys(localStorage); } catch { return []; } };
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

class Progress {
  constructor() {
    const d = read(KEY);
    this.d = d && d.v === 1 ? d : blank();
    for (const k of ['stamps', 'best', 'builds', 'seen', 'set']) this.d[k] ||= {}; this.d.game ||= { id: '1', made: Date.now(), used: Date.now(), time: 0 };   // time: seconds played
    // Stamps from before there was a journey (Mission 1 only).
    const old = read('paperRocket.m1'); if (old && !this.d.stamps.m1 && old.done) { this.d.stamps.m1 = { done: !!old.done, clean: !!old.clean, ace: !!old.ace }; this.save(); }
    this.all = typeof location !== 'undefined' && new URLSearchParams(location.search).has('all');
    this.dry = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev');   // opened by dev.html: nothing played there is kept
  }
  save() { if (!this.dry) this.write(KEY, this.d); }
  // A full store must never cost a stamp: then the photographs of the parked games go first, the oldest game's before the others'.
  write(key, d) {
    const text = JSON.stringify(d); for (let i = 0; i <= MOST; i++) { try { localStorage.setItem(key, text); return true; } catch { const g = this.games().filter(g => !g.now && keys().some(k => k.startsWith(PHOTO + this.album(g.id)))).pop(); if (!g) return false; this.burn(g.id); } } return false;
  }

  // ---------- Several games ----------
  // The first game's photographs have always been called paperRocket.photo.<mission>; those of the others carry the game's number.
  album(id = this.d.game.id) { return id === '1' ? '' : `${id}~`; }
  burn(id) { const a = PHOTO + this.album(id); for (const k of keys()) if (k.startsWith(a) && (id !== '1' || !k.includes('~'))) localStorage.removeItem(k); }
  // All of them, the one played last in front: [{ id, now, d }]
  games() { const l = [{ id: this.d.game.id, now: true, d: this.d }]; for (const k of keys()) if (k.startsWith(PARK)) { const d = read(k); if (d?.game && d.game.id !== this.d.game.id) l.push({ id: d.game.id, now: false, d }); } return l.sort((a, b) => b.now - a.now || b.d.game.used - a.d.game.used); }
  get empty() { return !Object.keys(this.d.stamps).length && !this.d.seen.opening && !this.d.at; }
  get full() { return this.games().length >= MOST; }
  // Put the present game aside and begin another. set: its settings (the language and the sound stay as they are). False: the store is full, and nothing has changed.
  fresh(set = {}) {
    const keep = {}; for (const k of ['lang', 'quiet']) if (this.d.set[k] !== undefined) keep[k] = this.d.set[k]; if (!this.empty) { if (this.full || !this.aside()) return false; }
    const ids = this.games().map(g => +g.id || 0), id = this.empty ? this.d.game.id : String(Math.max(...ids) + 1); this.d = { ...blank(), set: { ...keep, ...set }, game: { id, made: Date.now(), used: Date.now(), time: 0 } }; this.atWas = null; this.save(); return true;
  }
  aside() { return this.dry || this.write(PARK + this.d.game.id, this.d); }
  // Go on with a parked game.
  play(id) { const g = this.games().find(g => g.id === id && !g.now); if (!g || !this.empty && !this.aside()) return false; this.d = g.d; this.atWas = null; for (const k of ['stamps', 'best', 'builds', 'seen', 'set']) this.d[k] ||= {}; this.save(); if (!this.dry) try { localStorage.removeItem(PARK + id); } catch {} return true; }
  forget(id) { if (id === this.d.game.id || this.dry) return; this.burn(id); try { localStorage.removeItem(PARK + id); } catch {} }
  // Where he is, to go on from there. Written only when it has changed.
  here(at, secs = 0) { const g = this.d.game; g.time = Math.round((g.time + secs) * 10) / 10; const s = JSON.stringify(at ?? null); if (s === this.atWas) return; this.atWas = s; this.d.at = at ?? null; g.used = Date.now(); this.save(); }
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
  reset() { this.d = { ...blank(), game: this.d.game }; try { localStorage.removeItem('paperRocket.m1'); } catch {} this.save(); }
}
export const progress = new Progress();
