// Why push again at the top? The ship has coasted up to the top of its path; the rest of that path lies inside the Earth. While "Push!" is held, the
// whole path is worked out anew every moment, and it is the far side that rises: out of the ground, out of the air. Then the other way round: a star
// hangs high over this side, and to get there one has to push on the far side. Frame: orbit (km). Everything flies by the numbers (_orbit.js), only
// faster: one lap takes ~8 s instead of 4 minutes, and time nearly stands still while the engine burns. The ship is drawn 300 times too big.
import * as THREE from 'three';
import { Grains } from '../../garage/air.js';
import { Confetti } from '../../garage/fair.js';
import { mesh, paint } from '../../garage/things.js';
import { Cotton } from '../../view/cotton.js';
import { circle } from '../lines.js';
import { Ship } from '../ship.js';
import { AIR, Bits, Comet, Craft, Eye, Line, RE, TAU, Trail, V, Way, clamp, ease, flat, fly, lapOf, pathOf, GM, smooth, speedAt, splash, stepAt, tall, through, wrap } from './_orbit.js';

const TOP = RE + 2.5, V0 = 221, ROUND = speedAt(TOP), C = 0.0011, CORAL = '#ff8267', AMBER = '#ffc94d', GREEN = '#8bea6a', GOLD = '#ffd24a';
const starShape = r => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.5 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth: 0.2 * r, bevelEnabled: true, bevelSize: 0.12 * r, bevelThickness: 0.12 * r, bevelSegments: 4 }).translate(0, 0, -0.1 * r); };
const high = r => r < RE ? `${(RE - r).toFixed(1)} km <small>under the ground</small>` : r < AIR ? `${Math.round((r - RE) * 20) * 50} m up <small>still in the air</small>` : `${(r - RE).toFixed(1)} km up <small>above the air</small>`;

export default {
  frame: 'orbit', hour: 6.6, title: 'Why push again at the top?', limit: [50, 14, 40],
  view: { at: [-0.1, TOP - 0.35, 0], w: 7.6, h: 6, az: -16, el: 8, fov: 34 },
  take: '<b>A push lifts the other side of your path.</b> Push at the top until the far side is clear of the air, and you go round for ever.',
  build(L) {
    const S = { state: 'fly', o: null, pace: 5, coast: true, wait: false, can: false, gone: 0, t: 0, idle: 0, film: [], zone: 0, far: null, star: null, stars: 0, tries: 0, cut: false, heat: 0 }, eye = new Eye(L);
    const ship = new Ship(L.G.game.view, ['engine_v', 'tank_s', 'fairing_base', 'glasssat'], { space: true }), craft = new Craft(L, ship, { len: 1.3, big: 0.056 }), puffs = new Cotton(L.set, 60, { plain: true }), bits = new Bits(L), fire = new Comet(L), paper = new Confetti(L.fx, 160);
    const air = L.fx.add(new Trail(L.fx, { color: '#a9dcff', w: 9, px: 1.2, dash: 0.5, alpha: 0 })); air.set(circle(AIR, 240));
    const was = new Line(L, { color: CORAL, px: 2.3, ink: 0.5, max: 900, alpha: 0, order: 1, deep: true }), way = new Way(L, { order: 3 }), tail = new Line(L, { color: '#ffffff', px: 3.2, max: 1300, fade: 8, order: 2 }), lift = new Line(L, { color: '#fff1b8', px: 5, max: 4, alpha: 0, order: 4, deep: true }), dots = through(L.fx.add(new Grains(L.fx, { max: 4, px: 6, soft: 0.22, shine: 0.25, order: 6 }))), head = new Line(L, { color: '#fff1b8', px: 5, max: 6, alpha: 0, order: 4, deep: true }); way.goal = way.k = 0;
    const star = L.add(new THREE.Group()), gold = paint(GOLD, { emissive: GOLD, emissiveIntensity: 0.55, roughness: 0.28 }); mesh(starShape(1), gold, star); star.visible = false;
    const go = L.button('right', { label: 'Push!', key: 'Space', kind: 'gold big', hold: true, onDown: () => { S.cut = false; }, onUp: () => { S.cut = false; } }), back = L.button('left', { label: 'Brake', key: 'KeyB', kind: 'red', hold: true, onDown: () => { S.cut = false; }, onUp: () => { S.cut = false; } }); L.show([go, back], false);
    const u = V();
    // On its way up: the same path, followed backwards from the top.
    { const q = { x: 0, y: TOP, vx: -V0, vy: 0 }; while (Math.atan2(q.x, q.y) > -0.36) fly(q, 0.5); S.o = { x: q.x, y: q.y, vx: -q.vx, vy: -q.vy }; }
    const turn = o => Math.atan2(o.x, o.y), rate = () => S.star || S.free ? 16 : S.ok ? 16 : 38, most = () => S.star || S.free ? 24.6 : 28;
    function begin(v = V0) { S.o = { x: 0, y: TOP, vx: v, vy: 0 }; S.state = 'fly'; S.wait = !S.free; S.idle = 0; S.gone = 0; S.film.length = 0; S.zone = 0; S.pace = S.free ? 8 : 0.3; S.far = null; tail.clear(); tail.alpha = 1; way.goal = 1; was.alpha = 0; }
    // The engine: a change of speed along the way the ship flies. Time nearly stands still, so it all happens at one place.
    function burn(dv) {
      const o = S.o, v = Math.hypot(o.vx, o.vy), th = Math.atan2(o.y, o.x) + Math.PI, P = pathOf(o, GM); L.hinted = true; if (!S.far || S.far.done) { S.far = { th, r0: P.r(th), r: P.r(th), t: 0 }; S.hi = P.hi; was.set([...way.pts, ...way.deep]); S.wasAt = 1; }
      const s = S.star, d0 = s && P.r(s.th) - s.r; o.vx += o.vx / v * dv; o.vy += o.vy / v * dv; const Q = pathOf(o, GM), d1 = s && Q.r(s.th) - s.r; S.far.r = Q.r(S.far.th); S.aim = Q.lo; S.gone = 0; if (s && !s.touch && (Math.abs(d1) < 0.03 || d0 * d1 < 0)) touch(); else if (dv > 0 && Q.hi > Math.max(most(), Math.min(42, S.hi + 2))) { S.cut = true; L.play('tick', 0.5); if (L.stepId === 'push') S.long = 1; if (S.long === 1) L.say('That is a long egg! Fine, too: it is <b>clear of the air</b> all the way round.'); }
    }
    function touch() { S.cut = true; S.star.touch = true; gold.emissiveIntensity = 0.95; L.chime(1320, 0.12); L.play('hoop', 0.6); if (L.stepId === 'star') L.say('The path touches the star. Engine off, and <b>wait</b>…'); }
    function plop(x, y) {
      S.state = 'plop'; S.t = 0; S.tries++; const sea = splash(L, puffs, bits, x, y, 1.5), low = S.aim; L.play(sea ? 'splash' : 'crash', sea ? 0.65 : 0.3); L.rig.shake = 0.6; L.shout(sea ? 'Plop!' : 'Bump!', 'bad', 1.1); way.goal = 0; if (S.far) S.far.done = true;
      if (!S.free) L.say(S.gave ? low > RE ? 'Out of the ground, but the far side was still <b>in the air</b>. Hold it longer!' : 'Not enough: the far side was still <b>in the ground</b>. Hold it longer!' : 'Left alone, it falls back down. Hold <b>Push!</b> at the top.'); S.gave = false;
    }
    // Where stars hang in free play: anywhere round the Earth, off the path.
    function newStar(th = null, r = 0) { if (th === null) { do { th = Math.random() * TAU; r = AIR + 0.7 + Math.random() * 5.9; } while (Math.abs(S.path.r(th) - r) < 0.9 || Math.abs(wrap(th - (S.star?.th ?? 9))) < 1); } S.star = { th, r, t: 0, touch: false, got: 0 }; star.position.set(Math.cos(th) * r, Math.sin(th) * r, 0); star.visible = true; gold.emissiveIntensity = 0.55; L.play('pop', 0.4, 1.3); }
    function got() { const s = S.star; if (s.got) return; s.got = 1e-3; S.stars++; L.play('win', 0.5); L.shout(S.free ? `${S.stars} stars!` : 'Got it!', 'good', 1.4); const D = L.rig.dist; paper.burst(star.position, 80, { up: D * 0.075, wide: D * 0.075, size: D * 2.6, floor: -99 }); if (S.free) L.wait(1.6).then(() => { if (S.star === s) newStar(); }); }
    // Everything that matters: the Earth, the whole path, the star.
    function whole(dt, k = 2.4) { const m = Math.max(0.8, (eye.b?.[3] || 16) * (flat() ? 0.1 : 0.055)), n = tall() ? 0.45 : 0.8; let x0 = -RE - 0.3, x1 = RE + 0.3, y0 = -RE - 0.4, y1 = TOP + 0.9; for (const p of way.pts) { x0 = Math.min(x0, p[0] - n); x1 = Math.max(x1, p[0] + n); y0 = Math.min(y0, p[1] - m); y1 = Math.max(y1, p[1] + 0.9); } if (S.star) { const { x, y } = star.position; x0 = Math.min(x0, x - 1); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 1.1); } eye.aside = S.free; eye.show(x0, x1, y0, y1, dt, k); }
    // The far side of the path, where a flag may stand: it rises with it.
    const farSide = () => { const th = S.far && !S.far.done ? S.far.th : -Math.PI / 2, r = S.path.r(th); return V(Math.cos(th) * r, Math.sin(th) * r, 0); };
    L.script([
      { id: 'up', sec: 0, view: L.def.view, say: 'Engine off. Your ship coasts up to the <b>top</b> of its path.', until: () => !S.coast && L.st > 3.7 },
      { id: 'look', enter: () => { way.set(S.o); way.color(CORAL, true); way.goal = 1; S.draw = 0; S.mark = true; whole(0); eye.go(2); air.alpha = 0.55; L.play('servo', 0.16, 0.8); }, say: 'From here it <b>falls back down</b>. The rest of its path lies inside the Earth!', until: () => L.st > 4.4 },
      { id: 'bet', enter: () => { L.point('Now one more push <b>forward</b>. Which side of your path will it lift? <b>Put your flag there!</b>', [{ id: 'near', label: 'This side', at: () => V(0, TOP, 0), side: 'r' }, { id: 'far', label: 'The far side', at: farSide, side: tall() ? 'b' : 'r' }]).then(id => { S.bet = id; }); }, until: () => !!S.bet },
      { id: 'push', enter: () => { S.can = true; L.show(go); }, say: 'Hold <b>Push!</b> and watch the whole path.', until: () => S.round && S.t - S.round > 1.3, hint: 'Hold down the yellow button, or the space bar.', after: 9 },
      { id: 'why', enter: () => { S.can = false; L.show(go, false); S.why = true; L.judge('far', 4); }, say: 'You pushed up here, and the <b>far side</b> rose. Up here nothing changed.', ok: 'Next game', leave: () => { S.why = false; was.alpha = 0; L.untag('near', 'far'); S.far = null; } },
      { id: 'star', enter: () => { S.can = true; L.show(go); newStar(Math.PI / 2, TOP + 2.9); }, say: 'Now lift <b>this</b> side, up to the star. Where do you have to push?', until: () => S.star?.got > 1.5 || L.st > 70, hint: 'A push lifts the <b>other</b> side. So wait until the ship is on the far side, then push.', after: 15 },
    ]);
    return {
      S, craft, way, begin, burn, go, eye, fire,
      free() { S.free = true; S.can = true; S.why = false; L.untag('near', 'far'); L.show([go, back]); if (S.state === 'fly') S.wait = false; L.wait(1.2).then(() => { if (!S.star || S.star.got) newStar(); }); },
      update(dt, t) {
        const o = S.o; S.t += dt; const burning = S.can && S.state === 'fly' && !S.cut && !L.G.leaving ? go.down ? 1 : back.down ? -1 : 0 : 0; let moved = 0, pull = 0;
        if (S.state === 'fly') {
          const P0 = pathOf(o, GM); if (S.coast && turn(o) > -0.005) { S.coast = false; S.wait = true; } if (S.wait && L.stepId === 'push') { S.idle += dt; if (burning) { S.pushed = true; S.idle = 0; } else if (S.pushed || S.idle > 17) { S.wait = false; S.pushed = false; if (S.ok && !S.long) L.say('The far side is clear of the air. <b>Watch it go round!</b>'); } }
          if (burning) { burn(burning * rate() * dt); S.gave = true; } const fast = clamp(lapOf(Math.min(P0.a, 40)) / 8.4, 9, 90), goal = S.coast ? 5.2 : burning ? 0.35 : S.wait ? 0.22 : S.why ? fast * 0.8 : fast; S.pace += (goal - S.pace) * ease(goal < S.pace ? 12 : 2, dt);
          let T = dt * S.pace; const a0 = turn(o); while (T > 1e-6 && S.state === 'fly') { const h = Math.min(T, stepAt(o)), x = o.x, y = o.y; T -= h; pull = Math.max(pull, fly(o, h, C)); moved += Math.hypot(o.x - x, o.y - y); if (Math.hypot(o.x, o.y) < RE) { S.path = pathOf(o, GM); plop(o.x, o.y); } } const da = Math.abs(wrap(turn(o) - a0)); if (!burning && !S.wait) { const g = S.gone; S.gone += da; if (S.ok && g < Math.PI && S.gone >= Math.PI && L.stepId === 'push') { L.play('hoop', 0.55); L.pop('Clear of the air!', u.set(o.x, o.y - 0.9, 0)); } if (S.ok && S.gone > TAU - 0.06 && L.stepId === 'push' && !S.round) { S.round = S.t; L.shout('Round and round!', 'good', 1.5); L.play('checkpoint', 0.6); } }
          if (S.state === 'fly') { const l = S.film; if (!S.coast) l.push(o.x, o.y, Math.atan2(o.vy, o.vx)); if (l.length > 6000) l.splice(0, 3000); tail.add(o.x, o.y, 0, 0.07); }
          const s = S.star; if (s && !s.got && S.state === 'fly' && !burning) { const d = wrap(Math.atan2(o.y, o.x) - s.th), r = Math.hypot(o.x, o.y); if (Math.abs(d) < Math.max(0.05, da) && Math.abs(r - s.r) < 0.5) got(); }
        } else if (S.state === 'plop') { if (S.t > 1.25) { S.state = 'back'; S.t = 0; S.n = S.film.length / 3; if (!S.free) L.play('servo', 0.3, 1.7); } }
        // The film runs backwards, to the top again. In free play a new ship pops up instead.
        else { const k = clamp(S.t / 0.95, 0, 1); if (S.free || S.n < 4) { begin(ROUND); craft.pop = 0.02; } else if (k >= 1) begin(); else { const i = Math.max(0, Math.round((S.n - 1) * (1 - smooth(0, 1, k)))) * 3; o.x = S.film[i]; o.y = S.film[i + 1]; S.nose = S.film[i + 2]; tail.upTo(1 - k); } }
        const P = S.path = pathOf(o, GM), flying = S.state === 'fly'; if (flying) { way.set(o); const w = way.now, z = P.lo < RE ? 0 : w.hit || w.low < AIR - 0.004 ? 1 : 2; S.ok = z === 2; way.color([CORAL, AMBER, GREEN][z]); if (z !== S.zone) { if (z > S.zone && burning) L.chime([0, 740, 1110][z], 0.16, 1.6); if (z === 2 && L.stepId === 'push' && burning) L.play('hoop', 0.4); S.zone = z; } } way.update(dt);
        if (S.draw !== undefined && S.draw < 1) { S.draw = Math.min(1, S.draw + dt / 1.5); way.a.upTo(smooth(0, 0.45, S.draw)); way.b.upTo(smooth(0.4, 1, S.draw)); }
        const nose = flying ? Math.atan2(o.vy, o.vx) : S.nose ?? 0; if (flying) S.nose = nose; craft.pop += ((S.state === 'plop' ? 0 : 1) - craft.pop) * ease(S.state === 'plop' ? 16 : 9, dt); S.flip = (S.flip || 0) + ((burning < 0 ? 1 : 0) - (S.flip || 0)) * ease(16, dt); craft.set(o.x, o.y, nose, S.flip);
        ship.fire(burning && flying ? 1 : 0, 0, t); if (burning && dt) { bits.jet(craft.at(-ship.W.cm - 0.1, u), craft.a + Math.PI, Math.random() < dt * 90 ? 3 : 1, { speed: L.rig.dist * 0.1, r: L.rig.dist * 1.6, life: 0.6 }); L.rig.shake = Math.max(L.rig.shake, 0.18); } if (!!burning !== !!S.roar) { S.roar = !!burning; L.loop('rocket', burning ? 0.34 : 0, 1.05); if (burning) L.play('ignition', 0.25, 1.3); }
        S.heat += (clamp(pull / 6, 0, 1) - S.heat) * ease(8, dt); if (flying) fire.add(o.x, o.y, S.heat, craft.size); else if (S.state === 'back') fire.clear();
        if (S.heat > 0.03 || S.hot) { S.hot = S.heat > 0.03; L.loop('plasma', S.hot ? 0.3 * S.heat : 0, 1); }
        // The two sides: the far one rises from its old place, this one stays.
        const f = S.far; let n = 0; if (S.mark && L.stepId !== 'star' && !L.spots && !S.free) { const th = f && !f.done ? f.th : -Math.PI / 2, r = f && !f.done ? (f.r = P.r(f.th)) : P.r(th), x = Math.cos(th) * r, y = Math.sin(th) * r, k = smooth(0.5, 1, S.draw ?? 1); if (flying) { if (!f || r - f.r0 < 0.4) dots.set(n++, x, y, 0, 60, 0, 0, 0, 1, 0.95, 0.72, k, 0.6); if (k > 0.9) L.tag('far', high(r), () => u.set(x, y, 0), { side: tall() ? 'b' : 'r', col: r < RE ? '#ffb3a1' : r < AIR ? AMBER : '#a8f08e' }); S.farAt = [x, y]; if (f && r - f.r0 > 0.05) { lift.set([[Math.cos(th) * f.r0, Math.sin(th) * f.r0, 0], [x * 0.5 + Math.cos(th) * f.r0 * 0.5, y * 0.5 + Math.sin(th) * f.r0 * 0.5, 0], [x, y, 0]]); lift.alpha = head.alpha = 0.9; const c = Math.cos(th), s = Math.sin(th), q = L.rig.dist * 0.014, b = r - q; head.set([[c * b - s * q * 0.8, s * b + c * q * 0.8, 0], [c * (r - q * 0.05) - s * q * 0.04, s * (r - q * 0.05) + c * q * 0.04, 0], [x, y, 0], [c * (r - q * 0.05) + s * q * 0.04, s * (r - q * 0.05) - c * q * 0.04, 0], [c * b + s * q * 0.8, s * b - c * q * 0.8, 0]]); } } if (!L.tags.has('near') && k > 0.9 && L.stepId !== 'look') L.tag('near', high(TOP).replace('above the air', 'this side'), () => { const k = S.state === 'plop' ? 0 : smooth(0.55, 0.2, Math.abs(turn(S.o))); if (S.dot) S.dot.style.opacity = 1 - k; return u.set(L.rig.dist * 0.036 * k, TOP + 0.3 * k, 0); }, { side: 'r', col: '#ffffff' }); S.dot = L.tags.get('near')?.e.lastChild; } else { lift.alpha = head.alpha = 0; L.untag('far', 'near'); } if (!flying) { lift.alpha = head.alpha = 0; L.untag('far'); } dots.count = n; dots.sync();
        if (S.wasAt) { was.alpha = L.stepId === 'push' || L.stepId === 'why' ? 0.72 : 0; if (!flying) { was.alpha = 0; S.wasAt = 0; } }
        const s = S.star; if (s) { s.t += dt; if (s.got) s.got += dt; const q = smooth(0, 0.35, s.t) * (1 + 0.25 * Math.sin(Math.min(1, s.t * 2) * 3.14)) * (s.got ? smooth(0.5, 0, s.got) * 1.5 : 1); star.scale.setScalar(Math.max(1e-4, L.rig.dist * 0.0165 * q)); star.rotation.y = Math.sin(t * 1.3) * 0.7; star.visible = q > 0.01; if (L.stepId === 'star' && !s.told && burning > 0 && Math.abs(turn(o)) < 1 && P.r(-Math.PI / 2) > TOP + 3) { s.told = 1; L.say('That lifted the <b>far side</b> again. Wait until the ship is down there, then push!'); } }
        if (S.free) L.score(S.stars ? `<b style="color:${GOLD}">★</b> ${S.stars}` : null);
        if (L.stepId !== 'up') whole(dt, burning ? 9 : 2); puffs.step(dt); bits.update(dt); paper.update(dt);
      },
      dispose() { puffs.end(); ship.dispose(); },
    };
  },
};
