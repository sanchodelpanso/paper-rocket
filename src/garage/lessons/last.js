// The last evening, after Pebble: everybody Tomi has met is there, each with a paper lantern, and the sun goes down behind the strip. He flies the paper plane once more, from lantern to lantern, sees the satellite pass that he has put
// up himself, and shows Beto why a paper plane does not fall. No stamps and no way to lose, as in the opening (lessons/paper.js), whose other end this is. How it flies: sim/paper.js (WayOut, Blow). The satellite goes over at the speed of its real orbit.
import * as THREE from 'three';
import { WayOut, Glide, Blow, LAMPS, THROW } from '../../sim/paper.js';
import { after } from '../rig.js';
import { R } from '../../sim/size.js';
import { LOW_ORBIT } from '../../sim/orbit.js';
import { PanelWing, section, WINGS, liftAt, onsetFor } from '../../sim/panels.js';
import { Grains, Smoke } from '../air.js';
import { WingFlow } from '../wingflow.js';
import { Trail } from '../../why/lines.js';
import { Arrow, matte, mesh } from '../things.js';
import { Confetti } from '../fair.js';
import { paperPlane, paperWing, pose, HALF, TAIL } from '../paperPlane.js';
import { FaceLantern } from '../faceLantern.js';
import { figure } from '../../view/airfield.js';
import { groundAt } from '../place.js';
import { narrator } from '../../story/narrator.js';
import { PEOPLE, face } from '../../story/people.js';
import { t as tongue } from '../../story/lang.js';
import { progress } from '../../game/progress.js';
import { STEPS } from '../../game/steps.js';
import * as W from '../../ui/widgets.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, V3 = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
const WEST = 230, ROW = ['alma', 'nico', 'june', 'maya', 'arthur', 'ingrid', 'juma', 'emi'];   // WEST: the camera looks at the setting sun from there (degrees, rig.js) · ROW: in the order he met them, his mum last
const AHEAD = V3(-Math.sin(WEST * D), 0, -Math.cos(WEST * D)), RIGHT = V3(-AHEAD.z, 0, AHEAD.x), MEET = V3(0.6, 2.15, 23.5), Z0 = 17, zOf = x => Z0 + x, LANE = 1.15;   // MEET: where they all stand together · LANE: how far beside the plane's way the lanterns hang (m)
const HIGH = LOW_ORBIT, TURN = Math.sqrt(9.81 * R * R / (R + HIGH)) / (R + HIGH);   // the satellite: its height, and how fast it goes round (radians a second)
const NOTES = [392, 440, 523.25, 587.33, 659.26, 783.99, 880, 1046.5], SUNSET = 18.75, DUSK = 19.45, NIGHT = 20.1;
const spot = i => { const k = i - 4; return MEET.clone().addScaledVector(RIGHT, k * 1.32).addScaledVector(AHEAD, 0.5 * Math.cos(k * 1.9) - 0.11 * k * k).add(V3(0, 0.42 * Math.sin(i * 2.3 + 0.6), 0)); };

// The people themselves, each holding the thread of his lantern: coat, hair, skin, as where he was met (game/trips/places.js, view/trips/bcn.js, view/drumBoats.js).
const FOLK = { alma: ['#f07a1d', '#6b4630'], nico: ['#1f57b4', '#231a18'], june: ['#4f9a63', '#e8e4da'], maya: ['#34508c', '#1f1713', '#8a5a3a'], beto: ['#4f77a3', '#4a4a50'], arthur: ['#8a9a4a', '#e8e4da'], ingrid: ['#c0453c', '#e9cf8a'], juma: ['#e07b2a', '#1f1713', '#8a5a3a'], emi: ['#d8322b', '#4a2c22'] }, TALL = 0.74, HAND = 0.34 * TALL;

export default {
  title: 'The last evening', music: 'opening', hour: SUNSET, models: ['bench'], view: { at: [0, 1.9, 1], w: 5, h: 3, az: 200, el: 3, fov: 50 },
  build(L) {
    const G = L.G, tall = innerWidth < innerHeight, touch = matchMedia('(pointer: coarse)').matches, party = new Confetti(L.fx, 320), tell = (id, html) => { const t = narrator.say(id); L.say(html || t); }, eye = V3(0, 0, 0);
    L.root.classList.add('paper'); narrator.load(['lastcome', 'lastmum', 'lastjuma', 'lastpaper', 'lastdust', 'lastlight', 'lastwhy', 'lastend']); const skip = W.el('<button data-t="skip">Skip</button>'); W.tap(skip, () => (L.ended ? G.exit('map') : end())); L.root.querySelector('.gl-tools').prepend(skip); L.root.querySelector('[data-t=slow]').remove();
    const limit = L.rig.limit; const all = ['beto', ...ROW], lamps = Object.fromEntries(all.map(id => [id, new FaceLantern(L.set, id)])), order = ['alma', 'nico', 'june', 'maya', 'beto', 'arthur', 'ingrid', 'juma', 'emi'], glow = L.fx.add(new Grains(L.fx, { max: 40, stretch: 0, px: 1.5, soft: 1, shine: 0, add: true, order: 6 }));
    order.forEach((id, i) => { const p = spot(i); lamps[id].at(p.x, p.y, p.z).g.scale.setScalar(0.01); });
    const folk = Object.fromEntries(all.map((id, i) => { const g = figure(...FOLK[id]); L.set.add(g); g.visible = false; return [id, { g, x: 0, z: 0, p: i * 1.7 }]; }));   // they stand where their lantern is, and stay when it flies away
    // S.mode: 'wait' (it lies in Beto's hands, unseen), 'fly' (the game), 'crate' (tied to a crate), 'go' (off into the night)
    const S = { mode: 'wait', h: SUNSET, hv: 0, hTo: SUNSET, rate: 1, to: 1, at: V3(0, 1.9, Z0), dir: V3(0, 0, 1), roll: 0, hold: false, big: tall ? 1.7 : 2, row: 0, here: 0, star: null, blink: 0, said: 0 }, plane = L.add(paperPlane()); plane.visible = false;
    const trails = [1, -1].map(() => L.fx.add(new Trail(L.fx, { w: 0.012, px: 1.5, max: 420, fade: 5, alpha: 0 }))), up = new Arrow(L.set, '#35b26b', { r: 0.016, k: 0.42 }), down = new Arrow(L.set, '#7a4fd0', { r: 0.016, k: 0.42 });

    // ---------- The crate, the thread and the wind ----------
    const DESK = MEET.clone().addScaledVector(AHEAD, -4.2).setY(1.02), crate = L.add(new THREE.Group()), wood = matte('#b98a54'), dark = matte('#8d6437'); crate.position.set(DESK.x, 0, DESK.z); crate.visible = false;
    for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.46, 0.21, 0.52), wood, crate).position.y = 0.02 + i * 0.235; for (const x of [-0.21, 0.21]) for (const z of [-0.24, 0.24]) mesh(new THREE.BoxGeometry(0.06, 0.98, 0.06), dark, crate).position.set(x, 0.38, z);
    const thread = mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1, 5).translate(0, 0.5, 0), matte('#ffffff'), L.set, false); thread.visible = false; const blow = new Blow(), wing = WINGS.board, panels = new PanelWing(section(wing.shape, 20)), flow = new WingFlow([{ panels, plan: paperWing, s0: 0.004, s1: HALF, scale: 1, pivot: [0.02, 0], frame: new THREE.Matrix4(), mirror: true }], 0.95, [0, 0, 1]), from = Array.from({ length: 13 }, () => V3(0, 0, 0)), TILT = 7.5;
    const smoke = L.fx.add(new Smoke(L.fx, { glsl: flow.glsl, uniforms: flow.u, keep: true, from, points: 200, every: 1 / 90, width: 0.0052, grow: 0.003, alpha: 0.95 })); smoke.on = false; smoke.mesh.visible = false;
    const breathe = () => { const { x, y, z } = S.at; flow.wings[0].frame.makeBasis(V3(0, 0, 1), V3(0, 1, 0), V3(-1, 0, 0)).setPosition(x, y, z); from.forEach((v, i) => v.set(x + 0.045, y - 0.16 + i * 0.036, z - 0.66)); panels.place(TILT * D); const cl = liftAt(wing, TILT), on = onsetFor(panels, wing, TILT, cl); panels.solve(1, on[1]); flow.sync(); };

    // ---------- The hand ----------
    const hour = (to, sec) => { S.hTo = to; S.hv = (to - S.h) / sec; };   // the sun runs there, as in a film played fast
    const press = v => { if (S.mode !== 'fly' && S.mode !== 'crate') v = false; if (v && !S.hold) L.play('puff', S.mode === 'crate' ? 0.3 : 0.16, S.mode === 'crate' ? 0.8 : 1.7); S.hold = v; }, lift = L.button('right', { label: 'Nose up', hold: true, key: 'Space', kind: 'gold big', onDown: () => press(true), onUp: () => press(false) }), wind = L.button('right', { label: 'Blow!', hold: true, key: 'Space', kind: 'gold big', onDown: () => press(true), onUp: () => press(false) }), go = L.button('right', { label: 'Throw it!', key: 'Space', kind: 'gold big', onClick: () => { S.thrown = true; } }), wave = L.button('right', { label: 'Say hello!', key: 'Space', kind: 'gold big', onClick: () => hello() }); L.show([lift, wind, go, wave], false);
    const onDown = e => { if (e.target !== G.canvas) return; if (L.stepId === 'paper') S.thrown = true; else if (S.mode === 'fly' || S.mode === 'crate') press(true); else S.hurry = true; }, onUp = () => { if (!lift.down && !wind.down && !S.keyed) press(false); }; addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    const said = (sec = 1.2) => (narrator.over && L.st > sec) || (S.hurry && L.st > 0.9), calm = () => { S.hurry = false; }, score = () => L.score(`<em>${S.way.hits}<small> of ${LAMPS.length} lanterns</small></em>`);
    // Who is tapped says hello: something to do from the first moment on.
    const greet = id => { const l = lamps[id]; if (S.mode === 'fly') return; l.push(2.4); if (!l.to) l.light(); L.chime(NOTES[order.indexOf(id) % 8], 0.16, 1.4); L.pop(PEOPLE[id].name + '!', l.g.position.clone().add(V3(0, 0.7, 0))); }; for (const id of all) L.onTap(lamps[id].g, () => greet(id));
    const hello = () => { if (!S.star || S.blink > 0) return; S.blink = 1.6; S.hello = true; L.play('checkpoint', 0.5, 1.5); L.wait(0.7).then(() => L.play('checkpoint', 0.4, 1.9)); L.show(wave, false); };
    const news = n => {
      if (n[0] === 'lamp') { const [, i, ok] = n, id = ROW[i], l = lamps[id]; if (ok) { l.light().push(2.6); L.chime(NOTES[S.row++ % 8], 0.24, 1.8); L.play('hoop', 0.24, 1.2); L.pop(PEOPLE[id].name + '!', l.g.position.clone().add(V3(0, 0.8, 0))); party.burst(l.g.position, 20, { up: 1.5, wide: 1.5, size: 0.026 }); } else L.play('miss', 0.2); score(); }
      if (n[0] === 'gust') { L.play('puff', 0.6, 0.8); L.pop('Whoosh!', S.at); }
    };
    const meet = sec => order.forEach((id, i) => { const l = lamps[id], a = l.home.clone(), b = spot(i); L.tween(sec + i * 0.12, k => { const e = soft(0, 1, k); l.home.lerpVectors(a, b, e); }); });
    const look = (o, sec = 1.6) => { S.view = null; if (L.rig.path) L.rig.hand = () => 0; if (L.rig.hand) L.rig.lead(null); L.rig.go({ fov: 40, el: 5, az: WEST, ...o }, sec); }, goal = [0, 0, 0], follow = dt => { const a = S.view?.at; if (!a) return; const was = S.led === a; S.led = a; [S.at.x + LANE * 0.5, Math.max(S.at.y - 0.2, 2), S.at.z + (tall ? 1.2 : 2.4)].forEach((g, i) => { a[i] = after(a[i], was ? goal[i] : g, g, 7, dt); goal[i] = g; }); };
    // First the plane flies on, then the camera looks for it, then everything else is drawn round it.
    const fly = () => { const p = glide.at(S.way.p); S.at.set(0, p.y, zOf(p.x)); S.dir.set(0, Math.sin(p.th), Math.cos(p.th)); }; L.rig.ahead = real => { S.rate += (S.to - S.rate) * (1 - Math.exp(-real * 4)); if (S.mode === 'fly') { glide.run(real * S.rate, S.way.p, h => S.way.step(h, S.hold)); fly(); S.roll *= Math.exp(-real * 3.7); } if (S.view && real > 0) follow(real); };
    // What is left when all is told: the names, and where to go from here.
    const end = () => {
      if (L.ended) return; L.ended = true; progress.seen('last'); L.untag(); L.letGo(); narrator.stop(); L.score(null); L.root.classList.add('over', 'curtain'); const n = progress.count, of = STEPS.length * 3, e = L.root.querySelector('.gl-end'); e.hidden = false; e.classList.add('gl-names');
      e.innerHTML = tongue(`<h3>Cielito</h3><p>The story of Tomi, who found out why it doesn’t fall</p><ul>${['tomi', 'beto', ...ROW].map((id, i) => `<li style="--i:${i}">${face(id)}<b>${PEOPLE[id].name}</b></li>`).join('')}</ul><q>${n < of ? `${n} of ${of} stamps are in your book. And the sky is yours now: <b>fly whatever you like!</b>` : 'Every stamp is in your book. And the sky is yours now: <b>fly whatever you like!</b>'}</q><div><button class="gl-ok"${progress.finished || progress.all ? '' : ' hidden'}>Free flight</button><button class="gl-again" data-a="map">The map</button><button class="gl-again" data-a="again">Once more</button></div>`);
      const b = e.querySelector('.gl-ok'), leave = f => { if (S.left) return; S.left = true; L.play('click', 0.5); f(); }; W.tap(b, () => leave(() => G.exit('shelf'))); W.tap(e.querySelector('[data-a=map]'), () => leave(() => G.exit('map'))); W.tap(e.querySelector('[data-a=again]'), () => leave(() => G.reopen('last'))); (b.hidden ? b.nextElementSibling : b).focus({ preventScroll: true });
    };

    // ---------- Every frame ----------
    const glide = new Glide(), tip = V3(0, 0, 0), star = V3(0, 0, 0);
    const M = {
      S, lamps, LAMPS, press, hello, greet, end, order,
      key(e, on) { if (!/^(Space|ArrowUp|ArrowDown|KeyW|KeyS)$/.test(e.code)) return; if (S.mode === 'fly' || S.mode === 'crate') { if (e.code !== 'Space') { S.keyed = on; press(on || lift.down || wind.down); } } else if (on && !e.repeat && !['paper', 'star'].includes(L.stepId)) S.hurry = true; },
      update(dt, t, real) {
        if (S.h !== S.hTo) { S.h = S.hv > 0 ? Math.min(S.hTo, S.h + S.hv * real) : S.hTo; G.hour(S.h, 0); } eye.copy(L.rig.here || eye); if (S.mode === 'fly') { for (const n of S.way.news.splice(0)) news(n); fly(); }
        if (S.mode === 'crate') { for (let i = 0; i < 4; i++) blow.step(real / 4, S.hold); const k = clamp(blow.y / 0.3, 0, 1); S.at.set(DESK.x + 0.012 * Math.sin(t * 5) * k, DESK.y + blow.y, DESK.z + 0.02 * k); S.dir.set(0.02 * Math.sin(t * 2.2) * k, Math.sin(TILT * D * k), -1).normalize(); S.roll = 0.10 * Math.sin(t * 2.7) * k; breathe(); smoke.on = blow.v > 1.6 && S.hold; if (smoke.on && !smoke.mesh.visible) { smoke.reset(); smoke.mesh.visible = true; } }
        if (plane.visible) { pose(plane, S.at, S.dir, S.roll); plane.scale.setScalar(S.big); } party.update(real);
        for (const id of all) lamps[id].update(real, eye);
        for (const id of all) {
          const l = lamps[id], w = folk[id], g = w.g, up = l.g.scale.x; g.visible = up > 0.02; if (!g.visible) continue; if (!l.free && (l.home.x !== w.x || l.home.z !== w.z || w.y === undefined)) { w.y = groundAt(l.home.x, l.home.z); w.go = Math.min(1, Math.hypot(l.home.x - w.x, l.home.z - w.z) / Math.max(real, 1e-3) / 3); w.x = l.home.x; w.z = l.home.z; } else w.go = 0;
          const glad = l.free ? 1 : Math.min(1, Math.abs(l.swing) * 1.6), a = Math.atan2(eye.x - w.x, eye.z - w.z) - Math.PI / 2; g.rotation.y = a; g.scale.setScalar(TALL * Math.min(1, up)); g.position.set(w.x + HAND * Math.sin(a), w.y + Math.abs(Math.sin(t * 5 + w.p)) * (0.05 * glad + 0.07 * (w.go || 0)), w.z + HAND * Math.cos(a)); g.arm.rotation.x = l.free ? -0.35 + 0.5 * Math.sin(t * 6 + w.p) : 0;
        }
        // The light of the flames, and the satellite: where it stands follows from its orbit.
        let n = 0; for (const id of all) { const l = lamps[id], p = l.g.position, f = l.fire * l.g.scale.x; if (f > 0.02) glow.set(n++, p.x, p.y, p.z, 1.15, 0, 0, 0, 1, 0.62, 0.26, 0.20 * f, 0); }
        if (S.star !== null) { S.star -= TURN * real; const a = S.star, x = (R + HIGH) * Math.sin(a), y = (R + HIGH) * Math.cos(a) - R, o = 260; star.copy(AHEAD).multiplyScalar(x).addScaledVector(RIGHT, HIGH * 0.22); star.y = y; star.normalize().multiplyScalar(o).add(eye); S.starAt = star; S.blink = Math.max(0, S.blink - real); const b = S.blink > 0 && Math.sin(S.blink * 11) > 0 ? 2.4 : 1; glow.set(n++, star.x, star.y, star.z, 8 * b, 0, 0, 0, 1, 0.93, 0.72, 0.42, 0); glow.set(n++, star.x, star.y, star.z, 2.4 * b, 0, 0, 0, 1, 1, 0.94, 1, 0); }
        glow.count = n; for (const m of glow.at) m.needsUpdate = true;
        const flying = S.mode === 'fly' || S.mode === 'go'; trails.forEach((q, i) => { tip.set(TAIL + 0.03, 0.018, i ? -HALF : HALF).multiplyScalar(S.big).applyQuaternion(plane.quaternion).add(plane.position); q.u.uW.value = 0.0045 * S.big; if (real > 0 && flying) q.add(tip.x, tip.y, tip.z, 0.12 * S.big); q.alpha += ((flying ? 0.7 : 0) - q.alpha) * Math.min(1, real * 4); });
        const on = S.mode === 'crate' && S.arrows; up.show(on && blow.load > 0.04); down.show(on); if (on) { up.set(tip.set(S.at.x, S.at.y + 0.02, S.at.z), 0, Math.min(blow.load, 1.6), 0); down.set(tip.set(S.at.x, S.at.y - 0.03, S.at.z), 0, -1, 0); }
        thread.visible = S.mode === 'crate' && blow.y > 0.02; if (thread.visible) { tip.set(S.at.x, S.at.y - 0.05, S.at.z - 0.02); thread.position.set(DESK.x, DESK.y - 0.03, DESK.z - 0.1); const d = tip.sub(thread.position); thread.scale.y = d.length(); thread.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); }
        G.near = S.mode === 'crate' ? 0.08 : 0.16; G.box = 18; G.focus.set(flying ? S.at.x : MEET.x, 0.5, flying ? S.at.z : MEET.z - 3).applyMatrix4(G.M); L.loop('wind', S.mode === 'fly' ? 0.10 : S.mode === 'crate' ? clamp(blow.v * 0.045, 0, 0.2) : 0.03, S.mode === 'crate' ? 0.7 + blow.v * 0.1 : 0.9, 0.2);
      },
      dispose() { removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); L.rig.ahead = null; L.rig.limit = limit; if (L.rig.hand) L.rig.lead(null); for (const id of all) lamps[id].dispose(); },
    };
    const hold = touch ? 'Hold the button' : 'Hold <b>Space</b>', F = tall ? 0.62 : 1, at = (v, y = 0) => [v.x, v.y + y, v.z], row = { at: at(MEET, 0.35), w: 13 * F, h: 4.4, fov: 44 };
    L.rig.limit = [16, 5, 8]; const inside = L.view = L.rig.solve(row), P = V3(0, 0, 0), A = V3(0, 0, 0); L.rig.put(inside, 0, 0, 1, P, A);
    L.rig.film([[0, [4.4, 2.3, 4.6], [3.4, 2.2, 14], 52], [2.6, [2.2, 2.1, 7.6], [2.6, 2.3, 23], 50], [5.4, [P.x * 0.7, 2.2, P.z * 0.8 + 2.6], at(MEET), 46], [7.2, P.toArray(), A.toArray(), 44]], row, 2.2);
    L.script([
      // Out of the garage into the evening. One lantern after the other comes up.
      { id: 'come', enter: () => { tell('lastcome'); hour(DUSK - 0.3, 34); }, update: () => { while (S.here < order.length && L.st > 2.2 + S.here * 0.42) { const l = lamps[order[S.here++]]; L.play('pop', 0.24, 0.8 + S.here * 0.08); L.tween(0.55, k => l.g.scale.setScalar(Math.max(0.01, k * (1 + 0.3 * Math.sin(k * Math.PI))))); l.push(1.6); } }, until: () => said(7), leave: calm },
      { id: 'mum', enter: () => { lamps.emi.light().push(2.2); look({ at: at(lamps.emi.home, 0.05), w: 3.6, h: 2.3, az: WEST + 6, fov: 34 }, 2); tell('lastmum'); }, until: () => said(3), leave: calm },
      { id: 'coffee', enter: () => { lamps.juma.light().push(2.2); look({ at: at(lamps.juma.home, 0.05), w: 3.6, h: 2.3, az: WEST + 2, fov: 34 }, 1.8); tell('lastjuma'); }, until: () => said(3), leave: calm },
      { id: 'paper', enter: () => { lamps.beto.light().push(2); look({ at: at(lamps.beto.home, -0.15), w: 5 * F, h: 2.9, az: WEST - 4, fov: 38 }, 1.8); tell('lastpaper'); S.at.copy(lamps.beto.home).addScaledVector(AHEAD, -1.5).add(V3(0, -0.75, 0)); S.dir.copy(RIGHT).addScaledVector(AHEAD, 0.25); S.roll = 0.35; plane.visible = true; S.big0 = S.big; S.big = 0.01; L.wait(1.2).then(() => { L.play('paper', 0.5, 1.2); L.tween(0.5, k => { S.big = Math.max(0.01, S.big0 * k); }); L.show(go, true); }); }, hint: 'Press the golden button, or tap the picture.', after: 9, until: () => S.thrown && L.st > 1.9, leave: () => { L.show(go, false); S.big = S.big0; } },
      // They let their lanterns go to their places over the meadow, and the plane flies from one to the next.
      { id: 'out', enter: () => {
        narrator.stop(); L.say(''); ROW.forEach((id, i) => { const l = lamps[id], a = l.home.clone(), b = V3(LANE, LAMPS[i][1] - 0.25, zOf(LAMPS[i][0])); l.light(false); L.tween(1.5 + i * 0.12, k => { const e = soft(0, 1, k); l.home.lerpVectors(a, b, e); l.home.y += Math.sin(e * Math.PI) * 0.8; }); }); const a = S.at.clone(), f = S.dir.clone(), r = S.roll, b = V3(0, THROW.y, Z0), g = V3(0, Math.sin(THROW.dir), 1).normalize(); L.tween(1.9, k => { const e = soft(0, 1, k); S.at.lerpVectors(a, b, e); S.dir.lerpVectors(f, g, e).normalize(); S.roll = r * (1 - e); }); L.play('servo', 0.12, 0.5);
        const T = { at: [LANE * 0.5, 2.6, Z0 + (tall ? 1.2 : 2.4)], w: tall ? 6 : 10, h: 5.4 }; look({ ...T, az: tall ? 205 : 236, el: 6, fov: 46 }, 1.9); S.next = { ...T, az: tall ? 205 : 236, el: 6, fov: 46 };
      }, until: () => L.st > 2.3 },
      { id: 'fly', enter: () => { S.way = new WayOut(); S.mode = 'fly'; S.view = S.next; L.rig.view = S.view; S.rate = 0.3; S.to = 1; L.play('paper', 0.6, 1.4); L.play('puff', 0.4, 1.3); L.show(lift, true); score(); L.say(`Fly to the lanterns, Tomi! ${hold}: nose up. The <b>warm air</b> over a flame carries you.`); }, update: () => { if (L.st > 7) L.say(''); }, until: () => S.way.over, leave: () => { L.show(lift, false); S.hold = false; } },
      // Home again: those left dark get their light from the others.
      { id: 'dust', enter: () => {
        const n = S.way.hits; L.score(null); if (n > 3) { L.shout(n === ROW.length ? 'All eight!' : `${n} lanterns!`, n === ROW.length ? 'ace' : 'good', 2); L.play(n === ROW.length ? 'win' : 'checkpoint', 0.5); } S.mode = 'go'; const a = S.at.clone(), f = S.dir.clone(); L.tween(5, k => { S.at.set(a.x + 26 * k * k, a.y + 9 * k, a.z + 34 * k); S.dir.set(0.75 * k, f.y + 0.2 * k, 1).normalize(); S.roll = -0.5 * Math.sin(Math.min(1, k * 1.6) * Math.PI); }).then(() => { if (S.mode === 'go') plane.visible = false; });
        L.wait(1.4).then(() => { meet(2.4); look({ ...row }, 3); hour(DUSK, 9); }); L.wait(3.6).then(() => { ROW.forEach((id, i) => { if (!lamps[id].to) L.wait(i * 0.15).then(() => { lamps[id].light().push(1); L.play('pop', 0.2, 1.2); }); }); }); S.said = 0;
      }, update: () => { if (!S.said && L.st > 4.6) { S.said = 1; calm(); look({ at: at(spot(0), 0.02), w: 3.6, h: 2.3, az: WEST - 6, fov: 34 }, 2); lamps.alma.push(2); tell('lastdust'); } }, until: () => S.said && narrator.over && L.st > 7 || (S.said && S.hurry && L.st > 6), leave: calm },
      // The satellite comes up out of the evening glow.
      { id: 'star', enter: () => { hour(NIGHT, 11); S.star = 24 * D; lamps.maya.push(1.5); tell('lastlight'); look({ at: at(MEET, 5.6), w: 13 * F, h: 11, el: -14, fov: 58 }, 2.6); L.wait(1.6).then(() => L.show(wave, true)); }, update: dt => { if (S.starAt && L.st > 0.8) L.tag('star', '', () => S.starAt, { side: 'c', gap: 0 }).e.className = 'gl-tag gl-target'; if (S.hello) L.untag('star'); }, until: () => (S.hello && S.blink <= 0 && narrator.over) || L.st > 13, leave: () => { L.show(wave, false); L.untag('star'); calm(); } },
      // The question of the first day. He does not have to say anything: he shows it.
      { id: 'why', enter: () => { S.mode = 'crate'; plane.visible = crate.visible = true; S.big0 = S.big; S.big = 1; S.at.copy(DESK); lamps.beto.push(1.4); look({ at: at(DESK, 0.18), w: 1.9 * (tall ? 0.85 : 1), h: 1.05, az: WEST + 22, el: 6, fov: 36 }, 2.8); tell('lastwhy'); S.told = false; }, update: () => { if (!S.told && narrator.over && L.st > 3) { S.told = true; S.arrows = true; blow.up = 0; L.show(wind, true); L.say(`Show me, Tomi! ${hold}, and give it <b>wind</b>.`); } }, hint: () => (S.told ? 'Keep blowing. How fast must the air be, until green is as long as purple?' : null), after: 15, until: () => S.told && blow.up > 2.6, leave: calm },
      { id: 'flies', enter: () => { L.shout('It flies!', 'ace', 2); L.play('win', 0.5); party.burst(S.at, 60, { up: 1.6, wide: 1.4, size: 0.02 }); L.say('Speed! The faster the air, the more it <b>carries</b>.'); }, until: () => L.st > 2.6, leave: () => { L.show(wind, false); S.hold = false; S.arrows = false; } },
      // The thread is cut, and all the lanterns go up into the night.
      { id: 'end', enter: () => { S.mode = 'go'; smoke.on = false; smoke.mesh.visible = false; const a = S.at.clone(), f = S.dir.clone(), to = AHEAD.clone().addScaledVector(RIGHT, 0.12); L.play('tick', 0.4, 1.6); L.play('paper', 0.4, 1.3); L.tween(9, k => { const e = k * k * (2 - k); S.at.copy(a).addScaledVector(to, 46 * e).add(V3(-1.6 * Math.sin(k * 5) * k, 13 * e + 0.3 * Math.sin(k * 9), 0)); S.dir.lerpVectors(f, to.clone().setY(0.26).normalize(), soft(0, 0.16, k)).normalize(); S.roll = 0.35 * Math.sin(k * 7) * (1 - k); S.big = 1 + 2.2 * k; }).then(() => { plane.visible = false; }); look({ at: at(MEET, 1.3), w: 14 * F, h: 6.4, el: 0, fov: 50 }, 3.4); tell('lastend'); S.star = 33.5 * D; }, update: () => { if (!S.off && L.st > 2.6) { S.off = true; order.forEach((id, i) => L.wait(i * 0.45).then(() => { lamps[id].free = 1; lamps[id].push(1); L.play('puff', 0.12, 1.4); L.chime(NOTES[i % 8], 0.10, 2.4); })); look({ at: at(MEET, 6.5), w: 15 * F, h: 12, el: -12, fov: 60 }, 10); } }, until: () => said(9.5) && L.st > 9.5, leave: () => {} },
      { id: 'names', enter: () => { L.say(''); end(); } },
    ]); return M;
  },
};
