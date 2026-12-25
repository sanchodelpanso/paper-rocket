// The engine: the racer's own radial engine, cut open. "Seven sparks".
// The top piston in your hand: suck, squeeze, light it, blow out the smoke. Then the spark is the whole game: one pot, whenever the ring closes. Then three, then all seven, in the order in which such an engine really fires
// (1, 3, 5, 7, 2, 4, 6: always over one pot). Every bang is a drum and a note, and together they are a tune. A missed pot falls asleep and leaves a hole in the tune until it is caught again.
// Every spark makes her faster, until no hand can follow and the magneto takes over. All gas, fire and push in the top pot come from sim/cylinder.js; the beat is the angle of the crank.
import * as THREE from 'three';
import { Cylinder, crownAt, crownRate, strokeAt, wrap, CYL } from '../../sim/cylinder.js';
import { EngineRig, GasView, FIRING } from '../engineRig.js';
import { Trail } from '../../why/lines.js';
import { mesh, paint, matte } from '../things.js';
import { narrator } from '../../story/narrator.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, D = Math.PI / 180, TAU = Math.PI * 2, SC = 0.4, AT = new THREE.Vector3(0, 2.55, 5.2);
const WORDS = ['Suck', 'Squeeze', 'Bang', 'Blow'], BEST = 332, INERTIA = 0.9, RUB = 0.06, AIRDRAG = 0.014;
// The spark game. A beat is the turn of the crank from one pot's spark to the next: seven of them in the four strokes (two turns).
const BEAT = 720 / 7, SLOW = 0.42, FAST = 1.3, UP = 0.0115, SELF = 0.0025, DOWN = 0.03, ROW = 30, LONG = 30;   // SLOW, FAST: turns a second at the start, and where the magneto takes over · UP, DOWN: what a spark in time gives and a missed one costs, SELF: every beat · ROW: in a row for the ace · LONG: seconds after which the magneto comes in any case
const DUSK = new THREE.Color('#4a6cb0');
const TUNE = [262, 392, 330, 440, 392, 330, 294], KEY = 2 ** (2 / 12);   // one note for each pot, in the order they fire; a whole round without a miss lifts the tune by one step

export default {
  title: 'The engine', models: ['engine_radial'],
  view: { at: [0, 2.6, 5], w: 5.6, h: 4.9, az: -14, el: 5, fov: 36 },
  build(L) {
    const M = L.models.engine_radial; if (!M) throw new Error('no engine model'); L.add(M.root); M.root.visible = true; const rig = new EngineRig(M, AT, SC), phone = Math.min(innerWidth, innerHeight) < 520, touch = matchMedia('(pointer: coarse)').matches;
    stand(L.set); const C = new Cylinder(phone ? { h: 0.0625, gap: 0.052, max: 2600 } : {}); C.mix = 0; const gas = new GasView(L.fx, rig, C); L.G.box = 4.2; L.G.focus.set(0, 2.9, 5).applyMatrix4(L.G.M);
    const P = (u, v, d = 0) => rig.place(u, v, d), tall = () => innerWidth < innerHeight, V = (w, h, tw, th, o = {}) => tall() ? { at: [-0.02, 3.72, 5.15], w: tw, h: th, az: -5, el: 4, fov: 30, ...o, ...(o.tall || {}) } : { at: [-0.10, 3.72, 5.15], w, h, az: -7, el: 4, fov: 30, ...o };
    const S = { deg: 0, w: 0, turn: 0, hand: null, keyY: 0, sparkAt: -1, bangs: 0, perfect: 0, auto: false, run: false, rps: 0.9, to: null, work: 0, last: [], cycleWork: 0, power: 0, load: 1, stroke: -1, idle: false, died: 0, kick: false, steps: 0, ms: 3, pace: 1, stop: null, beat: 0, g: null, best: 0, top: 0 };   // stop: where the crank is held · to: the speed it is being brought to · g: the spark game, beat: its clock (0: pot 1 fires)
    const view = () => V(2.25, 1.28, 1.02, 1.5), near = () => V(1.35, 0.8, 0.8, 1.1, { at: [0.02, 3.84, 5.15] }), whole = { at: [0, 2.62, 5], w: 4.6, h: 4.2, az: -7, el: 3, fov: 36 }, tell = (id, html) => { const t = narrator.say(id); L.say(html || t); }, said = (sec = 1.2) => (narrator.over && L.st > sec) || (S.hurry && L.st > 0.8);

    // ---------- Controls ----------
    const spark = () => {
      if (L.dead) return; if (S.g) return strike(); if (!S.canSpark || (S.sparkAt >= 0 && L.t - S.sparkAt < 0.3)) return; if (S.starter) { L.pop('Wait for the starter!', P(0, 3.95), 'bad'); return; } fire(); S.onSpark?.(S.deg);
    }, fire = (n = 26) => { S.sparkAt = L.t; C.spark(); gas.burst(0, CYL.plug[1] - 0.02, n, { speed: 2.6, life: 0.22, r: 0.010, c: [0.85, 0.95, 1] }); L.play('spark', n > 20 ? 0.5 : 0.2, 1.1); };
    const sparkB = L.button('right', { label: 'Spark!', key: 'Space', kind: 'gold big', hold: true, onDown: () => spark() });   /* hold: it fires on the way down, not when the finger lifts */ L.show(sparkB, false);
    const onDown = e => { if (e.target !== L.G.canvas) return; if (S.g || S.canSpark) spark(); else S.hurry = true; }; addEventListener('pointerdown', onDown);   // a thumb anywhere on the picture will do as well
    // The piston in your hand.
    let ppm = 300; const crown = () => crownAt(S.deg), hold = v => { if (v && !S.grip) { S.grip = L.grip('piston', () => P(0, crown() - 0.16, -0.02), { start: () => { ppm = L.G.screen(P(0, 3)).y - L.G.screen(P(0, 4)).y; S.hand = { y: crown() }; }, move: (dx, dy) => { if (S.hand) S.hand.y = clamp(S.hand.y - dy / ppm, 1.85, 3.3); }, end: () => { S.hand = null; S.onLetGo?.(); } }); } else if (!v && S.grip) { L.untag('piston'); S.grip = null; S.hand = null; } };
    const aim = v => { if (v && !S.aim) { S.aim = L.tag('aim', '', () => P(CYL.plug[0], CYL.plug[1] - 0.03, 0), { side: 'c', gap: 0 }); S.aim.e.className = 'gl-aim'; } else if (!v && S.aim) { L.untag('aim'); S.aim = null; } };
    const swing = (deg, w) => { S.deg = wrap(deg); C.deg = S.deg; S.w = w; };

    // ---------- The crank ----------
    const step = dt => {
      const r = crownRate(S.deg), y = crown(); let T = C.torque * (S.load ?? 1), w = S.w; const kd = L.ks, held = S.grip && (kd.has('ArrowDown') || kd.has('KeyS') ? -1 : kd.has('ArrowUp') || kd.has('KeyW') ? 1 : 0);
      if (held) { S.keyed = true; S.hand ||= { y }; S.hand.y = clamp(S.hand.y + held * 1.5 * dt, 1.85, 3.3); } else if (S.keyed && !held) { S.keyed = false; S.hand = null; S.onLetGo?.(); }
      if (S.hand) { const F = clamp((S.hand.y - y) * 46, -11, 11) - r * w * 3.2, dead = Math.abs(Math.sin(S.deg * D)) < 0.24, down = strokeAt(S.deg) % 2 === 0, over = down && S.deg % 180 > 125 && S.hand.y > y + 0.03; T += over ? (2.4 - w) * 5 : F * r - w * 0.7; /* over: pushed up again a little before it was quite down. The propeller's swing carries it over the lowest point; without that the crank turned backwards, and nothing went on */ if (!over && dead && ((down && S.deg % 360 > 90 && S.hand.y < y + 0.02) || (!down && S.deg % 360 > 270 && S.hand.y > y - 0.02) || (S.deg % 180 < 14 && w > -0.5 && Math.abs(S.hand.y - y) > 0.05))) T += (1.7 - w) * 2.4; }   // rolls over the dead ends by itself, as the heavy propeller does
      T -= Math.sign(w) * Math.min(Math.abs(w) * INERTIA / dt * 0.5, RUB * (S.hand ? 2 : S.brake || 1)) + AIRDRAG * w * Math.abs(w) * (S.drag || 1); w += T / INERTIA * dt; if (S.run) w += (S.rps * S.pace * Math.PI * 2 - w) * Math.min(1, dt * 9); if (S.starter) w += (7 - w) * Math.min(1, dt * 7); else if (S.help && S.skips < 2 && S.deg > 180 && S.deg < BEST + 14 && w > 0) w = Math.max(w, 1.3);   /* the heavy propeller carries it over one missed spark */ w = clamp(w, -14, 14); S.w = w;
      const a = S.deg, dd = w * dt / D; if (a < 320 && a + dd >= 320) S.ratio = C.mixC; if (S.auto && a < BEST && a + dd >= BEST) { S.onFire?.(); C.spark(); S.sparkAt = L.t; gas.burst(0, CYL.plug[1] - 0.02, 14, { speed: 2.2, life: 0.18, r: 0.009, c: [0.85, 0.95, 1] }); }
      C.step(dt, dd); S.deg = C.deg; S.turn += dd; if (S.g) S.beat += dd / BEAT; if (S.starter && (S.starter += dd) > 60 && S.deg > 12 && S.deg < 60) { S.starter = 0; S.w = 2.9; S.skips = 0; S.had = S.bangs; } S.work += C.torque * dd * D; if (w > 0 && S.deg < a - 300) { S.cycleWork = S.work; S.work = 0; S.last.push(S.cycleWork); if (S.last.length > 2) S.last.shift(); S.onCycle?.(S.cycleWork); S.skips = S.had === S.bangs ? S.skips + 1 : 0; S.had = S.bangs; }
      if (C.burning > 25 && !S.lit) { S.lit = true; const p = clamp(C.inC / 700, 0.3, 1); L.play('whoomph', S.run ? 0.14 : 0.62 * p, S.run ? 1.5 : 0.9 + 0.2 * p); L.play('backfire', S.run ? 0.05 : 0.22 * p, 0.7); L.rig.shake = S.run ? 0.12 : 0.9; S.onBang?.(); } if (C.burning === 0 && S.lit) S.lit = false;
      const st = strokeAt(S.deg); if (st !== S.stroke) { S.stroke = st; S.onStroke?.(st, w); if (!S.run) { if (st === 0 && w > 0) L.play('puff', 0.16, 1.5); if (st === 3 && w > 0 && C.meanHeat > 1.5) L.play('puff', 0.3, 0.9); } }
    };
    const words = () => { if (S.wst === S.stroke && S.wb === S.bangs && S.wo === S.of) return; S.wst = S.stroke; S.wb = S.bangs; S.wo = S.of; L.score(WORDS.map((n, i) => `<b class="st${i === S.stroke ? ' on' : ''}" data-i="${i}">${n}</b>`).join('') + (S.of ? `<em>${S.bangs}<small> of ${S.of}</small></em>` : '')); };
    const pushTag = () => { const p = C.press; if (S.showPush && p > 1.25) L.tag('push', `${p < 9.95 ? p.toFixed(1) : p.toFixed(0)}×<small>air pressure</small>`, () => P(0.53, 3.02, 0), { side: 'r', col: p > 9 ? '#ffb27a' : '#ff9d84' }).fit = true; else L.untag('push'); };
    // The starter turns the engine right through: the old gas is blown out and fresh air and petrol come in. Then it lets go. (With the old gas in it, an engine that has stopped once would hardly ever run again.)
    const start = () => { S.starter = 1; S.kick = false; L.play('starter', 0.35, 1.3); };
    const judge = deg => { const dt = (deg - BEST) * D / Math.max(0.8, S.w), a = Math.abs(dt); if (a < 0.062) { S.perfect++; L.pop('Perfect!', P(0, 3.95)); return 2; } if (a < 0.15) { L.pop(dt < 0 ? 'Good, a bit early' : 'Good, a bit late', P(0, 3.95)); return 1; } L.pop(dt < 0 ? 'Too early!' : 'Too late!', P(0, 3.95), 'bad'); return 0; };

    // ---------- Seven pots ----------
    // In the order they fire. Each has a lamp at its end (gold: awake), a flash, and its own note.
    const pots = FIRING.map((c, k) => {
      const g = (c - 1) * TAU / 7, su = Math.sin(g), cv = Math.cos(g), at = (r, d = 0) => P(su * r, cv * r, d), lamp = mesh(new THREE.SphereGeometry(0.095, 18, 14), matte('#5a5f69', { emissive: '#ffb52e', emissiveIntensity: 0 }), L.set, false), foot = mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.06, 16), paint('#d9a441', { metalness: 0.5, roughness: 0.3 }), L.set, false), flash = mesh(new THREE.SphereGeometry(0.5 * SC, 16, 12), matte('#ffcf5a', { emissive: '#ff9a2a', emissiveIntensity: 1.4, transparent: true, opacity: 0, depthWrite: false }), L.set, false);
      lamp.position.copy(at(4.85, -0.3)); foot.position.copy(at(4.68, -0.3)); foot.rotation.z = -g; flash.position.copy(at(3.75, -0.35)); flash.visible = lamp.visible = foot.visible = false; const skin = []; M.nodes[`cyl_${c}`]?.traverse(o => { if (o.isMesh) { const own = o.material, m = own.clone(); m.userData = { ...own.userData }; o.material = m; skin.push({ o, own, m, c: own.color.clone() }); } }); return { c, k, at, su, cv, lamp, foot, flash, skin, f: 0, lit: 0, day: 1, awake: false };   // skin: its own paint, so that it can be dark while it sleeps
    }), potOf = n => pots[((n % 7) + 7) % 7], awake = () => pots.filter(p => p.awake).length;
    const runner = mesh(new THREE.SphereGeometry(0.05, 14, 10), matte('#fff3c4', { emissive: '#ffd24a', emissiveIntensity: 1.6 }), L.set, false), tailT = L.fx.add(new Trail(L.fx, { color: '#ffd24a', w: 0.030, px: 2, max: 260, fade: 2.6, alpha: 0, order: 4 })), star = L.fx.add(new Trail(L.fx, { color: '#ffe08a', w: 0.034, px: 2.5, max: 400, alpha: 0, order: 4 })); runner.visible = false;
    star.set(Array.from({ length: 8 * 24 - 23 }, (_, i) => { const a = potOf(Math.floor(i / 24)).at(3.6, -1.5), b = potOf(Math.floor(i / 24) + 1).at(3.6, -1.5), q = a.lerp(b, i % 24 / 24); return [q.x, q.y, q.z]; }));
    // A bang is a drum and a note. A missed one is a hole in the tune.
    const drum = (k, vol = 1) => {
      const s = L.G.sound, c = s.ctx; if (!c || s.muted) return; vol *= narrator.over ? 1 + 0.9 * clamp((0.95 - S.rps) / 0.45, 0, 1) : 0.6;   /* slow beats stand alone and need more, and the narrator comes first */ const t = c.currentTime, f = TUNE[k] * KEY ** (S.g?.key || 0), tone = (type, from, to, v, len) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g).connect(s.master); o.start(t); o.stop(t + len + 0.03); };
      tone('sine', k ? 150 : 190, 46, k ? 0.34 : 0.5, 0.2); tone('triangle', f, f, 0.24, 0.42); tone('sine', f * 2, f * 2, 0.09, 0.26);
    };
    // ---------- The spark game ----------
    // g.live: how many pots take part (in the order they fire) · last: the last beat that is settled · auto(k): this pot sparks by itself · row: sparks in a row · kind: who has tried for long enough need not catch them all at once: a missed pot stays awake
    const play = o => { S.g = { live: 0, auto: () => false, row: 0, bad: 0, beats: 0, round: 0, clean: 0, key: 0, help: 0, last: -1, t: 0, fast: false, ...o }; S.beat = wrap(S.deg - BEST) / BEAT; S.g.last = Math.floor(S.beat); for (const p of pots) p.lamp.visible = p.foot.visible = true; runner.visible = true; };
    const secs = () => BEAT * D / Math.max(0.4, S.w), room = () => Math.min(0.17 + 0.03 * Math.min(2, S.g.help), secs() * 0.37), on = n => !S.g.asleep && potOf(n).k < S.g.live && !S.g.auto(potOf(n).k), nextOf = n => { for (let i = n + 1; i < n + 8; i++) if (on(i)) return i; return null; };
    const strike = () => {
      const g = S.g, n = Math.round(S.beat), off = (S.beat - n) * secs(); if (g.asleep || !g.live) return; if (!on(n) || n <= g.last) { if (on(n) || potOf(n).k >= g.live) L.pop(n <= g.last && S.beat > n ? 'Too late!' : 'Wait for the ring!', potOf(n).at(4.3, -1), 'bad'); return; }
      if (Math.abs(off) <= room()) return hit(n, off); if (off < 0) miss(n, 'Too early!'); else L.pop('Too late!', potOf(n).at(4.3, -1), 'bad');
    };
    const bang = (n, vol = 1) => { const p = potOf(n), g = S.g; g.last = Math.max(g.last, n); p.f = 1; if (p.k === 0) fire(12); else gas.burst(p.su * 3.7, p.cv * 3.7, 9, { speed: 2.2, life: 0.3, r: 0.02, c: [1, 0.86, 0.4], d: -0.75 }); if (vol > 0.02) { drum(p.k, vol); L.play('backfire', 0.10 * vol, 1.2 + 0.1 * p.k); } };
    const hit = (n, off) => {
      const p = potOf(n), g = S.g, woke = !p.awake; bang(n); p.awake = true; g.bad = 0; g.row++; g.clean++; S.best = Math.max(S.best, g.row); L.rig.shake = Math.max(L.rig.shake, 0.22);
      if (woke) { L.pop('Awake!', p.at(4.3, -1)); L.play('pop', 0.25, 1.2); } else if (!g.fast && Math.abs(off) < 0.05) L.pop('Perfect!', p.at(4.3, -1)); if (g.fast) S.to = Math.min(FAST + 0.01, S.to + UP);
      if (g.live === 7 && g.clean && g.clean % 7 === 0 && g.key < 6) g.key++; if (g.row === ROW) { L.goal('ace'); } count();
    };
    const miss = (n, why) => {
      const p = potOf(n), g = S.g; g.last = Math.max(g.last, n); g.bad++; g.row = g.clean = 0; if (g.key && g.bad > 1) g.key--; if (!g.kind) p.awake = false; L.pop(why, p.at(4.3, -1), 'bad'); L.play('puff', 0.3, 0.6); gas.burst(p.su * 4.2, p.cv * 4.2, 12, { speed: 0.9, life: 1.0, r: 0.07, c: [0.22, 0.21, 0.25], d: -0.8 }); if (g.fast) S.to = Math.max(0.5, S.to - DOWN); count();
      if (g.bad >= 5) { if (g.fast && S.to > 0.8) g.over = true; else sleep(); }
    };
    // Five missed in a row: she falls asleep. The starter wakes her, a little slower than before, and it goes on.
    const sleep = async () => {
      const g = S.g; g.asleep = true; g.bad = 0; g.help++; S.died++; L.lose('clean'); const back = Math.max(0.36, (g.fast ? 0.5 : SLOW) - 0.03 * g.help); S.to = 0.02; for (const p of pots) p.awake = false; count(); L.play('miss', 0.4); tell('asleep', S.died > 1 ? `Asleep again! The starter wakes her. ${touch ? 'Tap' : 'Press <b>Space</b>'} <b>when the ring closes</b>.` : 'Oh! She <u>fell asleep</u>. The starter wakes her up again.');
      await L.wait(2.2); if (L.dead || S.g !== g) return; L.play('starter', 0.35, 1.3); S.to = back; await L.wait(1.5); if (L.dead || S.g !== g) return; g.last = Math.floor(S.beat) + 1; g.asleep = false;
    };
    const count = () => { const g = S.g; L.score(!g.live ? null : g.fast ? `<b>${Math.round(S.rps * 21) * 10}</b><small> sparks a minute</small> <em>${g.row}<small> in a row</small></em>` : `<em>${awake()}<small> of ${g.live} awake</small></em>`); };
    const beats = dt => {
      const g = S.g; if (!g) return; g.t += dt; if (S.to != null) S.rps += clamp(S.to - S.rps, -0.9 * dt, 0.7 * dt); S.top = g.live === 7 && !g.auto(1) ? Math.max(S.top, S.rps) : S.top;
      for (let i = 0; i < 3; i++) { const n = g.last + 1, p = potOf(n); if (on(n)) { if (S.beat <= n + room() / secs()) break; miss(n, 'Missed!'); if (g.asleep) break; } else { if (S.beat < n) break; g.last = n; if (g.asleep) continue; if (g.auto(p.k)) { bang(n, g.vol ?? 1); p.awake = true; } else L.play('tick', 0.10, 0.7); } g.beats++; if (g.fast) S.to = Math.min(FAST + 0.01, S.to + SELF); }
      if (!g.live || g.auto(1)) return; g.z = (g.z || 0) - dt; if (g.z < 0) { g.z = 0.8; const q = pots.filter(p => !p.awake && p.k < g.live); if (q.length) L.pop('<small>z z z</small>', q[Math.floor(Math.random() * q.length)].at(4.9, -1)); }
    };
    // Two rings: the pot whose turn it is, and, weaker, the one after it.
    const rings = () => {
      const g = S.g, a = g && nextOf(g.last), b = a != null ? nextOf(a) : null; [a, b].forEach((n, i) => { const left = n == null ? 9 : n - S.beat, id = `ring${i}`; if (left > 1.7 || (i && left > 1.45)) { L.untag(id); return; } const p = potOf(n), t = L.tag(id, '', () => p.at(3.62, -0.75), { side: 'c', gap: 0 }), hot = Math.abs(left * secs()) < room(); t.at = () => p.at(3.62, -0.75); t.e.className = `gl-aim${hot && !i ? ' hot' : ''}${i ? ' far' : ''}`; t.e.style.setProperty('--r', clamp(1 + left * 1.75, 0.62, 3.6)); });
    };
    const lights = (dt, t) => {
      for (const p of pots) { p.f = Math.max(0, p.f - dt * 4.5); p.lit += ((p.awake ? 0.75 : 0) - p.lit) * Math.min(1, dt * 9); const day = !S.g || p.awake ? 1 : 0.3; p.day += (day - p.day) * Math.min(1, dt * 7); for (const q of p.skin) q.m.color.copy(q.c).multiplyScalar(p.day).lerp(DUSK, (1 - p.day) * 0.10); if (!p.lamp.visible) continue; p.lamp.material.emissiveIntensity = p.lit + p.f * 1.2; p.lamp.scale.setScalar(1 + p.f * 0.6); const s = p.f > 0.02 && p.k; p.flash.visible = !!s; if (s) { p.flash.material.opacity = 0.8 * p.f; p.flash.scale.setScalar(1.35 - 0.75 * p.f); } }
      if (!S.g) { tailT.alpha *= 0.9; return; } const n = Math.floor(S.beat), f = S.beat - n, a = potOf(n), b = potOf(n + 1), q = a.at(3.62, -1.5).lerp(b.at(3.62, -1.5), f); q.z += Math.sin(Math.PI * f) * 0.22; runner.position.copy(q); if (dt > 0) tailT.add(q.x, q.y, q.z, 0.05); tailT.alpha += ((S.g.asleep || S.g.dim ? 0.12 : 0.75) - tailT.alpha) * Math.min(1, dt * 4);
    };

    L.script([
      { id: 'hello', enter: () => { S.run = true; S.rps = 0.12; tell('heart', 'The heart of the racer: <b>seven pots in a star</b>. Each one hides a <b>piston</b>. Let’s look into the top one!'); }, until: () => said(2.4), leave: () => { S.run = S.hurry = false; } },
      { id: 'suck', view: view(), sec: 2.0, enter: () => { L.cloth(true, 2.0); swing(4, 0); C.mix = 1.25; C.fill(); C.prime(9); S.brake = 9; hold(true); tell('suck', 'Take hold of the piston, and pull it <b>down</b>.'); }, until: () => S.deg > 160 && S.deg < 300, hint: 'Drag the yellow grip down, or hold <b>↓</b>.', after: 7 },
      { id: 'squeeze', enter: () => { S.showPush = S.dry = true; L.play('checkpoint', 0.4); tell('squeeze', '<b>Suck!</b> In came the <i>air</i>, with a little <b>petrol</b>. Now push it <b>up</b>, and squeeze it hard!'); }, until: () => S.deg > 326 && S.deg < 420, hint: () => S.deg < 150 || S.deg > 420 ? 'Pull it all the way <b>down</b> once more, then push <b>up</b>.' : 'Push up, <b>hard</b>! The air doesn’t like it.', after: 9, leave: () => { S.brake = 60; } },
      { id: 'light', view: near(), sec: 1.2, enter: () => { S.canSpark = S.stay = true; S.brake = 60; L.show(sparkB, true); S.onBang = () => { S.banged = true; }; tell('light', '<b>Squeeze!</b> Can you feel it push back? Hold it there. And now, <b>light it!</b>'); }, until: () => S.banged, hint: 'Press <b>Spark!</b>', after: 6, leave: () => { S.stay = S.dry = S.canSpark = false; S.onBang = null; hold(false); L.timeScale = 0.18; S.brake = 1; L.show(sparkB, false); } },
      { id: 'bang', enter: () => L.say(''), update: () => { if (S.deg > 405 && !S.said) { S.said = true; L.shout('BANG!', 'bad'); L.timeScale = 0.4; tell('bang', '<b>Bang!</b> The fire throws the piston <b>down</b>. That is the push that turns the propeller.'); } if (S.deg > 470 && S.deg < 600) { S.stop = 534; L.timeScale = 1; } }, until: () => S.said && S.stop != null && narrator.over && L.st > 2, leave: () => { L.timeScale = 1; S.stop = null; } },
      { id: 'smoke', view: view(), sec: 1.2, enter: () => { S.showPush = false; S.brake = 9; S.w = 0; hold(true); tell('smoke', 'Now push it <b>up</b> once more, and <b>blow</b> out the smoke.'); }, until: () => S.deg > 690 || S.deg < 200, hint: 'Push the yellow grip <b>up</b>, or hold <b>↑</b>.', after: 7, leave: () => { hold(false); L.play('puff', 0.4, 0.9); } },
      { id: 'four', enter: () => { S.brake = 1; S.run = S.auto = true; S.rps = 0.42; C.mix = 1.12; S.words = true; S.of = 0; S.wst = null; tell('four', '<b>Suck, squeeze, bang, blow.</b> That is all an engine ever does!'); }, until: () => said(4.6), leave: () => { S.run = S.auto = S.hurry = false; } },
      // One pot, kept alive by hand. Nothing turns the crank here but the bangs themselves.
      { id: 'one', enter: () => { S.help = true; S.bangs = 0; S.of = 4; S.canSpark = true; L.show(sparkB, true); aim(true); start(); S.missT = 0; S.onSpark = deg => { if (deg > 180 && deg < 470) judge(deg); else L.pop('Not yet!', P(0, 3.95), 'bad'); }; S.onBang = () => { S.bangs++; drum(0, 0.9); }; tell('one', 'Now keep it running. <b>Every time the ring closes: spark!</b>'); },
        update: dt => {
          L.timeScale = !S.starter && S.bangs < (S.died > 2 ? 4 : 2) && S.deg > 285 && S.deg < BEST + 6 && S.w > 0 ? 0.45 : 1; if (S.deg > 190 && S.deg < 330) C.dry(dt, 1.1, 0.15);   /* a slow engine sucks in too much petrol: what is squeezed here always burns, if the spark comes in time */
          if (S.w < -0.9 && S.lit && !S.kick) { S.kick = true; L.lose('clean'); L.oops('Kick-back!', 'Too early! The fire pushed the piston back <b>before it was over the top</b>.'); }
          if (!S.starter && Math.abs(S.w) < 0.35 || (S.kick && S.w < -0.2 && !S.lit)) { S.missT += dt; if (S.missT > 0.8) { S.missT = 0; S.died++; L.lose('clean'); if (!S.kick) tell('asleep', 'No spark, no push: she <u>fell asleep</u>. The starter wakes her up again. <b>Watch the ring!</b>'); S.bangs = 0; start(); } } else S.missT = 0;
        }, until: () => S.bangs >= S.of && S.deg > 430, leave: () => { S.onSpark = S.onBang = null; aim(false); S.canSpark = S.help = S.words = false; S.of = 0; L.show(sparkB, false); L.timeScale = 1; L.shout('She runs!', 'good'); L.score(null); } },
      // The whole star. Pot 1 thumps by itself while the narrator speaks.
      { id: 'wake', view: whole, sec: 2.4, enter: () => { L.G.assets?.stop?.(); S.run = true; S.rps = 0.5; S.to = SLOW; play({ auto: k => k === 0, dim: true }); tell('wake', 'Hear that <b>thump?</b> Six more pots are still <i>asleep</i>. <b>Wake them up,</b> one after another!'); }, until: () => said(3.4), leave: () => { S.hurry = false; } },
      { id: 'three', enter: () => { play({ live: 3 }); S.g.last += 2; L.show(sparkB, true); count(); L.say(`Three pots first. The spark jumps round, always to the next ring. ${touch ? '<b>Tap</b>' : '<b>Space</b>'} when it closes!`); }, update: () => { if (S.g.beats > 16) S.g.kind = true; }, until: () => awake() === 3 && S.g.last % 7 >= 3, leave: () => { L.shout('Three!', 'good'); L.play('checkpoint', 0.4); } },
      { id: 'seven', enter: () => { S.g.live = 7; S.g.round = S.g.beats; S.g.kind = false; count(); L.say('Now <b>all seven</b>. Keep the beat, and wake the other four!'); }, update: () => { const g = S.g; if (!g.kind && g.beats - g.round > 35) { g.kind = true; } if (L.st > 9) L.say(''); }, until: () => awake() === 7, leave: () => { L.show(sparkB, false); } },
      // Look what the spark has drawn: a star with seven points.
      { id: 'star', enter: () => { const row = S.g.row; L.goal('done'); S.to = 0.5; play({ auto: () => true, row, vol: 0.55, key: S.g.key }); for (const p of pots) L.tag(`no${p.c}`, `${p.c}`, () => p.at(4.85, -1), { side: p.cv > 0.8 ? 't' : p.su > 0 ? 'r' : 'l', gap: 14 }); tell('star', 'All seven! Did you see? The spark always <b>skips one pot</b>. That works only with an <b>odd number</b>.'); L.wait(1.7).then(() => L.tween(3, k => { S.star = k; })); }, update: dt => { star.alpha = Math.min(0.95, star.alpha + dt * 1.5); star.upTo(S.star || 0); }, until: () => said(4), leave: () => { S.hurry = false; for (const p of pots) L.untag(`no${p.c}`); L.tween(0.6, k => { star.alpha = 0.95 * (1 - k); }); } },
      { id: 'faster', enter: () => { const { row, key } = S.g; S.to = S.rps = 0.5; play({ live: 7, row, key, fast: true, kind: true }); S.g.last += 2; L.show(sparkB, true); count(); tell('faster', 'And now <b>faster!</b> Every spark gives her more speed. <b>How long can you hold on?</b>'); }, update: () => { if (L.st > 8) L.say(''); }, until: () => S.g.over || S.rps >= FAST || (S.g.t > LONG && !S.g.asleep), leave: () => { L.show(sparkB, false); L.score(null); } },
      { id: 'magneto', enter: () => { S.fin = S.rps; play({ auto: () => true, vol: 0.5, key: S.g.key }); S.to = 1.75; S.loud = 0; L.shout('Vroom!', 'good', 2); L.play('whoomph', 0.45, 1.2); L.G.assets?.play?.('lab', L.G.sound.ctx); tell('magneto', 'Nobody can spark that fast by hand. So here comes the <b>magneto</b>. From now on, she does it <b>by herself!</b>'); }, update: dt => { S.loud = Math.min(1, S.loud + dt / 2.5); S.g.vol = 0.5 * (1 - S.loud); L.rig.shake = Math.max(L.rig.shake, 0.10); }, until: () => said(5) },
      { id: 'end', enter: async () => { if (!S.died) L.goal('clean'); if (!L.got.ace) L.lose('ace'); await L.wait(1.6); if (!L.dead) L.finish(); } },
    ]);
    L.result = () => S.g ? `${S.best} sparks in a row, and up to ${Math.round(S.top * 21) * 10} sparks a minute by hand.` : '';
    rig.set(0);
    return { S, C, rig, gas, pots, spark, start, on, nextOf, secs, ROW,
      key(e, down) { if (down && !e.repeat && (e.code === 'Space' || e.code === 'Enter') && !S.g && !S.canSpark) S.hurry = true; },
      update(dt, t, real) {
        /* the gas wants small steps: no more than 4.3° of crank each. A slow machine turns the engine slower instead of computing it worse */
        const t0 = performance.now(), n = clamp(Math.ceil(Math.max(dt / 0.0125, Math.abs(S.w) * dt / D / 4.3)), 1, 5); if (S.ms * n > 13) S.pace = Math.max(0.55, S.pace - dt * 0.2); else if (S.ms * n < 9) S.pace = Math.min(1, S.pace + dt * 0.1); if (S.dry) C.dry(dt);
        for (let i = 0; i < n; i++) { if (S.stop != null) S.w = clamp((S.stop - S.deg) * D * 5, -1.5, 3); if (S.stay) S.w = C.burning > 40 ? Math.max(0.5, S.w) : clamp((366 - S.deg) * D * 5, -1.5, 1.8); step(dt / n); } S.ms += ((performance.now() - t0) / n - S.ms) * 0.05;
        S.spin = (S.spin || 0) + S.w * dt / D * (S.run ? 2.2 : 1); rig.set(S.deg, { throttle: 1, spin: S.spin }); gas.sync(dt); pushTag(); if (S.words) words(); beats(dt); rings(); lights(real, t);
        if (S.aim) { const left = (BEST - S.deg) / 150, ok = !S.starter && S.deg > 170 && S.deg < BEST + 40; S.aim.e.classList.toggle('dim', !ok); S.aim.e.style.setProperty('--r', clamp(1 + left * 2.6, 0.62, 3.6)); S.aim.e.classList.toggle('hot', Math.abs(S.deg - BEST) < 16); }
        L.loop('engine', S.loud ? 0.42 * S.loud : 0, 0.5 + 0.42 * S.rps, 0.2); if (S.g) L.loop('fan', 0.05 + 0.05 * clamp(S.rps, 0, 1.6), 0.5 + 0.4 * S.rps, 0.2);
      },
      dispose() { removeEventListener('pointerdown', onDown); for (const p of pots) for (const q of p.skin) { q.o.material = q.own; q.m.dispose(); } M.root.removeFromParent(); L.G.box = 13; L.G.focus.set(0, 1.5, 3).applyMatrix4(L.G.M); } };
  },
};
// What holds the engine: a red post on a foot with wheels, between the crankcase and the propeller.
function stand(parent) {
  const red = paint('#c8442f'), iron = paint('#3a3d44', { roughness: 0.6 }), z = 4.78; mesh(new THREE.BoxGeometry(0.16, 1.75, 0.10), red, parent).position.set(0, 1.0, z); mesh(new THREE.BoxGeometry(0.62, 0.5, 0.05), red, parent).position.set(0, 2.05, z + 0.04);
  for (const s of [-1, 1]) { const b = mesh(new THREE.BoxGeometry(0.10, 1.25, 0.08), red, parent); b.position.set(s * 0.42, 0.62, z); b.rotation.z = s * 0.72; const f = mesh(new THREE.BoxGeometry(0.12, 0.10, 1.7), iron, parent); f.position.set(s * 0.85, 0.16, z); for (const e of [-0.75, 0.75]) mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 18).rotateZ(Math.PI / 2), iron, parent).position.set(s * 0.85, 0.09, z + e); } mesh(new THREE.BoxGeometry(1.8, 0.1, 0.12), iron, parent).position.set(0, 0.2, z);
}
