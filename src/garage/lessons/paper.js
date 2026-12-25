// The paper plane: the last part of the opening film and the first thing the player does. The camera still falls out of the sky (view/opening.js) when a paper plane comes in from the side;
// it follows the plane in slow curves to the garage. There the narrator asks why it does not fall. The player stops it in the air, sees the air round it, and flies it home: six rings, and in at the door.
// No stamps, no way to lose. How it flies is worked out in sim/paper.js, the air round its wing by the panels of the wing lesson (sim/panels.js, garage/wingflow.js).
import * as THREE from 'three';
import { Paper, Glide, WayHome, RINGS, RING, START, GOAL, AIR } from '../../sim/paper.js';
import { PanelWing, section, WINGS, liftAt, onsetFor } from '../../sim/panels.js';
import { Smoke } from '../air.js';
import { WingFlow } from '../wingflow.js';
import { Trail } from '../../why/lines.js';
import { Arrow } from '../things.js';
import { Ring, Confetti } from '../fair.js';
import { paperPlane, paperWing, pose, HALF, TAIL } from '../paperPlane.js';
import { after } from '../rig.js';
import { narrator } from '../../story/narrator.js';
import * as W from '../../ui/widgets.js';
import { pullKeys } from '../../platform/input.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const DOOR = 8, Z0 = DOOR + GOAL, zOf = x => Z0 - x;   // the way home (sim/paper.js counts metres along it) in the garage's frame: it flies towards -z, into the door
const HIGH = { x: -14, y: 13 };                        // where the film leaves it, and where it is stopped in the air
const NOTES = [523.25, 587.33, 659.26, 783.99, 880, 1046.5], FLOOR = V3(0.95, 0.055, 3.5);
// The camera's way down, seconds after it has met the plane, in the garage's frame. The plane flies in front of it.
const WAY = [[0, 224, 146, 172], [3.4, 128, 92, 196], [6.4, 34, 55, 172], [9.0, -20, 33, 128], [11.4, -9, 20, 90], [13.6, 0.4, HIGH.y + 0.75, zOf(HIGH.x) + 2.6]], FILM = WAY.at(-1)[0];
const LEVEL = new THREE.Vector3(0, -0.12, -1);   // which way it flies at the end of the film; it turns there little by little, or the picture hops
function way(t, out) {   // a smooth curve through them, with the speed that fits their times
  let i = 0; while (i < WAY.length - 2 && t > WAY[i + 1][0]) i++; const K = j => WAY[clamp(j, 0, WAY.length - 1)], a = K(i), b = K(i + 1), h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u, last = i + 1 === WAY.length - 1;
  const c = n => { const p = K(i - 1), q = K(i + 2), m1 = i ? (b[n] - p[n]) / (b[0] - p[0]) * h : b[n] - a[n], m2 = last ? [0, 0, -0.4, -3.2][n] * h : (q[n] - a[n]) / (q[0] - a[0]) * h; return (2 * u3 - 3 * u2 + 1) * a[n] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * b[n] + (u3 - u2) * m2; }; return out.set(c(1), c(2), c(3));
}

export default {
  title: 'The paper plane', music: 'opening', view: { at: [0, HIGH.y, zOf(HIGH.x)], w: 5, h: 3, az: 70, el: 6, fov: 40 },
  build(L) {
    const G = L.G, tall = innerWidth < innerHeight, touch = matchMedia('(pointer: coarse)').matches, plane = L.add(paperPlane()), party = new Confetti(L.fx, 320), fall = L.opts.fall || null, tell = (id, html) => { const t = narrator.say(id); L.say(html || t); };
    L.root.classList.add('paper'); const skip = W.el('<button data-t="skip">Skip</button>'); W.tap(skip, () => G.home({ skipped: true })); L.root.querySelector('.gl-tools').prepend(skip); L.root.querySelector('[data-t=slow]').remove();
    const limit = L.rig.limit, low = L.rig.low; L.rig.limit = [0, 0, 0]; const rings = RINGS.map(([x, y]) => { const r = new Ring(L.set, { r: RING, axis: 'z', every: 0.36, ball: 0.27 }); r.at(0, y, zOf(x)); r.bob = 0.5; r.g.visible = false; return r; });
    const up = new Arrow(L.set, '#35b26b', { r: 0.016, k: 0.42 }), down = new Arrow(L.set, '#7a4fd0', { r: 0.016, k: 0.42 }), less = new Arrow(L.set, '#2f8fff', { r: 0.012, k: 1 }), more = new Arrow(L.set, '#ff6a45', { r: 0.012, k: 1 });
    const trails = [1, -1].map(() => L.fx.add(new Trail(L.fx, { w: 0.012, px: 1.5, max: 420, fade: 3, alpha: 0.75 })));
    // S.mode: 'film' (the camera leads), 'sim' (it flies by itself: S.p), 'home' (the game: S.way), 'in' (through the door to the floor)
    const S = { mode: 'film', t: 0, rate: 1, to: 1, p: new Paper({ x: HIGH.x, y: HIGH.y, v: 3.4 }), at: V3(0, HIGH.y, zOf(HIGH.x)), dir: V3(0, -0.1, -1), roll: 0, hold: false, forces: 0, press: 0, bore: 0, row: 0, k: 1, big: 1, hits: 0 };   // big: in the ring game it is drawn bigger than it is, or one loses sight of it
    S.p.air = AIR; const cam = V3(0, 0, 0), next = V3(0, 0, 0), d = V3(0, 0, 0), off = V3(0, 0, 0), side = V3(0, 0, 0), last = V3(0, 0, 0), base = { P: V3(0, 0, 0), A: V3(0, 0, 0), U: V3(0, 1, 0), fov: L.rig.cam.fov }; let begun = false;

    // ---------- The film: the plane comes in from the left and the camera goes with it ----------
    const film = (dt, P, A, U) => {
      const t = S.t = Math.min(FILM, S.t + dt); if (fall && t < 3) { fall.update(dt); base.P.copy(fall.pos).applyMatrix4(G.inv); base.A.copy(fall.look).applyMatrix4(G.inv); base.U.copy(fall.up).transformDirection(G.inv); } else if (!fall && !begun) { way(0, base.P); base.A.set(20, 0, 10); }
      way(t, cam); way(Math.min(FILM, t + 0.25), next); d.subVectors(next, cam).normalize().lerp(LEVEL, soft(FILM - 1.7, FILM - 0.35, t)).normalize(); const e = fall ? soft(0.2, 2.9, t) : 1; P.lerpVectors(base.P, cam, e);
      // Where it is from the camera, in its own size: [right, up, ahead]. Far above the ground all of it is drawn bigger and farther off (S.k), which looks the same and keeps the picture sharp.
      side.crossVectors(d, U.set(0, 1, 0)).normalize(); const came = soft(0.3, 3.3, t), sway = 0.34 * Math.sin(t * 0.95) * came * (1 - soft(FILM - 2, FILM, t)), x = mix(-3.4, 0, came) + sway, y = mix(0.75, -0.42, came) + 0.12 * Math.sin(t * 1.4) * came * (1 - soft(FILM - 2, FILM, t)), z = mix(1.5, 2.45, came), k = S.k = clamp(P.y / 22, 1, 6.5);
      const T = soft(0, 1.4, t) * 0.4 + 0.6 * soft(1, 3.4, t); A.copy(base.A).sub(P).normalize().lerp(d, T).normalize(); const see = A.clone(); side.crossVectors(see, U).normalize(); const top = V3(0, 0, 0).crossVectors(side, see); off.copy(side).multiplyScalar(x).addScaledVector(top, y).addScaledVector(see, z); S.at.copy(P).addScaledVector(off, k);
      const vx = begun ? (x - S.x) / Math.max(dt, 1e-3) : 0, turn = begun ? clamp((side.x * (d.x - last.x) + side.z * (d.z - last.z)) / Math.max(dt, 1e-3), -1.5, 1.5) : 0; S.x = x; last.copy(d); S.vx = mix(S.vx || 0, vx, Math.min(1, dt * 6)); S.turn = mix(S.turn || 0, turn, Math.min(1, dt * 3)); begun = true;
      S.dir.copy(d).addScaledVector(side, S.vx * 0.34).addScaledVector(U, 0.1).normalize(); S.roll = clamp(S.turn * 1.3 + S.vx * 0.30, -0.95, 0.95); A.multiplyScalar(6 * k).add(P); U.lerpVectors(base.U, V3(0, 1, 0), e).addScaledVector(side, S.turn * 0.16).normalize(); return mix(base.fov, 48, e);
    };
    L.rig.lead(film);

    // ---------- The air round it, as in the wind tunnel: the same flow, on a small flat wing ----------
    const wing = WINGS.board, panels = new PanelWing(section(wing.shape, 20)), flow = new WingFlow([{ panels, plan: paperWing, s0: 0.004, s1: HALF, scale: 1, pivot: [0.02, 0], frame: new THREE.Matrix4(), mirror: true }], 0.95, [0, 0, 1]), from = Array.from({ length: 13 }, () => V3(0, 0, 0)), CH = 0.40, TILT = 7.5;
    const smoke = L.fx.add(new Smoke(L.fx, { glsl: flow.glsl, uniforms: flow.u, keep: true, from, points: 200, every: 1 / 90, width: 0.0052, grow: 0.003, alpha: 0.95 })); smoke.on = false; smoke.mesh.visible = false;
    const lines = on => { S.lines = on; smoke.on = on; if (on) { const { x, y, z } = S.at; flow.wings[0].frame.makeBasis(V3(0, 0, 1), V3(0, 1, 0), V3(-1, 0, 0)).setPosition(x, y, z); from.forEach((v, i) => v.set(x + 0.045, y - 0.235 + i * 0.042, z - 0.66)); smoke.reset(); smoke.mesh.visible = true; } };
    const breathe = dt => { panels.place(TILT * Math.PI / 180); const cl = liftAt(wing, TILT), on = onsetFor(panels, wing, TILT, cl); panels.solve(1, on[1]); flow.sync(); };

    // ---------- The way home ----------
    const press = v => { if (S.mode !== 'home') v = false; if (v && !S.hold && S.mode === 'home') L.play('puff', 0.16, 1.7); S.hold = v; }, lift = L.button('right', { label: 'Nose up', hold: true, key: 'Space', kind: 'gold big', onDown: () => press(true), onUp: () => press(false) }); L.show(lift, false);
    const stopB = L.button('right', { label: 'Stop it!', key: 'Space', kind: 'gold big', onClick: () => halt() }); L.show(stopB, false);
    const onDown = e => { if (e.target !== G.canvas) return; if (L.stepId === 'stop') halt(); else if (S.mode === 'home') press(true); else S.hurry = true; }, onUp = () => { if (!lift.down && !S.keyed) press(false); }; addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    const halt = () => { if (L.stepId !== 'stop' || S.halted) return; S.halted = true; S.p.stop(); S.rate = S.to = 0.5; S.forces = 1; L.play('paper', 0.6, 1.3); L.play('tick', 0.5, 0.7); L.pop('Stop!', S.at); L.untag('grab'); L.show(stopB, false); };
    const said = (sec = 1.2) => (narrator.over && L.st > sec) || (S.hurry && L.st > 0.8), score = () => L.score(`<em>${S.way.hits}<small> of ${RINGS.length} rings</small></em>`);
    const news = n => {
      if (n[0] === 'ring') { const [, i, ok] = n, r = rings[i]; r.light(ok ? 'hit' : 'miss'); if (ok) { r.nudge(1.4); L.chime(NOTES[Math.min(S.row++, 5)], 0.24, 1.6); L.play('hoop', 0.3, 1.2); party.burst(S.at, 22, { up: 1.6, wide: 1.6, size: 0.026 }); } else { S.row = 0; L.play('miss', 0.3); } rings[i + 1]?.light('next'); score(); }
      if (n[0] === 'gust') { L.play('puff', 0.6, 0.8); S.row = 0; L.pop('Whoosh!', S.at); if (!S.gusted) { S.gusted = true; tell('gust'); } }
      if (n[0] === 'slow' && !S.slowed && narrator.over) { S.slowed = true; tell('slow'); }
    };

    // ---------- Every frame ----------
    const glide = new Glide(), tip = V3(0, 0, 0), place = () => { if ((S.mode === 'sim' && !S.lines) || S.mode === 'home') { const p = glide.at(S.mode === 'home' ? S.way.p : S.p); S.at.set(0, p.y, zOf(p.x)); S.dir.set(0, Math.sin(p.th), -Math.cos(p.th)); } pose(plane, S.at, S.dir, S.roll); plane.scale.setScalar(S.mode === 'film' ? S.k : S.big); };
    const look = (w, h, az, ahead = 0, dy = 0, sec = 1.6, el = 6, fov = 38) => { S.view = { at: S.at.toArray(), w, h, az, el, fov }; S.ahead = ahead; S.dy = dy; follow(0); if (L.rig.hand) L.rig.lead(null); L.rig.go(S.view, sec); }, goal = [0, 0, 0], follow = dt => { const a = S.view?.at; if (!a || S.held) return; [S.at.x, Math.max(S.at.y + S.dy, 1.5), S.at.z - S.ahead].forEach((g, i) => { a[i] = dt ? after(a[i], goal[i], g, 9, dt) : g; goal[i] = g; }); };
    // First the plane moves on, then the camera looks for it, then everything else is drawn round it.
    L.rig.ahead = real => { S.rate += (S.to - S.rate) * (1 - Math.exp(-real * 4)); if (S.mode === 'sim') glide.run(real * S.rate, S.p, h => S.p.step(h, 0)); else if (S.mode === 'home') glide.run(real * S.rate, S.way.p, h => S.way.step(h, S.hold)); if (S.mode === 'sim' || S.mode === 'home') S.roll *= Math.exp(-real * 3.7); place(); if (S.view && real > 0) follow(real); };
    const M = {
      S, skip, press, halt, RINGS,
      key(e, on) { if (!(e.code === 'Space' || pullKeys().includes(e.code))) return; if (S.mode === 'home') { if (e.code !== 'Space') { S.keyed = on; press(on || lift.down); } } else if (on && !e.repeat && L.stepId !== 'stop') S.hurry = true; },
      update(dt, t, real) {
        if (S.mode === 'home') for (const n of S.way.news.splice(0)) news(n);
        place(); for (const r of rings) if (r.g.visible) r.update(real); party.update(real); if (S.lines) { breathe(real); smoke.on = !S.puffs || (S.beat = (S.beat || 0) + real) % 0.36 < 0.21; S.dir.y = mix(S.dir.y, Math.sin(TILT * Math.PI / 180), Math.min(1, real * 3)); S.dir.z = -Math.sqrt(1 - S.dir.y ** 2); pose(plane, S.at, S.dir, 0); }   // in puffs: those above get ahead of those below
        // Two thin lines from the wing tips show where it has been.
        S.big = mix(S.big, S.mode === 'home' || S.mode === 'lift' ? (tall ? 1.7 : 2) : 1, Math.min(1, real * 2.2)); const sc = S.mode === 'film' ? S.k : S.big, fade = S.mode === 'film' ? 2.2 * sc : S.mode === 'home' ? 5 : 2.4; trails.forEach((q, i) => { tip.set(TAIL + 0.03, 0.018, i ? -HALF : HALF).multiplyScalar(sc).applyQuaternion(plane.quaternion).add(plane.position); q.u.uW.value = 0.0045 * sc; q.u.uFade.value = fade; if (real > 0 && !S.lines) q.add(tip.x, tip.y, tip.z, 0.12 * sc); q.alpha += ((S.lines || S.mode === 'in' || (S.mode === 'film' && S.t < 1.2) ? 0 : 0.7) - q.alpha) * Math.min(1, real * 4); });
        // Lift (green) against weight (purple): both as big as they are.
        S.f = mix(S.f || 0, S.forces, Math.min(1, real * 5)); const load = S.p.load, on = S.f > 0.03 && S.mode === 'sim'; up.show(on); down.show(on); if (on) { S.load = mix(S.load ?? 1, clamp(load, 0, 1.7), Math.min(1, real * 14)); const c = Math.cos(S.p.th), s = Math.sin(S.p.th); up.set(tip.set(S.at.x, S.at.y + 0.02, S.at.z), 0, S.load * S.f * c, S.load * S.f * s); down.set(tip.set(S.at.x, S.at.y - 0.03, S.at.z), 0, -S.f, 0); }
        S.pr = mix(S.pr || 0, S.press, Math.min(1, real * 4)); const { x, y, z } = S.at, beat = 1 + 0.06 * Math.sin(t * 5), a = clamp(S.pr, 0, 1), b = clamp(S.pr - 1, 0, 1); less.show(a > 0.02); more.show(b > 0.02); if (a > 0.02) less.set(tip.set(x + 0.05, y + 0.05 + 0.115 * a, z - 0.02), 0, -0.105 * a, 0); if (b > 0.02) more.set(tip.set(x + 0.05, y - 0.05 - 0.235 * b * beat, z - 0.02), 0, 0.225 * b * beat, 0);
        // What the picture needs: a near plane close enough, and the sun's shadow map where the plane is.
        G.near = S.mode === 'film' ? 0.3 * S.k : S.mode === 'in' ? 0.08 : 0.16; if (S.mode !== 'in') { G.box = 16; G.focus.set(S.at.x, 0.5, S.at.z).applyMatrix4(G.M); } else { G.box = 12.5; G.focus.set(0, 2.5, 0).applyMatrix4(G.M); }
        L.loop('wind', S.mode === 'film' ? 0.10 : S.mode === 'in' ? 0 : clamp(0.02 + S.p.v * 0.012 + (S.way ? S.way.p.v * 0.014 : 0), 0, 0.12) * (0.3 + 0.7 * S.rate), S.mode === 'home' ? 0.8 + S.way.p.v * 0.09 : 1, 0.2);
      },
      dispose() { removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); L.rig.limit = limit; L.rig.low = low; L.rig.ahead = null; if (L.rig.hand) L.rig.lead(null); },
    };
    const hold = touch ? 'Hold the button' : 'Hold <b>Space</b>', far = tall ? 1.35 : 1;
    L.script([
      { id: 'film', enter: () => {}, update: () => { if (S.t > 1.7 && !S.hi) { S.hi = true; tell('there'); L.play('paper', 0.3, 1.5); } if (S.hi && narrator.over && S.t > 5.4) L.say(''); }, until: () => S.t >= FILM },
      // Time all but stands still.
      { id: 'why', enter: () => { S.mode = 'sim'; S.rate = 0.6; S.to = 0.05; look(1.7 * far, 0.9, 68, 0, 0.03, 2.2, 5, 34); tell('why', 'Look at it. No engine, no feathers, just paper. <b>So why doesn’t it fall?</b>'); L.play('servo', 0.14, 0.5); }, until: () => said(3), leave: () => { S.hurry = false; } },
      // It waits for the player: time comes to a standstill, or it would have flown past the garage by then.
      { id: 'stop', enter: () => { S.to = 0.16; S.forces = 1; look(2.0 * far, 1.15, 74, 0, 0, 1.2, 5, 36); tell('stop', 'Let’s try something. <b>Stop it in the air!</b>'); L.show(stopB, true); L.tag('grab', '', () => S.at, { side: 'c', gap: 0 }).e.className = 'gl-tag gl-target'; }, update: () => { if (!S.halted) S.to = 0.16 * (1 - soft(3, 8, L.st)); }, hint: 'Press the golden button, or tap the plane.', after: 7, until: () => S.halted },
      { id: 'falls', enter: () => { look(3.2 * far, 2.1, 76, 0, 0, 0.8, 5, 36); tell('falls', 'No speed… and <u>down it goes</u>.'); }, until: () => S.p.load > 1 && S.p.v > 3.6 && L.st > 1.6 },
      { id: 'flies', enter: () => { tell('flies', 'But falling makes it fast. And when it is fast, <b>it flies!</b>'); L.play('checkpoint', 0.4); S.to = 0.62; S.hurry = false; }, until: () => said(3), leave: () => { S.hurry = false; } },
      // Now the air itself.
      { id: 'air', enter: () => { S.to = 0; S.rate = Math.min(S.rate, 0.2); S.forces = 0; look(1.25 * far, 0.62, 80, -0.02, 0.0, 1.8, 4, 30); tell('air', 'Now look at the air. Over the top it <b>hurries</b>, and air in a hurry <i>presses less</i>.'); }, update: () => { if (!S.lines && L.st > 0.7) lines(true); S.puffs = L.st > 2.6; S.press = L.st > 2.8 ? 1 : 0; }, until: () => said(3.5), leave: () => { S.hurry = false; } },
      { id: 'below', enter: () => { S.press = 2; tell('below', 'The slower air below <u>presses more</u>. So <b>up goes the paper!</b>'); L.play('tick', 0.4, 1.2); }, until: () => said(2.5), leave: () => { S.hurry = false; } },
      { id: 'law', enter: () => { tell('bernoulli', 'That is <b>Bernoulli’s law</b>. It is almost three hundred years old, and it is at work on every wing in the sky.'); }, until: () => said(3), leave: () => { S.hurry = false; S.press = 0; lines(false); } },
      // Home. The evening air lifts it to where the rings begin.
      { id: 'home', enter: () => { S.mode = 'lift'; const a = S.at.clone(), b = V3(0, START.y, zOf(START.x)), f = S.dir.clone(), g = V3(0, Math.sin(START.dir + 0.1), -1).normalize(); L.tween(2.2, k => { const e = soft(0, 1, k); S.at.lerpVectors(a, b, e); S.at.y += Math.sin(Math.PI * e) * 0.6; S.dir.lerpVectors(f, g, e).normalize(); }).then(() => { smoke.mesh.visible = false; });
        rings.forEach((r, i) => { r.g.visible = true; r.g.scale.setScalar(0.01); L.wait(0.5 + i * 0.16).then(() => { L.play('pop', 0.22, 0.9 + i * 0.12); L.tween(0.4, k => r.g.scale.setScalar(Math.max(0.01, k * (1 + 0.35 * Math.sin(k * Math.PI))))); }); }); rings[0].light('next'); S.view = null; L.rig.go({ at: [0, 3.6, 28], w: tall ? 26 : 40, h: 10, az: tall ? 30 : 52, el: 7, fov: 46 }, 2.2); tell('home', 'Now fly it home, Tomi. Through the rings, and <b>in at the door!</b>'); }, until: () => said(3.6) && L.st > 2.4, leave: () => { S.hurry = false; } },
      { id: 'rings', enter: () => { S.way = new WayHome(); S.mode = 'home'; S.rate = 0.12; S.to = 1; S.p.v; look(tall ? 5.2 : 8.6, 4.8, tall ? 30 : 58, tall ? 1.4 : 2.2, -0.35, 1.5, 7, 44); L.show(lift, true); score(); G.assets?.play?.('flight'); L.say(`${hold}: nose up, it climbs. <b>Let go:</b> it dives and gets fast.`); }, update: () => { if (L.st < 2.4) S.to = 0.3; else S.to = 1; if (L.st > 7 && narrator.over) L.say(''); }, until: () => S.way.over, leave: () => { L.show(lift, false); S.hold = false; } },
      { id: 'in', enter: () => {
        S.mode = 'in'; S.hits = S.way.hits; const all = S.hits === RINGS.length, a = S.at.clone(), f = S.dir.clone(), mid = V3(0.5, 0.9, 6.2); L.score(null); L.shout(all ? 'All six rings!' : 'Home!', all ? 'ace' : 'good', 2); L.play(all ? 'win' : 'checkpoint', 0.6); party.burst(S.at, all ? 110 : 50, { up: 3.4, wide: 3 }); tell(all ? 'all' : 'well');
        S.view = null; L.rig.go({ at: [0.9, 0.95, 3.2], w: tall ? 3.4 : 5.4, h: 2.6, az: 30, el: 7, fov: 46 }, 2.0); const q = V3(0, 0, 0); L.tween(1.9, k => { const e = 1 - (1 - k) ** 1.8, u = 1 - e; q.copy(S.at); S.at.set(u * u * a.x + 2 * u * e * mid.x + e * e * FLOOR.x, u * u * a.y + 2 * u * e * mid.y + e * e * FLOOR.y, u * u * a.z + 2 * u * e * mid.z + e * e * FLOOR.z); d.subVectors(S.at, q); if (d.length() > 1e-4) S.dir.lerp(d.normalize(), 0.3).normalize(); if (k > 0.75) S.dir.lerp(V3(0.45, 0, -1).normalize(), 0.12).normalize(); S.roll = 0.3 * Math.sin(k * 7) * (1 - k); }).then(() => { S.dir.set(0.45, 0, -1).normalize(); S.roll = 0; L.play('paper', 0.5, 1.1); }); }, until: () => said(2.6), leave: () => { S.hurry = false; } },
      // On the floor, right under the nose of something much bigger.
      { id: 'landed', enter: () => { L.rig.low = 0.12; L.rig.go({ at: [0.7, 0.5, 2.7], w: tall ? 2.8 : 4.2, h: 2.2, az: 24, el: 5, fov: 50 }, 1.8); tell('landed'); }, until: () => said(2) },
      { id: 'real', enter: () => { L.rig.go({ at: [0.6, 1.2, 1.2], w: tall ? 6.4 : 9.6, h: 4.9, az: 27, el: -3, fov: 54 }, 4.2); tell('real', 'A <b>real plane!</b> She weighs as much as eighty thousand of yours. But the air plays by <b>the same rules</b>.'); L.play('servo', 0.2, 0.6); }, until: () => said(4), leave: () => { G.home({ keep: plane }); } },
      { id: 'over' },
    ]); place(); return M;
  },
};
