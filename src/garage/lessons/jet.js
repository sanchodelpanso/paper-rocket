// The jet engine, cut open, on a swing in front of the garage, and the player is the air. Pull off the cover, get small, and go through: a kick sets the fan going and it sucks us in; hold on, and we are squeezed
// together row by row, up to a golden gate; let go there; a spark, and we shoot out over a wheel. That wheel whirls for itself until its nut holds it on the fan's shaft. From then on every bang turns the fan:
// squeeze, let go, squeeze, let go, faster and faster, until the engine breathes alone. Its push swings it to the left; a pointer on a dial shows how hard. Then a balloon carries the whole stand up. Fewer and
// fewer of us come in, and good squeezes keep the fire alive a little longer than it would burn alone; in the end it goes out, and the engine has to be lit again in a dive.
// Needle, heat and push come from sim/jetEngine.js, the gulps from sim/jetBreath.js (drawn by jetGulp.js), the rules of the dive are in jetGame.js, the stand in jetStage.js, the engine at work in jetRig.js, balloon and flight in jetSky.js.
import * as THREE from 'three';
import { Breath, SELF } from '../../sim/jetBreath.js';
import { JET } from '../../sim/jetEngine.js';
import { reach } from '../../sim/reach.js';
import { AIR as DEEP } from '../../sim/size.js';
import { narrator } from '../../story/narrator.js';
import { el } from '../../ui/widgets.js';
import { Confetti, Ring } from '../fair.js';
import { AIR, Dive, HOT, Lever, Swing, THICK, THIN } from '../jetGame.js';
import { Gulps } from '../jetGulp.js';
import { JetRig } from '../jetRig.js';
import { Chute, fly, Lift, Wisps } from '../jetSky.js';
import { AXIS, BACK, Glint, Rush, Stand, Z } from '../jetStage.js';
import { Arrow, matte, mesh, paint } from '../things.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = t => t * t * (3 - 2 * t), PI = Math.PI, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const OUT = Math.round(THIN / 10) * 10, TOPH = OUT + 300, LOWH = 95 * DEEP, OLD = reach('racer', TOPH).top, GULP = 14;   // where a fire goes out that nobody helps · where the balloon lets go · where the parachute opens · how high the racer gets · balls in a gulp at the ground
const PRESS = { suck: 'Kick the fan', squeeze: 'Squeeze', bang: 'Spark!', nut: 'Nut on', pump: 'Squeeze', rise: 'Squeeze', drop: 'Let go!', dive: 'Squeeze' };
const CSS = `.gl.jet .w-gauge { width: 150px; box-sizing: border-box; padding: 10px 12px 12px; } .gl.jet .g-base { stroke: rgba(255, 255, 255, .2); } .gl.jet .g-tick { stroke: rgba(255, 255, 255, .5); } .gl.jet .g-needle path { fill: #fff; } .gl.jet .g-pin { fill: var(--sun); stroke: none; } .gl.jet .w-gauge .w-val { font-size: 16px; } .gl.jet .w-gauge.good .w-val { color: #8bea6a; }
.gl.jet .w-bar { width: 78px; box-sizing: border-box; padding: 10px 8px 12px; } .gl.jet .w-bar .b-tube { height: 104px; margin-bottom: 2px; } .gl.jet .w-bar .w-val { display: none; } .gl.jet .w-bar.warn { animation: jetwarn .22s linear infinite alternate; } @keyframes jetwarn { to { background: rgba(190, 40, 20, .85); } }
.gl.jet .w-btn.big { min-width: 178px; justify-content: center; }
.gl.jet .w-btn.want { animation: jetwant .8s ease-in-out infinite alternate; } @keyframes jetwant { to { box-shadow: 0 5px 0 rgba(10, 18, 30, .45), 0 0 0 7px rgba(255, 226, 122, .65); } }
.gl.jet .jet-alt { width: 104px; box-sizing: border-box; text-align: center; padding: 10px 8px 11px; } .jet-alt div { position: relative; height: 150px; margin: 7px 6px 7px; border-radius: 9px; overflow: hidden; background: #90a9c4; } .jet-alt i { position: absolute; left: 0; right: 0; display: grid; place-items: center; font: 600 12.5px/1.05 var(--round); font-style: normal; color: rgba(20, 34, 52, .8); } .jet-alt .j-ok { background: #6fcf6a; } .jet-alt .j-low { background: #ff6a4a; } .jet-alt u { position: absolute; left: 0; right: 0; height: 5px; margin-bottom: -2.5px; background: #fff; box-shadow: 0 0 0 2px #26323f; } .jet-alt .j-old { position: absolute; left: 0; right: 0; height: 0; border-top: 3px dashed #d93a2b; } .jet-alt.good .w-val { color: #8bea6a; }
.gl.jet .gl-tag.slot b { font-size: 21px; padding: 6px 16px 8px; animation: jetslot .7s ease-in-out infinite alternate; } @keyframes jetslot { to { transform: translateX(-50%) translateY(-5px); } }
@media (max-width: 900px), (max-height: 560px) { .gl.jet .w-gauge { width: 118px; padding: 8px 9px; } .gl.jet .w-bar { width: 66px; } .gl.jet .w-bar .b-tube { height: 74px; } .gl.jet .w-btn.big { min-width: 132px; } .gl.jet .jet-alt { width: 88px; } .jet-alt div { height: 108px; } .jet-alt i { font-size: 11px; } }
@media (max-aspect-ratio: 1/1) and (max-width: 520px) { .gl.jet .gl-top h2 { max-width: 68px; font-size: 16px; } .gl.jet .gl-low { grid-template-columns: auto 1fr; } .gl.jet .gl-left { flex-wrap: nowrap; } .jet-alt div { height: 66px; margin: 5px 5px 4px; } .jet-alt i { font-size: 10px; } .jet-alt .j-thin br, .jet-alt .j-ok br { display: none; } .gl.jet .w-bar .b-tube { height: 66px; } }
@media (max-height: 560px) and (min-aspect-ratio: 1/1) { .gl.jet .gl-left { flex-flow: column nowrap; align-items: flex-start; } .gl.jet .gl-low { grid-template-columns: minmax(min-content, 1fr) minmax(200px, 520px) minmax(min-content, 1fr); } .gl.jet .gl-mid { grid-column: 2; } .jet-alt div { height: 80px; margin: 5px 5px 4px; } .jet-alt i { font-size: 10px; } .jet-alt .j-thin br, .jet-alt .j-ok br { display: none; } }`;


export default {
  title: 'The jet engine', models: ['engine_jet', 'balloon', 'chutes'], clear: true,
  view: { at: [0, 3.05, Z], w: 8.4, h: 4.2, az: -16, el: 6, fov: 34 },
  build(L) {
    if (!document.getElementById('gl-css-jet')) { const s = document.createElement('style'); s.id = 'gl-css-jet'; s.textContent = CSS; document.head.append(s); } L.root.classList.add('jet');
    const lever = new Lever(), stand = new Stand(L.set, lever), J = new JetRig(L), sw = new Swing(), glint = new Glint(L.fx), rush = new Rush(L.fx), paper = new Confetti(L.fx, 320), lift = new Lift(L, stand), chute = new Chute(L), wisps = new Wisps(L), N = J.N, again = !!L.had.done, B = new Breath(), gulps = new Gulps(L.set, J, out => out.copy(L.rig.here || V3(0, 3, 20)));
    const S = { mode: 'cover', hold: false, k: 0, h: 0, g: null, fan: 0.05, flame: 0, easy: 0, boost: 0, hiss: 0, dive: null, rang: false, lock: 0 };
    const tall = () => innerWidth < innerHeight, flat = () => !tall() && innerHeight < 560, touch = matchMedia('(pointer: coarse)').matches, tell = (id, html) => { const t = narrator.say(id); L.say(html || t); }, said = (sec = 1.2) => narrator.over && L.st > sec;
    // Every view for a wide screen, a tablet held upright and a phone on its side: [x, y over the stand's foot, w, h, az, el, fov]
    const VIEW = {
      cover: [[0, 3.05, 7.6, 3.7, -16, 5, 34], [0.05, 3.1, 6.3, 4.6, -34, 7, 40], [0, 3.0, 8.0, 2.9, -14, 5, 34]], mouth: [[-1.75, 3.08, 4.9, 2.5, -12, 4, 32], [-1.7, 3.05, 4.4, 3.4, -18, 5, 36], [-1.6, 3.02, 5.4, 2.25, -10, 4, 32]], mid: [[-0.75, 3.08, 5.6, 2.6, -6, 4, 32], [-0.75, 3.05, 5.0, 3.6, -14, 5, 36], [-0.6, 3.02, 6.2, 2.3, -6, 4, 32]],
      fire: [[0.75, 3.08, 5.4, 2.6, 4, 4, 32], [0.6, 3.05, 5.0, 3.6, 4, 5, 36], [0.7, 3.02, 6.2, 2.35, 3, 4, 32]], near: [[0, 3.1, 7.4, 3.0, -7, 4, 32], [0, 3.05, 6.3, 3.8, -24, 6, 38], [0, 3.02, 8.0, 2.5, -7, 4, 32]], dial: [[-0.75, 2.72, 8.4, 4.9, -5, 3, 34], [-0.75, 2.65, 6.1, 5.4, -20, 5, 38], [-0.75, 2.18, 8.6, 4.15, -5, 3, 34]],
      wide: [[1.5, 10.5, 24, 23, -10, 1, 40], [0.5, 10, 14, 24, -14, 1, 44], [1.5, 8.6, 24, 21, -10, 1, 40]], sky: [[-0.6, 2.75, 8.4, 4.9, -8, 11, 38], [-0.6, 2.7, 6.3, 5.6, -20, 12, 42], [-0.5, 2.6, 8.6, 3.7, -8, 11, 38]],
    };
    const view = (name, o = {}) => { const [x, y, w, h, az, e, fov] = VIEW[name][tall() ? 1 : flat() ? 2 : 0]; return { at: [x, y + stand.y, name === 'wide' ? BACK : Z], w, h, az, el: e, fov, ...o }; };
    // Takes the camera along with something fast, without the lag of a glide.
    const carry = (dx, dy) => { const r = L.rig; if (r.view) { r.view.at[0] += dx; r.view.at[1] += dy; } r.v.at.x += dx; r.v.at.y += dy; if (r.from) { r.from.at.x += dx; r.from.at.y += dy; } };
    const light = (box, p = J.at) => { L.G.box = box; L.G.focus.set(p.x, p.y - 0.3, Z - 0.4).applyMatrix4(L.G.M); };
    stand.stow = 1; J.at.copy(stand.place(0)); light(6.5); J.demo = { n: 0.05, gas: 0 }; J.air = false; J.glow = 0;

    const note = (...a) => { const g = L.tag(...a); g.fit = true; return g; };   // a label that stays on a phone's screen

    // ---------- The one button, and the instruments ----------
    // The button does what the moment needs: kick, squeeze (as long as it is held), light. A press on the picture does the same.
    const go = L.button('right', { label: 'Squeeze', key: 'Space', hold: true, kind: 'gold big', onDown: () => press(true), onUp: () => press(false) }), spin = L.w('gauge', 'left', { label: 'Fan speed', min: 0, max: 0.6, bands: [{ from: 0, to: SELF, col: '#ffb27a' }, { from: SELF, to: 0.6, col: '#6fcf6a' }] }), fan = L.w('gauge', 'left', { label: 'Fan speed', min: 0, max: 0.6, bands: [{ from: 0, to: 0.2, col: '#ff8a6b' }, { from: 0.2, to: 0.6, col: '#6fcf6a' }] }), heat = L.bar('left', { label: 'Heat', min: 480, max: HOT, bands: [{ from: 890, to: HOT, col: '#ff4a2a' }], col: '#ffd35c' });
    const alt = { el: el('<div class="w jet-alt"><span class="w-lab">Height</span><div><i class="j-thin">thin <br>air</i><i class="j-ok">air <br>enough</i><i class="j-low"></i><s class="j-old"></s><u></u></div><b class="w-val"></b></div>', L.left) }; { const q = c => alt.el.querySelector(c), pc = h => clamp(h / (TOPH + 50), 0, 1) * 100; q('.j-thin').style.cssText = `bottom:${pc(THICK)}%;top:0`; q('.j-ok').style.cssText = `bottom:${pc(LOWH)}%;height:${pc(THICK) - pc(LOWH)}%`; q('.j-low').style.cssText = `bottom:0;height:${pc(LOWH)}%`; q('.j-old').style.bottom = `${pc(OLD)}%`; const u = q('u'), v = q('.w-val'); alt.set = h => { u.style.bottom = `${pc(h)}%`; const t = `${Math.round(h / 10) * 10} m`; if (v.textContent !== t) v.textContent = t; alt.el.classList.toggle('good', h < THICK && h > LOWH); }; }
    const height = h => { S.h = h; alt.set(Math.max(0, h)); const t = Math.max(0, Math.round(h)); if (t !== S.told) { S.told = t; L.score(`<b>${t}</b><small> m</small>`); } };   // the height, on the card and at the top
    const all = [go, spin, fan, heat, alt]; L.show(all, false); const cards = (...on) => { for (const w of all) L.show(w, on.includes(w)); }, mode = (m, ...on) => { S.mode = m; S.hold = false; if (PRESS[m]) { go.label(PRESS[m]); cards(go, ...on); } else cards(...on); go.el.classList.toggle('want', !!PRESS[m]); S.did = false; };
    function press(on) {
      if (on && !S.did) { S.did = true; go.el.classList.remove('want'); } const m = S.mode; if (['squeeze', 'pump', 'rise', 'dive'].includes(m)) S.hold = on && !(m === 'dive' && S.lock > 0); if (!on) return;
      if (m === 'suck') kick(); else if (m === 'bang') spark(); else if (m === 'nut') turnNut(); else if (m === 'drop') S.dropped = true;
    }
    const pad = mesh(new THREE.PlaneGeometry(30, 16), matte('#fff'), L.add(new THREE.Group()), false); pad.visible = false; L.onDrag(pad.parent, { can: () => ['suck', 'squeeze', 'bang', 'pump', 'rise', 'dive'].includes(S.mode), start: () => press(true), move: () => {}, end: () => press(false) });

    // ---------- We are the air ----------
    const row = i => 262 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][i] / 12);
    function kick() { if (S.in >= GULP) return; const n = Math.min(GULP - S.in, 5); S.in += n; S.g ||= gulps.gulp(); S.g.more(n); S.fan = Math.min(0.42, S.fan + 0.24); L.play('puff', 0.45, 0.8 + S.in * 0.03); L.play('servo', 0.25, 1.5); L.chime(row(Math.floor(S.in / 5) * 2), 0.16, 0.8); L.pop(`+${n}`, J.pos(-2.9, 0.9, 0.9)); }
    const bangs = (hit, a = 1) => { S.flame = 1; J.sparks(10); L.play('whoomph', clamp(0.32 + 0.30 * hit * a, 0, 0.8), 0.85 + 0.5 * B.n + 0.15 * hit); L.rig.shake = Math.max(L.rig.shake, 0.35 + 0.5 * hit * a); gulps.flash = 1; };
    // What the gulp in hand does: B says how far it is.
    function breathe(dt, o = {}) {
      B.step(dt, { hold: S.hold, easy: S.easy, ...o }); const e = B.event; if (e === 'in' && S.mode !== 'squeeze') { S.g = gulps.gulp(Math.max(1, Math.round(GULP * (o.air ?? 1)))); L.play('puff', 0.22, 1.1 + B.n); } if (S.g && B.on) { S.g.k = B.k; if (S.g.state !== 'run') S.g.go('run'); }
      if (e === 'row') L.chime(row(B.row) * (1 + 0.5 * B.n), 0.10, 0.35); else if (e === 'gate') { L.play('beep', 0.30, 1.5); gulps.flash = 0.6; } else if (e === 'burp') { S.g?.go('burp'); S.g = null; S.hold = false; J.soot(10, [0.8, 0.86, 0.92]); L.play('backfire', 0.55, 0.7); L.play('puff', 0.6, 0.6); L.rig.shake = 1.6; L.shout('Burp!', 'bad', 1.2); }
      gulps.gate(['squeeze', 'pump', 'rise', 'dive'].includes(S.mode), B.on ? B.k : 0); return e;
    }
    function spark() { if (!S.g || S.g.state !== 'wait') return; S.g.go('fire'); S.g = null; J.sparks(); L.play('spark', 0.45, 1); bangs(1); for (const y of [-0.62, 0.62]) for (const x of [0.2, 0.55, 0.9]) J.S.burst(x, y, 34, { speed: 3.2, life: 0.42, r: 0.05, c: [1, 0.80, 0.36], glow: 0.92, drag: 6, z: -0.9 }); J.S.burst(1.75, 0, 60, { speed: 8, life: 0.55, r: 0.04, c: [1, 0.66, 0.24], glow: 0.8, spread: 0.7, dir: 0, drag: 2.5, z: -0.9 }); L.shout('Bang!', 'good', 1.2); L.wait(0.16).then(() => { if (!L.dead) { W.v = 1.7; L.play('servo', 0.45, 1.8); } }); S.banged = L.t; }

    // ---------- The wheel behind the fire: loose on the shaft, or held by its nut ----------
    // Nobody turns the fan but the wheel. Loose, the wheel whirls for itself; with the nut on, wheel, shaft and fan are one.
    const nut = new THREE.Group(), W = { held: false, k: 0, v: 0, a: 0 }; mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.15, 6).rotateZ(PI / 2), paint('#e8483a'), nut); mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.2, 20).rotateZ(PI / 2), paint('#dfe5ea', { metalness: 0.6, roughness: 0.3 }), nut); nut.visible = false; L.add(nut);
    function turnNut() { if (S.mode !== 'nut' || W.held) return; W.held = true; L.play('servo', 0.45, 1.3); } L.onTap(nut, turnNut);
    const wheel = (dt, real) => {
      const was = W.k; W.k = clamp(W.k + (W.held ? 1 : -1) * real / 0.45, 0, 1); const one = W.k === 1; if (one && was < 1) { L.play('decouple', 0.6, 1.2); L.rig.shake = 0.5; J.S.burst(2.05, 0, 24, { speed: 3, life: 0.4, r: 0.016, c: [1, 0.86, 0.4], z: -0.9 }); S.fan = Math.max(S.fan, 0.10); glint.run(1.7, -2.75, 0.8); }
      if (nut.visible) { const e = ease(W.k), a = J.pos(1.75, (flat() ? -1.10 : -1.32) + 0.05 * Math.sin(L.t * 2.4), 0.9), b = J.pos(2.06, 0, 0.12); nut.position.lerpVectors(a, b, e); nut.position.x += 0.35 * Math.sin(PI * e); nut.rotation.x = one ? J.a : L.t * 0.6 + e * 14; }
      J.still = one ? null : ['turbine']; if (one) W.a = J.a; else { W.v *= Math.exp(-dt * 0.22); N.turbine.rotation.x = W.a += W.v * 14 * dt; }
      if (['bang', 'nut'].includes(S.mode) && S.banged && L.t > S.banged + 0.5) { const how = v => v > 0.5 ? 'whirls!' : v > 0.03 ? 'turns' : 'stands still'; note('w1', `Wheel <small>${how(one ? S.fan : W.v)}</small>`, () => J.pos(1.7, 0.98, 0.1), { side: 't', col: '#ffd35c' }); note('w2', `Fan <small>${how(S.fan)}</small>`, () => J.pos(-2.5, 0.98, 0.1), { side: 't', col: '#8fd0ff' }); } else L.untag('w1', 'w2');
    };

    // ---------- The orange handle ----------
    const knob = () => stand.knob(lever.at(S.k)), grab = { start: () => { S.held = true; }, move: (dx, dy) => { const a = L.G.screen(stand.knob(lever.at(0.4)), {}), b = L.G.screen(stand.knob(lever.at(0.6)), {}), ux = (b.x - a.x) / 0.2, uy = (b.y - a.y) / 0.2; setK(S.k + (dx * ux + dy * uy) / Math.max(1, ux * ux + uy * uy)); }, end: () => { S.held = false; } };
    const setK = v => { S.k = clamp(v, 0, 1); S.touched = true; }, handle = on => { if (on && !S.grip) S.grip = L.grip('handle', knob, grab, 'h'); else if (!on && S.grip) { L.untag('handle'); S.grip = null; } };
    const zone = new THREE.Group(), zm = mesh(new THREE.PlaneGeometry(6.4, 3.4), matte('#fff'), zone, false); zm.position.set(-1.6, 1.0, BACK + 0.4); zm.visible = false; stand.g.add(zone); L.onDrag(zone, { can: () => !!S.grip, start: grab.start, move: (p, dx, dy) => grab.move(dx, dy), end: grab.end });
    // ---------- The cover ----------
    const off = async () => { N.shell_front.userData.gone = true; for (let i = 0; i < 5; i++) { L.play('tick', 0.6, 1 + i * 0.1); if (i < 4) await L.wait(0.07); if (L.dead) return; } L.play('decouple', 0.6, 0.8); L.untag('cover'); const p = N.shell_front.position, a = p.clone(); await L.tween(0.75, k => { if (L.dead) return; const e = k * k; p.set(a.x + 0.4 * e, a.y + (2.6 * k - 1.2 * e) * 0.8, a.z + 7.5 * e + 1.2 * k); N.shell_front.rotation.x = -0.9 * e; }); if (L.dead) return; N.shell_front.visible = false; S.open = true; L.play('touchdown', 0.3, 0.7); };
    const pull = d => { if (S.open || N.shell_front.userData.gone) return; S.pull = Math.min(1, (S.pull || 0) + d); N.shell_front.position.set(0, 0.25 * S.pull, 0.9 * S.pull); if (S.pull > 0.42) off(); }; delete N.shell_front.userData.gone;
    L.onTap(N.shell_front, () => { if (S.mode === 'cover') pull(1); });

    // ---------- Arrows for the push ----------
    const gasA = new Arrow(L.set, '#ff9a3c', { r: 0.075 }), pushA = new Arrow(L.set, '#e23b2e', { r: 0.075 }), arrows = on => { S.arrows = on; if (!on) { gasA.show(false); pushA.show(false); L.untag('gas', 'push'); } else { note('gas', 'Gas', () => gasA.tip, { side: 't', col: '#ffb872' }); note('push', 'Push', () => pushA.tip, { side: 't', col: '#ff9d84' }); } };

    // ---------- The ways of the story ----------
    const reveal = async () => { L.play('servo', 0.5, 0.7); await L.tween(1.5, k => { stand.stow = 1 - ease(k); }); if (!L.dead) { L.play('decouple', 0.45, 0.9); L.rig.shake = 0.5; } };
    const drop = () => { S.dive = new Dive({ from: S.h, n: Math.max(0.04, Math.min(0.12, J.e.n)) }); J.e = S.dive.e; J.hold = true; S.freeT = 0; S.dy0 = J.at.y - S.dive.h; stand.g.updateMatrixWorld(); S.lock = 0; B.end(null, 0); L.play('decouple', 0.7, 0.8); L.play('chute', 0.2, 1.6); S.x0 = J.at.x; };
    const ringAt = () => { const F = { ...S.F }; for (let i = 0; i < 230; i++) fly(F, 1 / 50); S.ring ||= new Ring(L.set, { r: 3.2, axis: 'x', ball: 0.7, every: 0.55 }); S.ring.at(F.x, F.y, Z).light('next'); S.ring.g.rotation.z = F.turn; S.ringX = F.x; S.ring.g.visible = true; };
    const DOWN = () => tall() ? 1.36 : 1.02;   // how steeply the falling engine points down
    const key = touch ? 'Press the big button, or the picture.' : 'Press the big button, or hold <b>Space</b>.', HOLD = touch ? 'Hold the big button until we are in the <b>golden gate</b>. Then let go.' : 'Hold <b>Space</b> until we are in the <b>golden gate</b>. Then let go.';

    L.script([
      { id: 'cover', get view() { return view('cover'); }, sec: 0.01, enter: () => { tell('jtcover', 'No pistons. No propeller. And still stronger than ten of our old engines. <b>Pull the cover off!</b>'); note('pull', 'Pull!', () => J.pos(0.2, 0.42, 1.0 + (S.pull || 0)), { side: 't', col: '#ffd35c' }).e.classList.add('slot'); L.grip('cover', () => J.pos(0.2, 0.05, 1.0 + (S.pull || 0)), { move: (dx, dy) => pull(Math.hypot(dx, dy) / 190), end: () => { if (!N.shell_front.userData.gone) S.back = true; } }, 'o'); }, until: () => S.open, hint: touch ? 'Drag the yellow grip, or just tap the cover.' : 'Drag the yellow grip, or just click on the cover.', after: 8 },
      { id: 'suck', get view() { return view('mouth'); }, sec: 1.8, enter: () => { S.mode = 'in'; S.in = 0; L.untag('pull'); L.cloth(true, 1.7); L.play('checkpoint', 0.4); tell('jtin', 'Now we make ourselves very, very small. <b>We are the air!</b> Kick that big fan, and it sucks us in.'); L.wait(1.1).then(() => { if (!L.dead) mode('suck'); }); }, hint: touch ? 'Tap the big button, or the fan.' : 'Press the big button, or <b>Space</b>.', after: 8, until: () => S.in >= GULP && (S.inT ||= L.t) && L.t > S.inT + 0.7 },
      { id: 'squeeze', get view() { return view('mid'); }, sec: 1.2, enter: () => { mode('squeeze'); L.score(`<b>${GULP}</b><small> balls of air</small>`); tell('jtsq', 'Now <b>squeeze!</b> Hold on tight, until we are in the <b>golden gate</b>. Then let go.'); },
        update: () => { if (!S.g && L.t > (S.newAt || 0)) { S.g = gulps.gulp(GULP); L.play('puff', 0.4, 1); } }, hint: HOLD, after: 9, until: () => S.inside && L.t > S.inside + 0.5 },
      { id: 'bang', get view() { return view('fire'); }, sec: 1.2, enter: () => { mode('bang'); tell('jtbang', 'Still fourteen, but in such a <b>little room!</b> And hot already. And now: <b>a spark!</b>'); }, hint: key, after: 7, until: () => S.banged && L.t > S.banged + 1.5 },
      { id: 'nut', get view() { return view('near'); }, sec: 1.3, enter: () => { mode('nut'); L.score(null); nut.visible = true; L.play('pop', 0.5, 1.1); tell('jtnut', 'See that? The wheel whirls, but the fan <b>stands still</b>. Who sucks in the next gulp? <b>Put the nut on!</b>'); }, hint: 'The red <b>nut</b> holds the wheel on the shaft. Put it on!', after: 9, until: () => W.k === 1 && (S.oneT ||= L.t) && L.t > S.oneT + 0.9 },
      { id: 'pump', get view() { return view('near'); }, sec: 0.8, enter: () => { mode('pump', spin); J.air = true; J.glow = 1; B.n = S.fan; B.burps = 0; tell('jtpump', 'Now every bang turns the fan. Squeeze, let go! Squeeze, let go! <b>Faster and faster</b>, into the green!'); },
        update: () => { S.calm = clamp((L.st - 16) / 14, 0, 1); if (flat() && L.st > 6 && narrator.over && !S.quiet) { S.quiet = true; L.say(''); } }, hint: HOLD, after: 10, until: () => S.alone },
      { id: 'self', enter: () => { mode('run'); J.demo = null; J.e.reset(SELF, true); S.cut = 0; gulps.gate(false); if (!B.burps) L.shout('It runs by itself!', 'ace', 2.2); else L.shout('It runs by itself!', 'good', 2.2); L.play('win', 0.4); note('t1', 'Fire', () => J.pos(0.5, 1.05, 0.1), { col: '#ffb27a' }); note('t2', 'Wheel', () => J.pos(1.75, -1.0, 0.1), { side: 'b', col: '#ffd35c' }); note('t3', 'Fan', () => J.pos(-2.7, 1.05, 0.1), { col: '#8fd0ff' }); tell('jtself', 'Hands off, and listen! She breathes <b>by herself</b>. The fire turns the wheel, the wheel turns the fan, the fan feeds the fire.'); }, update: dt => { S.gl = (S.gl || 0) - dt; if (S.gl < 0) { S.gl = 1.05; glint.run(1.7, -2.75, 0.8); } }, until: () => said(4), leave: () => L.untag('t1', 't2', 't3') },
      { id: 'push', get view() { return view('dial'); }, sec: 1.8, enter: () => { nut.visible = false; cards(heat); S.k = 0; S.touched = false; S.rang = false; stand.pose({ a: sw.a, handle: lever.at(0) }, 0.001); reveal().then(() => { if (!L.dead) { handle(true); arrows(true); } }); tell('jtpush', 'We all shoot out to the right. And what does she do? Pull the <b>orange handle</b> to the left, and ring the <b>bell!</b>'); }, update: () => { if (!S.rang && sw.a > lever.hi - 0.06) { S.rang = true; stand.ding(7); L.play('hoop', 0.6, 0.8); L.chime(1180, 0.5, 2.6); L.shout('Ding!', 'good', 1.4); paper.burst(stand.tip(V3()).add(V3(0, 0.3, 0.6)), 60); } }, until: () => S.rang && L.st > 0.5, hint: touch ? 'Pull the yellow grip all the way to the <b>left</b>.' : 'Pull the grip all the way to the left, or hold <b>←</b>.', after: 9 },
      { id: 'why', enter: () => tell('jtwhy', 'We go that way, she goes this way. Like a balloon that you let go! <b>That push is all a jet does.</b>'), until: () => said(3), leave: () => { arrows(false); handle(false); } },
      { id: 'balloon', get view() { return view('wide'); }, sec: 2.0, enter: () => { cards(); L.cloth(false, 1.2); L.play('servo', 0.3, 0.6); tell('jtup', 'And now up, to where our old lady had to give up! Squeeze along, and <b>count</b> how many of us still come in.'); lift.come(2.7).then(() => { if (!L.dead) { L.play('decouple', 0.6); L.rig.shake = 0.8; S.hooked = true; S.hookT = L.t; } }); }, until: () => S.hooked && L.t - S.hookT > 0.5 },
      { id: 'rise', get view() { return view('sky'); }, sec: 2.4, enter: () => { mode('rise', alt); S.rise = 0; S.k = 1; B.end(null, 0); B.n = 0.42; }, hint: `${HOLD} How many of us are left?`, after: 7, update: dt => { climb(dt); if (AIR(S.h) < JET.catch && !S.cough) { S.cough = true; tell('jtcough', 'She coughs! We are <b>too few</b>. Squeeze, Tomi, squeeze! <b>Keep the fire alive!</b>'); } }, until: () => S.outAt != null && L.t - S.outAt > 0.5 },
      { id: 'out', enter: () => { mode('out', alt); gulps.gate(false); J.soot(22, [0.66, 0.66, 0.70]); L.play('puff', 0.6, 0.8); const more = Math.round((S.outH - OUT) / 10) * 10; if (more > 10) L.shout(`${more} m more!`, 'good', 2.6); else L.shout('Pfff…', 'small', 2); tell('jtout', '<b>No air, no fire.</b> But look down there: so much air! We only have to fall. <b>Quickly.</b>'); }, update: dt => climb(dt), until: () => S.h > TOPH - 6 && L.st > 2.4 },
      { id: 'edge', enter: () => { mode('drop', alt); L.untag('count'); }, update: dt => climb(dt), until: () => S.dropped, hint: key, after: 5, leave: () => drop() },
      { id: 'dive', get view() { return aim(); }, sec: 1.1, enter: () => { mode('dive', fan, alt); tell('jtdive', 'The <b>wind</b> turns the fan for us! When fan <b>and</b> height are green: squeeze, and let go!'); }, update: dt => falling(dt), until: () => S.mode === 'fly' },
      { id: 'lit', enter: () => { gulps.gate(false); L.untag('count'); L.goal('done'); cards(); L.rig.go(chaseView(), 2.3); tell('jtlit', 'She <b>burns!</b> Up with her, Tomi, right through the ring!'); }, until: () => S.through && L.t - S.thruT > 0.7 || L.st > 8 },
      { id: 'end', enter: async () => { cards(); if (!L.lost.clean) { L.goal('clean'); await L.wait(1.7); if (L.dead) return; } if (S.late <= 3) { L.goal('ace'); await L.wait(1.2); } else L.lose('ace'); if (L.dead) return; tell('jtend', 'Up high there is little in her way, but the fire must breathe. You know her <b>from the inside</b> now, Tomi!'); await L.wait(1); while (!L.dead && !narrator.over) await L.wait(0.2); if (!L.dead) L.finish(); } },
    ]);
    L.result = () => S.relit ? `Lit again ${S.late < 0.15 ? 'at the very first chance' : `${S.late.toFixed(1)} seconds after the first chance`}, ${Math.round(S.relit)} metres above the ground.` : '';
    const chaseView = () => ({ at: [J.at.x - 1.2, J.at.y + 0.5, Z], w: tall() ? 5.2 : 11, h: tall() ? 7.4 : 7.4, az: tall() ? 83 : 60, el: -7, fov: 46 });
    function aim() { return { at: [J.at.x, J.at.y - 0.3, Z], w: tall() ? 6.0 : flat() ? 9.5 : 8.6, h: tall() ? 7.6 : flat() ? 5.3 : 6.0, az: tall() ? -14 : -9, el: 25, fov: 42 }; }

    // Squeezing in the engine that stands still, and the pumping.
    function squeezing(dt) {
      const e = breathe(dt, { joined: false }); if (e === 'kick') { S.g.go('wait'); S.inside = L.t; mode('wait'); gulps.gate(false); L.play('decouple', 0.5, 1.3); L.shout('Squeezed!', 'good', 1.2); L.chime(784, 0.2, 1.2); } else if (e === 'back') { S.g.go('mouth'); L.play('puff', 0.4, 0.8); L.pop('Longer!', J.pos(-2.6, 0.9, 0.9), 'bad'); } else if (e === 'burp') { S.newAt = L.t + 0.7; tell('jtburp', '<b>Too long!</b> We pushed back, and out we flew. Let go a little sooner, <b>in the gate</b>.'); }
    }
    function pumping(dt) {
      if (S.alone) return; const e = breathe(dt, { calm: S.calm || 0 }); S.fan = B.n;
      if (e === 'kick') { S.g?.go('fire'); S.g = null; bangs(B.hit); L.chime(row(clamp(Math.round(B.n / SELF * 7), 0, 7)), 0.2, 0.9); if (B.hit > 1.12) L.pop('Strong!', J.pos(1.7, 1.0, 0.9)); glint.run(1.7, -2.75, 0.5); if (B.n >= SELF) S.alone = true; }
      else if (e === 'back') { S.g?.go('back'); S.g = null; L.play('puff', 0.35, 0.8); L.pop('Longer!', J.pos(-2.2, 0.9, 0.9), 'bad'); } else if (e === 'burp') { L.lose('clean'); S.easy = Math.min(1, S.easy + 0.34); if (B.burps === 1) tell('jtburp', '<b>Too long!</b> We pushed back, and out we flew. Let go a little sooner, <b>in the gate</b>.'); }
    }
    // Up under the balloon. A gulp that is squeezed well keeps the thin fire breathing for a moment longer.
    const count = n => { L.tag('count', `<b>${n}</b> <small>of us</small>`, () => flat() ? S.mode === 'dive' ? J.pos(-1.5, 1.05, 0.9) : J.pos(-3.3, 0, 0.9) : J.pos(-2.9, 0.95, 0.9), { side: flat() ? 'l' : 't', col: '#8fd0ff' }); };
    function climb(dt) {
      const was = S.h, up = S.mode === 'rise', vmax = up ? (S.h > THICK - 60 ? 44 : again ? 120 : 88) : 60; S.rise += clamp(vmax - S.rise, -45 * dt, 30 * dt); S.h = Math.min(TOPH, S.h + Math.min(S.rise, 1.2 * (TOPH - S.h) + 0.4) * dt); stand.y = S.h; carry(0, S.h - was); S.vy = (S.h - was) / Math.max(dt, 1e-4); height(S.h); if (!up) return; if (was < OLD && S.h >= OLD) { L.shout('Passed her!', 'good', 1.6); L.play('hoop', 0.5); }   // here the racer had to give up: the red line on the card
      const air = AIR(S.h), n = Math.max(1, Math.round(GULP * air)), e = breathe(dt, { air }); B.n = 0.42; count(n); S.boost = Math.max(0, S.boost - 0.24 * dt);
      if (e === 'kick') { S.g?.go('fire'); S.g = null; bangs(B.hit, air); S.boost = Math.min(0.34, S.boost + 0.19 * B.hit); if (S.cough) L.pop('Alive!', J.pos(0.4, 1.0, 0.9)); } else if (e === 'back') { S.g?.go('back'); S.g = null; } else if (e === 'burp') { L.lose('clean'); S.easy = Math.min(1, S.easy + 0.34); }
      const b = air * (1 + S.boost); if (b < JET.catch && J.e.lit && (S.hiss -= dt) < 0) { S.hiss = 0.25 + 0.5 * Math.random(); S.gasp = 0.12; J.soot(5, [0.66, 0.66, 0.70]); L.play('backfire', 0.14, 1.5 + Math.random() * 0.4); }
      if (!J.e.lit && S.h > OLD) { S.outAt = L.t; S.outH = S.h; S.mode = 'out'; if (S.g) { S.g.go('back'); S.g = null; } }
    }
    // Down again, nose first.
    function falling(dt) {
      const D = S.dive; if (!D || S.mode === 'chute') return; if (S.falls > 1 && D.ready) dt *= 0.55; S.freeT += dt; S.lock = Math.max(0, S.lock - dt); const k = ease(clamp((S.freeT - 0.15) / 1.5, 0, 1)); J.turn = DOWN() * k; if (S.lock) S.hold = false; B.n = clamp(D.e.n, 0.1, 0.42); const e = breathe(dt, { air: D.air }); count(Math.max(1, Math.round(GULP * D.air)));
      const fire = e === 'kick', was = J.at.y; D.step(dt, { fuel: S.hold || fire, spark: fire }); J.at.y = D.h + S.dy0; carry(0, J.at.y - was); S.vy = -D.v; height(D.h); J.fuel = S.hold;
      fan.el.classList.toggle('good', D.fast); go.el.classList.toggle('want', D.ready && !S.lock && !S.hold); if (D.fast && !S.rung) { S.rung = 1; L.play('beep', 0.35, 1.1); } if (D.ready && S.rung !== 2) { S.rung = 2; L.play('beep', 0.5, 1.5); L.shout('Now!', 'good', 1.2); }
      if (e === 'back') { S.g?.go('back'); S.g = null; L.pop('Longer!', J.pos(-2, 0.9, 1), 'bad'); } else if (e === 'burp') { L.lose('clean'); S.easy = Math.min(1, S.easy + 0.5); }
      const v = D.event; if (fire && v !== 'lit') { S.g?.go('back'); S.g = null; S.lock = v === 'no-air' ? 1.4 : 1.0; J.soot(26, [0.95, 0.72, 0.36]); L.play('puff', 0.6, 1.1); if (v === 'no-air') L.oops('Too thin!', 'Still <b>too few of us</b> for a fire. Wait until the height is green.'); else L.oops('Too slow!', 'The fan is still too slow. Wait until the <b>needle</b> is green.'); }
      else if (v === 'lit') { S.g?.go('fire'); S.g = null; bangs(1); S.relit = D.h; S.late = D.lit - D.first; L.play('whoomph', 0.9, 0.9); L.play('ignition', 0.5, 1); L.rig.shake = 2; S.mode = 'fly'; S.hold = false; J.hold = false; J.fuel = true; S.F = { x: J.at.x, y: J.at.y, turn: J.turn, v: D.v, t: 0 }; ringAt(); }
      if (D.low && S.mode === 'dive') { S.mode = 'chute'; S.hold = false; if (S.g) { S.g.go('back'); S.g = null; } gulps.gate(false); S.falls = (S.falls || 0) + 1; chute.open(); L.play('chute', 0.8); L.rig.go({ at: [J.at.x, J.at.y + 3.4, Z], w: tall() ? 7 : 11, h: tall() ? 14.5 : 13.6, az: tall() ? -14 : -9, el: 17, fov: 42 }, 0.9); L.shout('Phew!', '', 1.6); L.say('The parachute! That was close. Once more from the top: watch for <b>both</b> greens.'); S.cv = D.v; L.wait(3).then(() => { if (L.dead) return; L.G.wipe(() => { if (L.dead) return; back(); }); }); }
    }
    function back() { chute.hide(); J.turn = 0; S.h = TOPH; stand.y = TOPH; lift.here(); J.at.copy(stand.place(0)); J.e.reset(0.1, false); S.rung = 0; S.mode = 'dive'; drop(); L.rig.go(aim(), 0); L.say('Wait for both greens. Then <b>squeeze</b>, and let go in the gate!'); }

    const e0 = J.e; L.score(null);
    return { S, J, W, B, sw, stand, lever, glint, lift, gulps, act: { press, pull, setK, back }, view,
      update(dt, t, real) {
        // The handle by keys; the plug that somebody pulls when it gets too hot.
        const K = L.ks, e = J.e; if (S.grip) { const d = (K.has('ArrowLeft') || K.has('KeyA') ? 1 : 0) - (K.has('ArrowRight') || K.has('KeyD') ? 1 : 0); if (d) setK(S.k + d * real * 0.95); }
        if (S.mode === 'squeeze') squeezing(dt); else if (S.mode === 'pump') pumping(dt); if (['suck', 'in', 'squeeze', 'wait', 'bang', 'nut'].includes(S.mode)) S.fan = Math.max(S.mode === 'nut' && W.held ? 0.10 : 0, S.fan - dt * (S.in < GULP ? 0.02 + 0.45 * S.fan : 0.07 + 0.5 * S.fan));
        if (J.demo) { S.flame *= Math.exp(-dt / (0.13 + 1.3 * B.n)); J.demo.n = J.d.n = S.fan; J.demo.gas = S.flame > 0.06 ? 760 * Math.min(1, S.flame * 1.6) : 0; J.fuel = S.flame > 0.3; } else if (S.mode !== 'dive') J.fuel = J.e.lit;
        // Alone, she takes only as much fuel as her blades can stand. In thin air the breath is what the balloon's height leaves, and what the squeezing adds.
        const air = AIR(S.h) * (S.mode === 'rise' ? 1 + S.boost : 1), throttle = S.mode === 'fly' ? clamp((S.F.t - 1.6) * 0.12, 0, 0.62) : S.mode === 'run' || S.mode === 'rise' ? lever.throttle(lever.at(S.k)) * clamp((HOT - 12 - e.temp) / 60, 0, 1) : 0; if (S.gasp > 0) S.gasp -= dt;
        // Where the engine is.
        if (S.mode === 'fly') { const F = S.F, x = F.x, y = F.y; fly(F, dt); J.turn = F.turn; J.at.set(F.x, F.y, Z); carry(F.x - x, F.y - y); height(F.y - AXIS); S.vx = (F.x - x) / Math.max(dt, 1e-4); S.vy = (F.y - y) / Math.max(dt, 1e-4); if (!S.through && F.x < S.ringX) { S.through = true; S.thruT = L.t; S.ring.light('hit').nudge(2); L.play('hoop', 0.7); L.play('checkpoint', 0.5); paper.burst(V3(F.x - 1, F.y, Z), 130, { up: 5, wide: 6, size: 0.075, floor: -1e4 }); } }
        else if (S.mode === 'chute') { S.cv += (7 - S.cv) * Math.min(1, dt * 3.2); const d = S.cv * dt; J.at.y -= d; height(S.h - d); carry(0, -d); J.turn += (1.45 + 0.1 * Math.sin(t * 1.7) - J.turn) * Math.min(1, dt * 2); S.vy = -S.cv; chute.update(dt, J.pos(3.1, 0, 0)); }
        else if (S.mode !== 'dive') { sw.step(Math.max(dt, 1e-4), J.demo ? 0.10 * S.flame : e.thrust); J.at.copy(stand.place(sw.a)); if (!['rise', 'out', 'drop'].includes(S.mode)) S.vy = 0; }
        wheel(dt, real); J.update(dt, { throttle, density: air, speed: S.mode === 'fly' ? S.F.v : 0 }); if (S.mode === 'run' && !S.rang) J.e.step(dt * 0.5, { throttle, density: 1 });   // up to the bell it answers a little faster
        if (S.mode === 'fly' && J.e.lit) { for (let i = 0; i < 2; i++) J.e.step(dt * 0.7, { throttle, density: Math.max(air, 0.45), speed: S.F.v }); }   // the pull-out is told a little faster than it would go
        gulps.update(dt); const free = ['dive', 'chute', 'fly'].includes(S.mode); stand.pose({ a: free ? 0 : sw.a, handle: lever.at(S.k), lit: S.grip || S.rang ? 10 * lever.throttle(sw.a) + 0.02 : 0, free }, dt); lift.update(dt); S.ring?.update(dt); paper.update(dt); glint.update(dt, (x, y, z, o) => J.pos(x, y, z, o)); const v = Math.hypot(S.vx || 0, S.vy || 0); rush.update(dt, J.at, S.mode === 'fly' ? S.vx : 0, S.vy || 0, clamp((v - 14) / 40, 0, 1) * (0.45 + 0.55 * air)); wisps.update(dt, J.at, S.h > 60 && !L.ended ? clamp((v - 6) / 34, 0, 1) : 0);
        if (S.arrows) { const T = e.thrust, up = tall(), y = up ? 1.42 : -0.05, x = up ? 0.75 : 3.45; gasA.set(J.pos(x, y, 1.0), (0.5 + T * 1.5) * (up ? 0.72 : 1), 0); pushA.set(J.pos(-x, y, 1.0), -(0.3 + T * 1.3) * (up ? 0.8 : 1), 0); }
        if (S.back && !N.shell_front.userData.gone) { S.pull = Math.max(0, S.pull - real * 3); N.shell_front.position.set(0, 0.25 * S.pull, 0.9 * S.pull); if (!S.pull) S.back = false; } pad.parent.position.set(J.at.x, J.at.y, Z - 1.6);
        const n = J.demo ? S.fan : J.e.n; spin.set(n, n >= SELF ? 'alone!' : `${Math.round(n * 100)}%`); spin.el.classList.toggle('good', n >= SELF); fan.set(n, n >= 0.2 ? 'good' : 'too slow'); heat.set(J.e.temp, '', J.e.temp > 885 ? '#ff5a30' : J.e.temp > 800 ? '#ffa03c' : '#ffd35c'); heat.warn(J.e.temp > 905);
        L.loop('wind', clamp(v / 95, 0, 1) * (0.12 + 0.42 * air) + (S.h > 250 * DEEP && v < 12 ? 0.06 : 0), 0.7 + 0.5 * clamp(v / 95, 0, 1), 0.25); J.vol += ((L.ended ? 0.22 : 1) - J.vol) * Math.min(1, dt * 1.5); if (S.h > 3) { light(S.mode === 'fly' || S.mode === 'dive' ? 7 : 6.5); L.rig.update(0); }
      },
      dispose() { delete N.shell_front.userData.gone; delete N.shell_front.userData.tap; J.e = e0; gulps.dispose(); J.dispose(); lift.dispose(); chute.dispose(); } };
  },
};
