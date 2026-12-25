// Why slow down on the way up? The air pushes on the nose with half its density times the speed squared. Near the ground it is thick, but the rocket is slow; high up the rocket is fast, but the air is thin;
// in between both come together: Max Q. The tin rocket bears 5880 Pa and no more. First it flies at full power and crumples like a drinks can (520 m up), then the child slides along the way of a rocket that
// held and looks for the place where the needle goes farthest, and then flies it: hold the button for full power, let go to ease off. The air is the game's own (sim/rocket.js), the climb: 29 m/s² of push, minus gravity, minus drag.
// Beside it a little picture multiplies: as wide as the air is thick, as high as the speed counts (its square: twice as fast is four times as high), so its area is the push.
// Shown otherwise than it is: the wind beside the rocket streams about fourteen times slower than the rocket flies, or one would see nothing but streaks.
// Frame: pad (metres). The stage climbs along (Ride in _lawn.js), so all that stands still in the world hangs in `land`.
import * as THREE from 'three';
import { Arrow } from '../../garage/things.js';
import { Ring } from '../../garage/fair.js';
import { Cotton } from '../../view/cotton.js';
import { toyRocket } from '../props.js';
import { Crowd } from './_air.js';
import { Bits, Dial, Tin, tinR } from './_tin.js';
import { el } from '../../ui/widgets.js';
import { t as tongue } from '../../story/lang.js';
import { Chute, Ride, STANDS, beside, clearSky, orSpace, stand, still } from './_lawn.js';
import { density, SPACE } from '../../sim/rocket.js';
import { G0, R as EARTH, clamp, smooth } from '../../sim/planet.js';
import { AIR } from '../../sim/size.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, KMH = 3.6, NOSE = 1.92, AZ = -14, AXIS = V(0, 0, 1);
const POWER = 29.2, EASY = 0.41, DRAG = 0.0011 / AIR, LIMIT = 2940 * AIR, END = SPACE, SPAN = 945;   // m/s² of push at full power · its share when the button is let go · what the air takes, m/s² for every Pa · Pa the hull can bear · where the air ends (m) · the speed at the upper edge of the little picture, km/h
const thick = h => density(h) / density(0), push = (h, v) => 0.5 * density(h) * v * v / LIMIT, gain = (h, v, p) => POWER * p - G0 - push(h, v) * LIMIT * DRAG;   // push 1: just before it crumples
// The whole way at full power, as if the hull had held: how fast it is after every metre.
const WAY = (() => { const a = [0]; let v2 = 0; for (let h = 0; h < END + 60; h++) { for (let i = 0; i < 8; i++) v2 += 2 * gain(h + i / 8, Math.sqrt(v2), 1) / 8; a.push(Math.sqrt(v2)); } return a; })(), speedAt = h => { const i = Math.min(WAY.length - 2, Math.floor(h)); return WAY[i] + (WAY[i + 1] - WAY[i]) * (h - i); };
const MOST = WAY.reduce((b, v, h) => push(h, v) > push(b, WAY[b]) ? h : b, 0);   // the height of Max Q

// The push as an area: air across, speed up. The dashed frame is the biggest one so far.
class Pane {
  constructor(parent) {
    this.el = el(`<div class="w" style="width:150px;padding:8px 9px 9px"><svg viewBox="0 0 132 112" style="display:block;width:100%"><path d="M14 6V98H128" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/><rect class="p" x="15" width="0" height="0" rx="2"/><rect class="m" x="15" width="0" height="0" rx="2" fill="none" stroke="#ffd35c" stroke-width="2" stroke-dasharray="5 4"/><path class="a" stroke="#7cc8ff" stroke-width="6" stroke-linecap="round"/><path class="s" stroke="#8ede5a" stroke-width="6" stroke-linecap="round"/><text x="0" y="0" text-anchor="middle" font-size="13" font-weight="700" fill="#fff"></text></svg><div style="display:grid;grid-template-columns:auto 1fr;gap:1px 8px;font-weight:600;font-size:14px;line-height:1.25"><span style="color:#8ede5a">Speed</span><b class="v" style="text-align:right"></b><span style="color:#9bd5ff">Air</span><b class="d" style="text-align:right"></b></div></div>`, parent);
    const q = s => this.el.querySelector(s); this.p = q('.p'); this.m = q('.m'); this.a = q('.a'); this.s = q('.s'); this.v = q('.v'); this.d = q('.d'); this.t = q('text'); this.clear();
  }
  clear() { this.most = 0; this.m.setAttribute('width', 0); }
  set(air, v, q, col) {
    const w = 110 * air, h = 90 * Math.min(1, (v * KMH / SPAN) ** 2), box = r => { r.setAttribute('width', w.toFixed(1)); r.setAttribute('height', h.toFixed(1)); r.setAttribute('y', (97 - h).toFixed(1)); }; box(this.p); this.p.setAttribute('fill', col); this.a.setAttribute('d', `M15 98H${(15 + w).toFixed(1)}`); this.s.setAttribute('d', `M14 97V${(97 - h).toFixed(1)}`);
    if (q > this.most) { this.most = q; box(this.m); } this.t.textContent = w > 34 && h > 17 ? tongue('push') : ''; this.t.setAttribute('x', (15 + w / 2).toFixed(1)); this.t.setAttribute('y', (101.500 - h / 2).toFixed(1)); const a = `${Math.round(air * 100)}%`, k = `${Math.round(v * KMH / 5) * 5} km/h`; if (this.d.textContent !== a) this.d.textContent = a; if (this.v.textContent !== k) this.v.textContent = k;
  }
}

export default {
  frame: 'pad', at: [33, 27], hour: 16.6, box: 14, title: 'Why slow down on the way up?', limit: [40, 7, 30],
  view: { at: [0.9, 3.5, 0], w: 9, h: 8.6, az: AZ, el: 4, fov: 38 },
  take: 'The air pushes hardest where you are fast <b>and</b> the air is still thick: <b>Max Q</b>. Ease off there, then full power again.',
  build(L) {
    const G = L.G, tall = () => innerWidth < innerHeight, low = () => innerHeight < 500 && !tall(), land = L.add(new THREE.Group()), p1 = V(), p2 = V(), p3 = V(), hot = new THREE.Color();
    const S = { mode: 'stand', h: 0, v: 0, p: 0, q: 0, turn: 0, tw: 0, over: 0, clock: 0, first: true, lock: true, tries: 0, seen: {}, puff: 0, py: 0, best: 0, idle: 0, chip: '' };
    // ---------- What stands there ----------
    land.add(stand()); const hoop = new Ring(land, { r: 3.3, axis: 'y', colors: [], every: 0.8 }).at(0, END + STANDS, 0).light('next');
    const ship = L.add(new THREE.Group()), RK = toyRocket(), tin = new Tin(RK), dial = new Dial(RK, { r: 0.45 }); const bell = RK.userData.body.children[3]; for (const m of RK.userData.body.children) m.visible = m === bell;   /* the smooth hull makes room for the tin one */ dial.g.position.set(0, -0.5, 0.62); ship.add(RK); ship.rotation.order = 'ZYX'; const fins = RK.userData.fins.children;
    const chute = new Chute(L.set, { r: 1.9, up: 3.2 }), puffs = new Cotton(land, 230, { shadow: true }), bits = new Bits(L.fx, 170), arrow = new Arrow(L.set, '#ff7a45', { r: 0.15 });
    const air = new Crowd(L.fx, { max: innerWidth < 900 ? 300 : 420, hull: y => y > -1.25 ? tinR(y) : 0.4 * smooth(-2.6, -1.25, y), tip: NOSE });
    // ---------- Controls ----------
    const slide = L.slider('left', { label: 'Height', min: 0, max: END, value: 250 * AIR, fmt: v => String(Math.round(v / 10) * 10), unit: ' m', vertical: true, keys: ['ArrowDown', 'ArrowUp', 'KeyS', 'KeyW'] }), pane = new Pane(L.right), go = L.button('right', { label: 'Full power!', key: 'Space', kind: 'gold big', hold: true, onDown: () => press() }); slide.el.style.width = '92px'; slide.el.style.flex = '0 0 auto'; slide.el.style.justifySelf = 'start'; L.show([slide, pane, go], false);
    // ---------- The camera ----------
    const view = { ...L.def.view, at: [...L.def.view.at] }, ride = new Ride(L, land, view), lift = h => h * h / (h + 3.4), down = h => Math.max(4, Math.acos(EARTH / (EARTH + h)) / D - 7), look = {   /* down: so that the horizon lies in the lower third */
      lawn: () => beside(L, 0, 2.6, 5.4, { at: [tall() ? 0.35 : 0.9, tall() ? 3.7 : 3.5, 0], w: tall() ? 5.4 : 9, h: tall() ? 9 : low() ? 6.4 : 8.6, az: AZ, el: 4, fov: 38 }),
      fly: () => { const y = STANDS + S.h - ride.H; return beside(L, 0, y, 5.6, { at: [0.1, y + (tall() ? 0.5 : low() ? 0.7 : 0.9), 0], w: tall() ? 4.7 : 7, h: low() ? 5.4 : 7, az: AZ, el: down(S.h), fov: 38 }); },
      chute: () => { const y = STANDS + S.h - ride.H; return beside(L, 0, y + 1.4, 8, { at: [0.2, y + 1.3, 0], w: tall() ? 5.6 : 9, h: low() ? 7.6 : 8.6, az: AZ, el: down(S.h), fov: 38 }); },
      top: () => { const y = STANDS + S.h - ride.H; return beside(L, 0, y, 6, { at: [0.2, y + (S.over < 2.3 ? 1.9 : tall() ? -0.6 : -0.2), 0], w: tall() ? 6 : 10, h: low() ? 6.6 : 9, az: AZ, el: 24, fov: 42 }); },
    };
    // ---------- The flight ----------
    const words = on => { if (S.free) L.say(on ? L.def.take : ''); };   // playing on after the answer: the words make room
    function ready() { S.mode = 'stand'; S.h = S.v = S.p = S.q = S.over = S.idle = 0; chute.stow(); if (tin.goal) { tin.go(0); dial.mend(); L.play('pop', 0.6, 0.7); L.play('servo', 0.3, 1.6); } dial.clear(); hoop.light('next'); words(true); if (!S.lock && go.down) launch(); }
    function press() { if (S.lock || G.leaving) return; if (S.mode === 'stand') launch(); else if (S.mode === 'chute' || S.mode === 'through' && S.over > 0.8) home(); }
    function launch() {
      S.mode = 'fly'; S.clock = S.over = S.idle = 0; S.told = ''; S.tries++; S.p = 0.6; S.v = 0; S.py = 0; dial.clear(); words(false); L.play('ignition', 0.6, 1.2); L.rig.shake = 2; if (!S.free && !S.first && S.tries > 1) L.say(''); if (S.first) go.enable(false);
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, w = 5 + Math.random() * 4; puffs.spawn(Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9, Math.cos(a) * w, 0.7 + Math.random(), Math.sin(a) * w, 0.42 + Math.random() * 0.3, 1.5 + Math.random() * 0.9, i % 5 ? '#ffffff' : '#ffe6bd', { grow: 2.6, drag: 2.4 }); }
    }
    function crush() {
      const m = Math.round(S.h); S.mode = 'crush'; S.over = 0; S.hx = m; S.tw = 3.4 * (Math.random() < 0.5 ? -1 : 1); tin.go(1); dial.burst(); L.untag('dial'); L.play('crash', 0.8, 0.8); L.play('backfire', 0.6, 0.7); L.rig.shake = 3.5; L.shout('Crumpled!', 'bad', 1.7);
      const y = STANDS + S.h; bits.burst(0, y + 0.6, 0.3, 46, { v: 7, up: 2, r: 0.05, life: 1.5 }); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; puffs.spawn(Math.cos(a) * 0.4, y + 0.7, Math.sin(a) * 0.4, Math.cos(a) * 5, 1 + Math.random() * 3, Math.sin(a) * 5, 0.22 + Math.random() * 0.16, 0.9 + Math.random() * 0.5, '#ffffff', { grow: 2, drag: 3 }); }
    }
    function through() {
      S.mode = 'through'; S.over = 0; if (!S.free) L.say(''); S.time = S.clock; hoop.light('hit').nudge(3); L.play('win', 0.5); L.play('checkpoint', 0.5); const s = S.time.toFixed(1), rec = S.best && S.time < S.best - 0.05; S.best = S.best ? Math.min(S.best, S.time) : S.time; L.shout(rec ? `Record: ${s} s!` : `${s} seconds!`, S.time < 16.4 ? 'ace' : 'clean', 2.4);
      for (let i = 0; i < 3; i++) bits.burst(0, END + STANDS, 0, 40, { v: 13, up: 3, drag: 0, r: 0.06, life: 1.9, glow: 0.6, flat: 0.75, colors: [[1, 0.86, 0.4], [0.62, 0.95, 0.5], [1, 0.97, 0.85]] });   // no air up here: the sparks fly on like stones
    }
    function home() { if (S.mode === 'home') return; if (S.mode === 'through') { chute.pop(); L.play('chute', 0.4); } S.mode = 'home'; S.over = 0; S.h0 = S.h; S.sec = clamp(S.h / 330 / AIR, 0.9, 1.9); S.v = 0; L.untag('dial'); }
    // ---------- The script ----------
    const zone = h => h < 140 * AIR ? 'low' : h > 860 * AIR ? 'high' : Math.abs(h - MOST) < 75 * AIR ? 'mid' : '', say = { low: 'Near the ground the air is <b>thick</b>, but the rocket is still slow.', high: 'Up here it is <b>very fast</b>, but there is hardly any air left.', mid: 'A big push! Is there <b>even more</b> of it higher up?' };
    L.script([
      { id: 'look', view, sec: 0, say: 'Up to where <b>the air ends</b>, as fast as it can!', until: () => S.mode === 'chute' && S.over > 2, hint: () => S.mode === 'stand' ? `Press the yellow button${orSpace}.` : still(L), after: 9 },
      { id: 'slide', say: 'Here it is again, with a stronger hull. <b>Slide it up and down</b>: where does the air push hardest?', enter: () => { S.mode = 'slide'; S.over = 0; S.first = false; L.show(go, false); S.seen = {}; chute.stow(); tin.go(0); dial.mend(); dial.clear(); L.play('pop', 0.6, 0.7); slide.set(Math.round(S.h / 10) * 10); S.from = slide.value; pane.clear(); L.show([slide, pane]); }, until: () => S.seen.mid && (S.seen.high || S.seen.low) && S.read > 1.7 && !slide.held, hint: () => S.seen.mid ? 'Slide it <b>all the way up</b>, too!' : slide.value === S.from ? 'Drag the yellow knob on the left.' : 'Watch the needle. Where does it reach <b>farthest</b>?', after: 9 },
      { id: 'found', say: 'In the middle it is <b>fast</b>, and the air is still <b>thick</b>: both at once. That is <b>Max Q</b>.', enter: () => { slide.enable(false); const a = slide.value; L.tween(1.1, k => { slide.set(a + (MOST - a) * k * k * (3 - 2 * k)); }).then(() => { slide.enable(true); L.play('checkpoint', 0.5); S.peak = true; }); }, ok: 'Now I fly it!', leave: () => { S.peak = false; L.untag('dial'); } },
      { id: 'fly', say: 'Your turn! <b>Hold</b> for full power, <b>let go</b> to ease off. Keep the needle out of the red.', enter: () => { L.show([slide, pane], false); S.tries = 0; home(); L.wait(0.2).then(() => { S.lock = false; go.enable(true); L.show(go); }); }, until: () => !!S.done, hint: () => S.mode === 'stand' ? (S.tries ? 'Let go in the <b>yellow</b>. When the needle sinks, hold again!' : `Hold the yellow button${orSpace}.`) : still(L), after: 9 },
    ]);
    const dialAt = out => out.set(0.55, -0.5, 0.62).applyEuler(ship.rotation).add(ship.position);   // the right edge of the gauge
    ship.position.set(0, STANDS, 0); L.wait(0).then(() => { S.lock = false; L.show(go); });
    return {
      S, go, press, launch, home, slide, ride, look, tin, dial, air, G, MOST, push, speedAt,
      free() { S.free = true; S.lock = false; L.show(go); },
      update(dt, t) {
        S.over += dt; let rate = 1; const was = S.h;
        if (S.mode === 'fly') {
          const want = S.first || go.down ? 1 : EASY; S.p += (want - S.p) * (1 - Math.exp(-dt / 0.12)); if (S.first) rate = 1 - 0.55 * smooth(0.7, 0.97, S.q); S.clock += dt; const n = Math.max(1, Math.ceil(dt * rate / 0.004)), s = dt * rate / n; for (let i = 0; i < n; i++) { S.v = Math.max(0, S.v + gain(S.h, S.v, S.p) * s); S.h += S.v * s; } S.q = push(S.h, S.v);
          if (S.first && S.q > 0.5 && !S.told) { S.told = 'push'; L.say('The faster it flies, the harder <b>the air pushes back</b>.'); }
          S.idle = go.down || S.first ? 0 : S.idle + dt; if (!S.free && !S.first) { const m = S.idle > 1 && S.q < 0.66 ? S.h > 160 * AIR ? 'The needle sinks: <b>full power again!</b>' : 'Too slow. <b>Hold the button!</b>' : S.idle ? S.told : ''; if (S.told !== m && (m || S.clock > 2.5)) { S.told = m; L.say(m); } }
          if (S.q > 1.008) { crush(); if (!S.free) L.say(S.first ? `<b>${Math.round(S.h)} metres.</b> The air has crushed it like a tin can!` : `<b>${Math.round(S.h)} metres.</b> Let go sooner, while the needle is yellow!`); } else if (S.h >= END) through();
        } else if (S.mode === 'crush') {   // slow for a moment, then the air brakes the bent thing hard
          rate = S.over < 0.4 ? 0.16 : 1; const n = Math.max(1, Math.ceil(dt * rate / 0.004)), s = dt * rate / n; for (let i = 0; i < n; i++) { S.v -= (G0 + 0.02 * S.v * Math.abs(S.v)) * s; S.h = Math.max(0, S.h + S.v * s); } S.p = 0; S.q = Math.min(S.q, push(S.h, S.v)); if ((S.puff += dt) > 0.05 && S.over < 1.2) { S.puff = 0; puffs.spawn((Math.random() - 0.5) * 0.3, STANDS + S.h - 1.7, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 2, -2, (Math.random() - 0.5) * 2, 0.22, 1.3, '#8d8a88', { grow: 2.4, drag: 2 }); }
          if (S.v < 5 && S.over > 0.7) { S.mode = 'chute'; S.over = 0; chute.pop(); L.play('chute', 0.6); }
        } else if (S.mode === 'chute') { S.v += (-6 - S.v) * (1 - Math.exp(-dt * 1.6)); S.h = Math.max(0, S.h + S.v * dt); S.q = 0; if (S.over > (S.free ? 2.4 : 1.7) && !S.first) home(); }
        else if (S.mode === 'home') { const k = Math.min(1, S.over / S.sec); S.h = S.h0 * (1 - k * k * k * (k * (k * 6 - 15) + 10)); S.p = 0; S.q = 0; S.v = 0; if (k >= 1) { ready(); L.play('touchdown', 0.35, 1.3); for (let i = 0; i < 10; i++) puffs.spawn(0, 0.4, 0, Math.cos(i * 0.63) * 3, 0.4, Math.sin(i * 0.63) * 3, 0.25, 0.9, '#ffffff', { grow: 1.8, drag: 3 }); } }
        else if (S.mode === 'slide') { const d = slide.value - S.h; S.h += clamp(d * (1 - Math.exp(-dt * 6)), -520 * AIR * dt, 520 * AIR * dt); S.v = speedAt(S.h); S.q = push(S.h, S.v); S.p = 1; const z = Math.abs(d) < 90 * AIR ? zone(S.h) : ''; S.read = (S.read || 0) + dt; if (L.stepId === 'slide' && z && z !== S.told && S.over > 0.6) { S.told = z; if (!S.seen[z]) S.read = 0; S.seen[z] = true; L.say(say[z]); L.play('tick', 0.4, 1.2); } }
        else if (S.mode === 'through') { rate = 0.03 + 0.97 * Math.exp(-S.over * 3); S.v -= G0 * dt * rate; S.h += S.v * dt * rate; S.p *= Math.exp(-dt * 7); S.q = push(S.h, S.v); if (S.over > 2) S.done = true; if (S.over > 2 && S.over - dt <= 2) words(true); }
        // The stage and the camera.
        ride.lift(lift(S.h)); const H = ride.H, Y = STANDS + S.h - H, fly = S.mode === 'fly' || S.mode === 'slide'; bits.off = H; ride.ease(S.mode === 'stand' || S.mode === 'home' && S.over > S.sec * 0.6 ? look.lawn() : S.mode === 'chute' || S.mode === 'crush' && S.over > 0.4 || S.mode === 'home' && chute.on ? look.chute() : S.mode === 'through' ? look.top() : look.fly(), 1 - Math.exp(-dt * (S.mode === 'fly' ? 4 : 2.6)));
        // The rocket: it shivers when the air presses hard; crumpled it swings, and hangs on its parachute by the neck.
        const sway = S.mode === 'chute' || S.mode === 'home' ? 0.13 * Math.sin(t * 1.9) : 0, sub = Math.min(dt, 0.03) * (S.mode === 'crush' && S.over < 0.4 ? 0.2 : 1); S.tw += ((sway - S.turn) * 26 - S.tw * 5) * sub; S.turn += S.tw * sub; if (S.mode === 'stand') { S.turn *= Math.exp(-dt * 12); S.tw = 0; } const rat = fly ? 0.03 * smooth(0.6, 1, S.q) : 0;
        ship.position.set(rat * Math.sin(t * 83), Y + rat * Math.sin(t * 97 + 1), 0); ship.rotation.set(0, AZ * D, S.turn); RK.userData.flame.set(S.p * (0.94 + 0.06 * Math.sin(t * 31)), clamp(thick(S.h), 0, 1), t); const n = tin.k; for (let i = 0; i < fins.length; i++) fins[i].rotation.z = n * [0.16, -0.1, 0.12, -0.18][i]; tin.update(dt); dial.set(S.q, smooth(0.35, 1, S.q)); dial.update(dt); bell.rotation.z = n * 0.22; dial.g.rotation.z = -0.42 * n; dial.g.position.set(0.12 * n, -0.5 - 0.16 * n, 0.62);
        chute.g.position.copy(tin.neck); if (tin.flat) chute.g.position.y = NOSE - 0.1; chute.g.position.applyAxisAngle(AXIS, S.turn).add(ship.position); chute.g.rotation.z = S.turn * 0.7; chute.update(dt);
        // The push on the nose, and the air that does it.
        const l = fly ? 1.75 * S.q : 0; { const e = smooth(0.15, 1, S.q); hot.setRGB(1, 0.72 - 0.58 * e, 0.3 - 0.26 * e); arrow.m.color.copy(hot); arrow.m.emissive.copy(hot); arrow.m.emissiveIntensity = 0.35; } if (l > 0.36) { arrow.set(p1.set(0, Y + NOSE + 0.2 + l, 0), 0, -l, 0); const k = 0.5 + 0.55 * S.q; arrow.g.scale.set(k, 1, k); } else arrow.show(false);
        const a = thick(S.h); air.step(dt, p2.set(0, Y, 0), 0.25 + S.v * 0.045, S.q, a, fly || S.mode === 'through' ? 0.85 : S.mode === 'stand' ? 0.45 : 0, t);
        if (S.mode === 'fly' && S.p > 0.2) for (const y = S.h - 1.9; S.py < y; S.py += 1.5 + S.v * 0.016) if (Math.random() < 0.35 + a) puffs.spawn((Math.random() - 0.5) * 0.35, STANDS + S.py, (Math.random() - 0.5) * 0.35, (Math.random() - 0.5) * 1.6, -2 - Math.random() * 3, (Math.random() - 0.5) * 1.6, (0.34 + Math.random() * 0.2) * (1 + 0.6 * (1 - a)), 1.7 + Math.random() * 1.1, '#ffffff', { grow: 2.3, drag: 1.8 });
        if (S.first && S.mode === 'fly' && S.q > 0.1) L.tag('dial', 'the push of the air', () => dialAt(p3), { side: 'r', gap: 10 });
        if (S.peak) { if (Math.abs(S.h - MOST) < 45 * AIR) L.tag('dial', `Max Q<small>${Math.round(MOST / 10) * 10} m</small>`, () => dialAt(p3), { side: 'r', col: '#ffb09c', gap: 10 }); else L.untag('dial'); }
        if (S.mode === 'slide') pane.set(a, S.v, S.q, `#${hot.getHexString()}`);
        L.loop('rocket', S.mode === 'fly' || S.mode === 'slide' ? 0.5 * S.p * (0.35 + 0.65 * a) : 0, 0.95 + 0.15 * S.p); L.loop('wind', fly ? clamp(0.55 * S.q, 0, 0.6) : S.mode === 'home' ? 0.2 : 0, 0.75 + S.v / 400);
        const c = S.mode === 'stand' || S.mode === 'home' || S.mode === 'slide' ? '' : S.first ? `${Math.round(S.h)}&nbsp;m` : S.mode === 'through' ? `${S.time.toFixed(1)}&nbsp;s|${S.best < S.time - 0.05 ? `best:&nbsp;${S.best.toFixed(1)}&nbsp;s` : ''}` : S.mode === 'fly' ? `${S.clock.toFixed(1)}&nbsp;s|${Math.round(S.h / 10) * 10}&nbsp;m` : `${Math.round(S.h)}&nbsp;m`; if (c !== S.chip) { S.chip = c; const [x, y] = c.split('|'); L.score(c ? `<span>${x}</span>${y ? `<small>${y}</small>` : ''}` : null); }
        hoop.update(dt); bits.update(dt); puffs.step(dt);
      },
      arrive() { clearSky(L); },
      dispose() { puffs.end(); },
    };
  },
};
