// The ion thruster, cut open, under a glass bell with no air in it. Open the tap: lazy xenon that pushes nothing. Tap an atom: an electron whirls through the
// magnets' field and knocks a bit of minus off it, and a plus lights up. Pull the lever: the pluses dive through the holes of two grids, thirty kilometres in one
// second. Hang a brick, an apple and a sheet of paper on the scale to see how hard that pushes. Then race a rocket with it, over the evening Earth (ionRace.js). Everything from sim/ions.js.
import * as THREE from 'three';
import { Ions, kmps } from '../../sim/ions.js';
import { IonView } from '../ionView.js';
import { Race } from '../ionRace.js';
import { rbox } from '../solidProps.js';
import { lathe, matte, mesh, paint } from '../things.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, AT = new THREE.Vector3(0.3, 1.4, 5), REST = -11, TEN = 10, SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880];

// ---------- What the engine may hold up ----------
// A brick, an apple and the sheet of paper, on a bench in front of the glass; a tap sends one to the hook of the scale, and the last one back. w: how many sheets of paper it weighs (5 g each)
const THINGS = { brick: { name: 'Brick', w: 500 }, apple: { name: 'Apple', w: 35 }, paper: { name: 'Paper', w: 1 } };
class Load {
  constructor(L, sheet, hook) {
    this.L = L; this.hook = hook; this.on = null; this.busy = false; this.tried = new Set(); const g = this.g = new THREE.Group(); L.add(g); g.visible = false; this.k = 0; const wood = matte('#c9955c'), dark = matte('#8a5f38'), string = matte('#f1e6cf'), tall = innerWidth < innerHeight; this.y = tall ? 0.72 : 1.00; this.z = 6.40; const X = this.X = tall ? [2.00, 2.41, 2.82] : [1.92, 2.32, 2.71];
    const mid = (X[0] + X[2]) / 2, long = X[2] - X[0] + 0.52; rbox(long, 0.05, 0.36, 0.015, wood, g, mid, this.y - 0.025, this.z); for (const s of [-1, 1]) for (const t of [-1, 1]) { const m = rbox(0.055, this.y - 0.04, 0.055, 0.012, dark, g, mid + s * (long / 2 - 0.12), (this.y - 0.04) / 2, this.z + t * 0.12); m.rotation.z = -s * 0.06; }
    const thing = (id, i, sit, make) => { const o = { id, ...THINGS[id], g: new THREE.Group(), sit, home: new THREE.Vector3(X[i], this.y + sit, this.z), k: 0, from: null }; g.add(o.g); make(o.g); this[id] = o; L.onTap(o.g, () => this.lay(id)); return o; }, line = (p, y0, y1, x = 0, z = 0) => { const m = mesh(new THREE.CylinderGeometry(0.004, 0.004, y1 - y0, 6), string, p, false); m.position.set(x, (y0 + y1) / 2, z); return m; };
    this.list = [
      thing('brick', 0, 0.33, p => { rbox(0.32, 0.17, 0.15, 0.014, matte('#c4593a'), p, 0, -0.245, 0); for (const x of [-0.08, 0, 0.08]) { const m = mesh(new THREE.CircleGeometry(0.022, 18).rotateX(-Math.PI / 2), matte('#7e3322'), p, false); m.position.set(x, -0.159, 0.01); } for (const x of [-0.115, 0.115]) rbox(0.010, 0.180, 0.160, 0.004, string, p, x, -0.245, 0); const a = line(p, -0.155, 0, 0), b = line(p, -0.155, 0, 0); a.position.x = -0.0575; a.rotation.z = -0.64; a.scale.y = 1.24; b.position.x = 0.0575; b.rotation.z = 0.64; b.scale.y = 1.24; }),
      thing('apple', 1, 0.34, p => { const red = paint('#d63a2c', { roughness: 0.35 }); const m = mesh(lathe([[0, 0.030], [0.035, 0.012], [0.075, 0.026], [0.100, 0.075], [0.103, 0.115], [0.085, 0.160], [0.050, 0.182], [0.022, 0.172], [0, 0.150]], 32), red, p); m.position.y = -0.350; const st = mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.07, 8), matte('#6b4a2c'), p); st.position.set(0.005, -0.165, 0); st.rotation.z = -0.14; const lf = mesh(new THREE.SphereGeometry(1, 14, 8), matte('#6fae3e'), p); lf.scale.set(0.045, 0.008, 0.022); lf.position.set(0.05, -0.150, 0.01); lf.rotation.z = 0.35; line(p, -0.135, 0); }),
      thing('paper', 2, 0.16, p => { if (sheet) { const c = sheet.clone(); c.visible = true; c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); p.add(c); } else { const m = mesh(new THREE.BoxGeometry(0.30, 0.42, 0.005), matte('#fffaf0'), p); m.position.y = -0.34; } }),
    ];
    for (const o of this.list) o.g.position.copy(o.home);
  }
  // It hangs from now on (the paper does from the start), or it goes back to the bench.
  put(id) { this.on = id; for (const o of this.list) o.k = o.id === id ? 1 : 0; }
  get weight() { return this.on && !this.busy ? this[this.on].w : 0; }
  back() { const o = this.on && this[this.on]; this.on = null; if (o) return this.L.tween(0.7, k => { o.k = 1 - k * k * (3 - 2 * k); }); }
  async lay(id) {
    const { L } = this; if (this.busy || this.on === id || !this.open || L.dead) return; this.busy = true; L.play('tick', 0.6, 1.2); this.signs(false); const old = this.back(), o = this[id]; if (old) await L.wait(0.25); await L.tween(0.8, k => { o.k = k * k * (3 - 2 * k); }); if (L.dead) return;
    this.on = id; this.busy = false; this.tried.add(id); L.play(o.w > 100 ? 'touchdown' : 'click', o.w > 100 ? 0.7 : 0.5, o.w > 100 ? 0.8 : 1.3); if (o.w > 100) L.rig.shake = 0.3; await L.wait(o.w > 1 ? 1.1 : 2.2); if (!L.dead && this.on === id) this.done?.(id);
  }
  signs(on) { const { L } = this; for (const o of this.list) if (on && o.id !== this.on) { const g = L.tag('lay-' + o.id, o.name, () => new THREE.Vector3(o.home.x, this.y + (o.id === 'paper' ? 0.20 : 0.19), this.z), { side: 't', col: '#ffd35c', gap: 10, tap: () => this.lay(o.id) }); g.fit = true; } else L.untag('lay-' + o.id); }
  update(t, up) {
    const h = this.hook(); for (const o of this.list) { const k = o.k, p = o.g.position; p.lerpVectors(o.home, h, k); p.y += 0.28 * Math.sin(Math.PI * k); const flat = 1 - k; o.g.rotation.set(o.id === 'paper' ? -1.25 * flat : 0, 0, k > 0.99 ? 0.03 * Math.sin(t * (o.id === 'paper' ? 7 : 2.6)) * (o.id === 'paper' ? up : 0.7) : 0); }
  }
}

export default {
  title: 'The ion thruster', speaker: 'alma', phone: true, models: ['engine_ion'], clear: true, hour: 20.6,
  view: { at: [-0.2, 1.75, 5], w: 6.6, h: 3.2, az: -6, el: 7, fov: 32 },
  build(L) {
    const M = L.models.engine_ion; if (!M) throw new Error('no ion engine model'); L.add(M.root); M.root.visible = true; M.root.position.copy(AT); const N = M.nodes, X = [M.root, ...M.root.children].find(o => o.userData.grids)?.userData || {}, own = parts(M.root);
    const phone = Math.min(innerWidth, innerHeight) < 520, tall = () => innerWidth < innerHeight, V = (at, w, h, tAt, tw, th, o = {}) => () => tall() ? { at: tAt, w: tw, h: th, az: -7, el: 5, fov: 32, ...o, ...(o.tall || {}) } : { at, w, h, az: -12, el: 5, fov: 30, ...o };
    const dish = (N.beam.userData.dish || [1.83, 0, 0]).slice(), sim = new Ions({ max: phone ? 240 : 320, xa: X.grids?.[0] ?? 0, xb: X.grids?.[1] ?? 0.14, hole: X.hole ?? 0.0275, dome: X.dome || [0.036, 0.6], holes: N.grid_b.userData.holes, feed: N.feed.userData.holes, tip: N.cathode.userData.tip, helper: N.neutral.userData.tip, dish: [dish[0] - 0.02, dish[1], 0.17] });
    const view = new IonView(L.fx, sim, AT, { looks: L.G.looks }), P = (x, y, z = 0) => new THREE.Vector3(AT.x + x, AT.y + y, AT.z + z); L.G.box = 4.5; L.G.focus.set(0, 1.6, 5).applyMatrix4(L.G.M); const limit = L.rig.limit; L.rig.limit = [34, 8, 26];
    css(); const S = { hits: 0, tapOn: 0, lever: 0, hot: 0, hot2: 0, lamp: 0, pull: 0, flow: 0, heat: 0, tilt: REST, tv: 0, free: false, aim: null, hint: null, pull4: 4, sheet: 0, tries: 0 };
    const views = {
      all: V([-0.45, 1.85, 5], 4.6, 2.3, [-0.75, 1.85, 5], 2.5, 2.7), room: V([-0.12, 1.42, 5], 1.75, 1.42, [-0.17, 1.42, 5], 1.16, 1.5), lever: V([0.18, 1.24, 5], 1.9, 1.62, [0.22, 1.24, 5], 1.45, 1.75), holes: V([0.33, 1.56, 5], 1.0, 0.74, [0.33, 1.56, 5], 0.62, 0.86, { az: -10, el: 3 }),
      beam: V([0.5, 1.46, 5], 2.6, 1.45, [0.42, 1.42, 5], 1.75, 1.7), helper: V([0.62, 1.68, 5], 2.4, 1.75, [0.42, 1.66, 5], 1.5, 1.9), scale: V([2.15, 1.36, 5], 3.1, 1.75, [2.56, 1.36, 5], 1.95, 2.0, { az: -6 }), dish: V([1.85, 1.42, 5], 1.3, 0.86, [1.85, 1.42, 5], 0.95, 1.1, { az: -6 }),
    };

    // ---------- What the player does ----------
    const open = () => { if (S.opened || L.dead) return; S.opened = true; L.untag('tap'); L.play('click', 0.6, 0.8); L.play('puff', 0.5, 0.7); L.tween(0.55, k => { S.tapOn = k; }).then(() => { S.flow = phone ? 90 : 125; }); };
    // Tapping an atom: the nearest one that is still whole. The electron flies a real corkscrew to it (sim/ions.js, zap).
    const nearest = (x, y, far = 1e9) => { let b = null, d = far; for (const a of sim.bits) { if (a.q || a.aim || a.past || Math.hypot(a.y, a.z) > 0.56 || a.z < -0.45) continue; const p = L.G.screen(P(a.x, a.y, a.z)), q = Math.hypot(p.x - x, p.y - y) + (a.z < -0.25 ? 10 : 0); if (q < d) { d = q; b = a; } } return b; };
    const zap = b => { if (!S.canZap || !b || L.dead) return false; const e = sim.zap(b, S.hits ? 1 : 2); if (!e) return false; S.shots = (S.shots || 0) + 1; view.ring(b, [0.6, 0.85, 1], 0.55); L.play('spark', 0.3, 1.5); if (!S.first) { S.first = true; L.timeScale = 0.36; L.say(''); } return true; };
    const press = e => { if (!S.canZap || L.dead) return; const b = nearest(e.clientX, e.clientY, 130); if (b) zap(b); }, hover = e => { S.mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; };
    L.G.canvas.addEventListener('pointerdown', press); L.G.canvas.addEventListener('pointermove', hover);
    sim.on.hit = (b, e) => { if (!e.own) return; view.ring(b, [0.86, 0.72, 1], 1.25); L.play('pop', 0.45, 1.5); L.chime(SCALE[S.hits % 10], 0.16, 1.1); S.hits++; L.pop('+', P(b.x, b.y, b.z)); if (S.hits === 1) { L.rig.shake = 0.35; L.play('plasma', 0.3, 1.4); } };
    sim.on.out = b => { if (S.volley && b.own) { S.gone = (S.gone || 0) + 1; b.lit = 1; view.flash(b.x, b.y, b.z); L.chime(SCALE[9 - Math.min(9, S.gone)] * 2, 0.10, 0.7); L.play('puff', 0.16, 1.9); } };
    // The lever on the power box. In the grid step it snaps on, later it sets how hard the grids pull.
    const setPull = v => { S.pull = v; }, throwIt = () => { if (!S.canThrow || L.dead) return; S.canThrow = false; L.untag('lever'); L.show(leverB, false); L.play('servo', 0.4, 1.2); L.tween(0.45, k => { S.lever = 0.4 * k; }).then(() => { L.play('click', 0.7, 0.7); setPull(2); S.on = true; }); };
    const leverB = L.button('right', { label: 'Pull the lever', key: 'Space', kind: 'gold big', onClick: throwIt }); L.show(leverB, false);
    const pullS = L.slider('right', { label: 'Pull', min: 1, max: 5, value: 1, step: 0.05, keys: ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'], fmt: v => `${v < 1.03 ? 1 : v.toFixed(1)}×`, ends: ['weak', 'strong'], bands: [], onChange: v => { setPull(v); S.lever = 0.2 + 0.8 * (v - 1) / 4; } }); pullS.pace = 0.32; L.show(pullS, false);
    const speedB = L.bar('left', { label: 'Speed', min: 0, max: 35, fmt: v => `${v.toFixed(0)} km`, col: '#b98cff', bands: [{ from: 29, to: 31.4, col: '#6fcf6a' }] }); L.show(speedB, false);
    const help = v => { if (sim.help === v || L.dead) return; sim.help = v; L.play(v ? 'servo' : 'click', 0.5, v ? 1.4 : 0.6); }, touchHelper = () => S.onHelper?.();
    for (const n of ['tap', 'flask', 'gas']) if (N[n]) L.onTap(N[n], open); L.onTap(N.volts, throwIt); L.onTap(N.neutral, touchHelper);
    const race = new Race(L, { phone });

    const load = new Load(L, N.sheet, () => { const a = S.tilt * D, q = N.scale?.position || { x: 2.35, y: 0.5 }; return new THREE.Vector3(AT.x + q.x + 0.5 * Math.cos(a), AT.y + q.y + 0.5 * Math.sin(a), AT.z + 0.01); });
    // ---------- The balance: the sheet's weight pulls its end down onto a stop, the beam's push lifts it. Level means: just as strong ----------
    const lifted = () => sim.push / S.full;   // S.full: what the beam pushes with at full power, set to one sheet of paper
    const weigh = dt => { const w = S.free ? load.weight : 1, aim = !S.free ? REST : w ? clamp(REST * (1 - lifted() / w), REST, 6) : 6 * clamp(lifted() * 4, 0, 1); S.tv += ((aim - S.tilt) * 16 - S.tv * 3.4) * dt; S.tilt += S.tv * dt; if (S.tilt < REST) { S.tilt = REST; S.tv = Math.abs(S.tv) * 0.2; } const a = S.tilt * D; N.beam.rotation.z = a; if (N.sheet) N.sheet.rotation.z = -a * 0.9 + 0.03 * Math.sin(L.t * 7) * clamp(lifted(), 0, 1); const px = dish[0] - (N.scale?.position.x ?? 2.35), py = dish[1] - (N.scale?.position.y ?? 0.5), c = Math.cos(a), s = Math.sin(a); sim.dish[0] = (N.scale?.position.x ?? 2.35) + px * c - py * s - 0.02; sim.dish[1] = (N.scale?.position.y ?? 0.5) + px * s + py * c; };
    S.full = phone ? 1360 : 1900;   /* measured: its mean at 4 on the slider, so one sheet hangs level and sways a little */
    const count = () => L.score(`<em>${Math.min(S.hits, TEN)}<small> of ${TEN} lit</small></em>`), signs = v => { if (v) { L.tag('plus', '+', () => P(-0.03, 0.42), { side: 't', col: '#ffb27a' }).e.classList.add('ion-sign'); L.tag('minus', '–', () => P(0.17, 0.42), { side: 't', col: '#8fd0ff' }).e.classList.add('ion-sign'); } else L.untag('plus', 'minus'); };
    const glide = (id, sec) => { S.view = id; L.rig.go(views[id](), sec); };

    L.script([
      { id: 'gas', enter: () => { glide('all', 1.6); L.tag('tap', 'Open the tap', () => P(-1.56, 0.93, 0.1), { side: 't', col: '#ffd35c', tap: open }).fit = true; }, say: 'This glass ball is full of <b>xenon</b>, a rare gas. Open the tap!', until: () => S.opened && S.tapOn >= 1, hint: 'Tap the little red handle beside the glass ball.', after: 8 },
      { id: 'lazy', enter: () => { glide('room', 2.6); L.cloth(true, 2.6); }, say: 'In it drifts, and bounces about. <b>Lazy stuff!</b> It dribbles out through the holes and pushes nothing.', ok: 'Wake it up!' },
      { id: 'zap', enter: () => { S.canZap = true; S.heatUp = true; L.play('fuse', 0.25, 1.3); }, say: 'The hot tip can throw <b>electrons</b>: tiny specks of minus. Aim for an atom: <b>tap one!</b>', until: () => S.hits > 0, hint: 'Tap one of the pale balls in the chamber.', after: 8, leave: () => { L.shout('Zap!', 'good', 1.2); } },
      { id: 'plus', enter: () => { L.timeScale = 0.6; S.canZap = false; }, update: () => { if (L.st > 2.4) S.canZap = true; }, say: 'It <b>knocked a speck of minus off</b>! What is left is a little <b>plus</b>, and it glows. That is an ion.', until: () => L.st > 5.2 || S.hits > 1, leave: () => { L.timeScale = 1; S.canZap = true; } },
      { id: 'ten', enter: count, update: count, say: 'Magnets make the electrons whirl round, so they don’t miss. <b>Light up ten!</b> Go on, quickly.', until: () => S.hits >= TEN, hint: 'Tap the pale balls, as fast as you like.', after: 14, leave: () => { S.canZap = false; L.shout('Ten!', 'good'); L.play('checkpoint', 0.5); } },
      { id: 'lever', enter: () => { L.score(null); glide('lever', 1.8); S.canThrow = true; L.show(leverB, true); L.grip('lever', () => leverTip(), { move: (dx, dy) => { S.drag = (S.drag || 0) + dx + Math.max(0, dy); if (S.drag > 26) throwIt(); } }, 'h'); }, say: 'Ten pluses, and nowhere to go. This <b>lever</b> makes one grid plus and the other minus. Pull it!', until: () => S.on, hint: 'Drag the red knob to the right, or press the button.', after: 8 },
      { id: 'dive', enter: () => { L.timeScale = 0.24; S.volley = true; S.gone = 0; S.flow = 0; signs(true); glide('holes', 1.3); }, say: '<b>Plus is pulled to minus!</b> Each one looks for a hole, dives through…', update: () => { if (S.gone >= 5 && !S.wh) { S.wh = true; S.heat = 0.7; S.flow = 300; L.shout('Whoosh!', 'good'); L.say('…and is gone. <b>Fast!</b> Nothing holds it back out there.'); } }, until: () => (S.gone >= 8 && L.st > 5) || L.st > 10, leave: () => { L.timeScale = 1; S.volley = false; } },
      { id: 'speed', enter: () => { signs(false); glide('beam', 2.2); S.heat = 1; S.flow = 480; S.pull = 1; pullS.set(1, true); L.show([pullS, speedB], true); S.good = 0; }, say: 'Now the tip works by itself. <b>15 kilometres in one second!</b> Pull harder, until they are <b>twice as fast</b>.', update: dt => { const v = kmps(S.pull); S.good = v > 29 && v < 31.4 ? S.good + dt : 0; L.hold(S.good > 0 ? S.good / 1.6 : -1); }, until: () => S.good > 1.6, hint: 'Push the slider up until the speed is in the green.', after: 12, leave: () => { L.hold(-1); L.shout('30 km!', 'good'); L.play('checkpoint', 0.6); } },
      { id: 'four', enter: () => { L.show(pullS, false); }, say: 'London to Paris in twelve seconds! But look: twice as fast took <b>four times the pull</b>.', ok: 'And that thing up there?', leave: () => { L.show(speedB, false); } },
      { id: 'helper', enter: () => { glide('helper', 1.6); S.pull = 4; L.tag('helper', 'Tap to switch off', () => P(0.44, 0.84), { side: 'r', col: '#8fd0ff', tap: touchHelper }).fit = true; S.onHelper = () => { S.onHelper = null; L.untag('helper'); help(false); S.off = true; }; S.act = touchHelper; }, say: 'The little <b>helper</b> throws the minus specks after them. What for? Switch it off!', until: () => S.off, hint: 'Tap the copper thing above the beam.', after: 8 },
      { id: 'back', update: () => { if (L.st > 2.2 && !S.huh) { S.huh = true; L.shout('Huh?', 'bad'); L.play('miss', 0.4, 0.8); L.say('They turn round! Every plus that leaves, leaves a <b>minus behind</b>. And minus pulls.'); } if (L.st > 4.4 && !S.onHelper && !S.again) { L.tag('helper', 'Switch it on again', () => P(0.44, 0.84), { side: 'r', col: '#ffd35c', tap: touchHelper }).fit = true; S.onHelper = () => { S.onHelper = null; S.again = true; L.untag('helper'); help(true); L.shout('Off they go!', 'good'); L.play('checkpoint', 0.5); }; } }, enter: () => { S.act = touchHelper; }, say: 'Watch the beam…', until: () => S.again && L.st > 6.2, leave: () => { S.act = null; } },
      { id: 'scale', enter: async () => {
        S.free = true; load.g.visible = true; load.put('paper'); if (N.sheet) N.sheet.visible = false; load.back(); while (sim.inside < sim.max * 0.8 && !L.dead) sim.let(true); S.heat = 1.25; S.flow = 520; S.pull = 4; S.lever = 0.8; glide('scale', 2); L.play('servo', 0.4, 1.1);
        load.done = id => {
          const n = load.tried.size, heavy = { brick: ['Not a wobble!', 'A brick weighs as much as <b>500 sheets of paper</b>. Try something lighter!'], apple: ['Still too heavy!', 'Even an apple weighs as much as <b>35 sheets of paper</b>. Try something else!'] }[id], last = load.tried.has('paper') && n > 1;
          if (heavy) { L.shout(heavy[0], 'small', 1.5); L.say(last ? heavy[1].replace(/ Try.*$/, ' One sheet is <b>all it can hold</b>.') : n > 1 ? heavy[1].replace(/Try.*$/, 'And the <b>paper</b>?') : heavy[1]); } else { L.shout('It floats!', 'good', 1.6); L.play('checkpoint', 0.6); L.say(last ? 'The beam is level! So this engine pushes just as hard as <b>one sheet of paper</b> weighs.' : 'It holds the paper up! And could it hold <b>the brick</b>, or <b>the apple</b>?'); }
          if (last) { load.open = false; S.weighed = L.st; } else load.signs(true);
        }; S.act = () => { const o = load.list.find(o => !load.tried.has(o.id)); if (o) load.lay(o.id); }; await L.wait(1.8); if (L.dead || L.stepId !== 'scale') return; load.open = true; load.signs(true); }, say: 'So fast! But <b>how hard</b> does it push? Hang something on the scale, and see what it can hold up.', hint: 'Tap the brick, the apple or the paper.', after: 9, until: () => S.weighed && L.st > S.weighed + 3.4, leave: () => { S.act = null; load.signs(false); } },
      { id: 'why', enter: () => { glide('dish', 1.8); L.wait(1.3).then(() => { if (L.stepId === 'why') L.timeScale = 0.3; }); }, say: 'Look at the plate: <b>thousands of tiny knocks</b>. The bits are terribly fast, but lighter than dust.', ok: 'And it wins?', leave: () => { L.timeScale = 1; } },
      ...race.steps(S, { glide }),
      { id: 'end', enter: async () => { L.goal('done'); await L.wait(1.5); if (L.dead) return; if (race.clean) L.goal('clean'); await L.wait(race.clean ? 1.5 : 0.1); if (L.dead) return; if (race.ace) L.goal('ace'); await L.wait(race.ace ? 1.5 : 0.6); if (!L.dead) L.finish(); }, say: 'One bang, and then nothing. Or a whisper that <b>never stops</b>. Now you know which one wins.' },
    ]);
    L.result = () => race.result();
    function leverTip() { const a = -80 * D * S.lever, v = N.volts, q = (v.userData.tip0 ||= new THREE.Vector3(-0.1125, 0.1341, 0)); return P(v.parent.position.x + v.position.x + q.x * Math.cos(a) - q.y * Math.sin(a), v.parent.position.y + v.position.y + q.x * Math.sin(a) + q.y * Math.cos(a), 0.03); }
    return { S, M, sim, view, race, views, open, zap, nearest, throwIt, pullS, help, P,
      load, key(e, down) { if (down && !e.repeat && L.stepId === 'scale' && /^Digit[123]$/.test(e.code)) load.lay(load.list[e.code[5] - 1].id); if (down && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) { const id = L.stepId; if (id === 'gas') open(); else if (id === 'scale') { if (e.code === 'Space') S.act?.(); } else if (S.canZap) { const c = L.G.screen(P(-0.5, 0)); zap(nearest(c.x + (Math.random() - 0.5) * 200, c.y + (Math.random() - 0.5) * 200)); } else S.act?.(); } if (race.on && /^Arrow/.test(e.code)) e.preventDefault(); },
      update(dt, t, real) {
        if (race.on) { load.g.visible = false; race.update(dt, real); return; }
        sim.flow = S.flow; sim.heat = S.heat * (phone ? 85 : 115); sim.pull = S.pull; sim.step(dt); view.sync(dt); weigh(dt); if (load.g.visible) load.update(L.t, clamp(lifted(), 0, 1));
        S.hot += ((S.heatUp ? 1 : 0) - S.hot) * Math.min(1, dt * 1.6); S.hot2 += ((sim.help && (S.on || S.heat > 0) ? 1 : 0) - S.hot2) * Math.min(1, dt * 4); S.lamp += ((S.pull > 0 ? 1 : 0) - S.lamp) * Math.min(1, dt * 9); own.glow(S.hot, S.hot2, S.lamp);
        if (N.tap) N.tap.rotation.z = (N.tap.userData.turn ?? -90) * D * S.tapOn; if (N.volts) N.volts.rotation.z = (N.volts.userData.turn ?? -80) * D * S.lever; speedB.set(S.pull > 0 ? kmps(S.pull) : 0);
        // The atom you would hit: under the mouse, or a gentle hint before the first tap.
        const want = S.canZap ? (S.mouse ? nearest(...S.mouse, 90) : !S.first && L.st > 1 ? (S.hint && !S.hint.q && !S.hint.aim && !S.hint.past ? S.hint : (S.hint = nearest(L.G.screen(P(-0.42, 0.2)).x, L.G.screen(P(-0.42, 0.2)).y))) : null) : null; if (want && !S.ring) { S.ring = L.tag('aim', '', () => P(S.want.x, S.want.y, S.want.z), { side: 'c', gap: 0 }); S.ring.e.className = 'gl-aim ion-aim'; } S.want = want || S.want; if (!want && S.ring) { L.untag('aim'); S.ring = null; }
        const n = sim.charged; L.loop('plasma', S.heat > 0 ? 0.05 + 0.10 * clamp(n / 90, 0, 1) : 0.05 * clamp(n / 10, 0, 1), 0.8, 0.3); L.loop('ion', S.pull > 0 && S.heat > 0 ? 0.16 + 0.05 * S.pull : 0, 0.75 + 0.12 * S.pull, 0.25); L.loop('fan', S.flow > 0 && S.heat === 0 && L.stepId === 'lazy' ? 0.05 : 0, 1.6, 0.4);
      },
      dispose() { L.G.canvas.removeEventListener('pointerdown', press); L.G.canvas.removeEventListener('pointermove', hover); race.dispose(); if (N.sheet) N.sheet.visible = true; own.back(); for (const n of ['tap', 'volts', 'beam', 'sheet']) if (N[n]) N[n].rotation.z = 0; M.root.removeFromParent(); L.rig.limit = limit; } };
  },
};
function css() {
  if (document.getElementById('gl-css-ion')) return; const e = document.createElement('style'); e.id = 'gl-css-ion'; e.textContent = `
  .ion-aim b { opacity: 0; } .ion-aim i { left: -25px; top: -25px; width: 42px; height: 42px; border-width: 4px; border-color: var(--sun); animation: ionaim 1s ease-in-out infinite; } @keyframes ionaim { 50% { transform: scale(1.25); opacity: .65; } }
  .gl-tag.ion-sign b { font-size: 30px; line-height: 24px; padding: 3px 13px 8px; }`; document.head.append(e);
}
// The parts of the model that light up get materials of their own, and give them back at the end.
function parts(root) {
  const was = [], mats = { cathode: [], neutral: [], cable: [] }; root.traverse(o => { if (!o.isMesh) return; let p = o; while (p && !mats[p.name]) p = p.parent; const m = o.material; if (p && !Array.isArray(m) && /hot|lamp/.test(m.name)) { was.push([o, m]); const c = o.material = m.clone(); c.name = m.name; c.emissive?.set(/hot/.test(m.name) ? '#ff7a26' : '#ffb52e'); mats[p.name].push(c); } });
  return { glow(a, b, c) { for (const [k, v] of [['cathode', a], ['neutral', b], ['cable', c]]) for (const m of mats[k]) m.emissiveIntensity = v * (k === 'cable' ? 1 : 1.15); }, back() { for (const [o, m] of was) { o.material.dispose(); o.material = m; } } };
}
