// Why brake at the Moon? A ship comes from the Earth, so fast that the Moon can only bend its way and throws it out again on the other side. The child bets, sees
// it happen, and then holds the brake close to the Moon. The way ahead is drawn live: it closes into a long egg, grows round, and at last runs into the ground.
// Frame: round (km, middle of the Moon). The ship flies in the plane y = 0; the sums count in x (right) and y (away from the camera, −z of the page).
// True: the Moon's size and pull, the speed of a ship that comes from the Earth (250 km/h, 700 m up), a brake of 1.5 m/s². A loop longer than 10 km counts as
// open, for out there the Earth would pull the ship away. Stretched: the ship is drawn 290 times too big, and time runs 4 to 60 times faster, slowest at the brake.
import * as THREE from 'three';
import { Arrow, lathe, matte, mesh } from '../../garage/things.js';
import { Grains } from '../../garage/air.js';
import { Ship } from '../ship.js';
import { Trail, fall, pathOf } from '../lines.js';
import { besideCard, flat, plain, touch } from './_space.js';
import { clamp, smooth } from '../../sim/planet.js';
import { RM, moonHeight } from '../../sim/moon.js';

const PI = Math.PI, TAU = PI * 2, RAD = PI / 180, KM = 1000, GL = 1.62 * RM * RM, RL = RM / KM, LOW = 2.3, IN = 35, BRAKE = 1.5, LOST = 10, SIDE = -70 * RAD, SIZE = 0.29, BAND = [1.84, 3.1];
const COL = { open: '#ffb09c', egg: '#ffd35c', round: '#9be88a', down: '#ff5a48' }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, k) => a + (b - a) * k, rnd = Math.random, wrap = a => a - Math.round(a / TAU) * TAU;
// What becomes of a ship on this path: away for ever, a long loop, a low round one, or the ground.
const kindOf = p => (p.e >= 1 || p.hi > LOST ? 'open' : p.lo < RL + 0.05 ? 'down' : p.hi < BAND[1] + 0.05 && p.lo > 1.7 ? 'round' : 'egg');
// The ship r0 km out, on the way that passes LOW km from the middle at the angle SIDE (found by flying that way backwards).
const start = r0 => { const v = Math.sqrt(2 * GL / (LOW * KM) + IN * IN), o = { x: Math.cos(SIDE) * LOW, y: Math.sin(SIDE) * LOW, vx: -Math.sin(SIDE) * v, vy: Math.cos(SIDE) * v }; while (Math.hypot(o.x, o.y) < r0) fall(o, GL, 0.5); o.vx = -o.vx; o.vy = -o.vy; return o; };

export default {
  frame: 'round', title: 'Why brake at the Moon?', limit: [50, 24, 34],
  view: { at: [0, 0.55, 0], w: 10.6, h: 6, az: -8, el: 37, fov: 38 },
  take: 'Come in fast, and the Moon only <b>bends</b> your way. Brake close by, and it can <b>hold</b> you.',
  build(L) {
    const tall = () => innerWidth < innerHeight, S = { o: start(tall() ? 5 : 7.4), phase: 'wait', kind: 'open', rate: 1.6, turn: 0, turnTo: 0, off: 9, told: 0, nu: -2, lap: 0, idle: 0, fails: 0, crashes: 0, seen: new Set(), flame: 0, band: 0 }, p1 = V(), p2 = V(), Q = new THREE.Quaternion(), UP = V(0, 1, 0);
    S.p = pathOf(S.o, GL); S.dir = -S.p.way;

    // ---------- The ship, its way so far and its way ahead ----------
    const yaw = L.add(new THREE.Group()), ship = new Ship(L.G.game.view, ['service', 'capsule'], { space: true }), kids = ship.items[0].kids; ship.g.rotation.z = -PI / 2; ship.g.scale.setScalar(SIZE); yaw.add(ship.g); for (const o of [kids.panel_l, kids.panel_r]) o.quaternion.multiply(Q.setFromAxisAngle(V(...o.userData.axis).normalize(), PI / 2));
    const plan = L.fx.add(new Trail(L.fx, { color: COL.open, w: 24, px: 1.8, dash: 0.3, flow: 1.3, max: 170, alpha: 0 })), newTrail = () => L.fx.add(new Trail(L.fx, { color: '#ffffff', w: 26, px: 2, max: 900, fade: 13 })), ghosts = []; let trail = newTrail();
    const flatRing = r => Array.from({ length: 121 }, (_, i) => [Math.cos(i / 120 * TAU) * r, 0, Math.sin(i / 120 * TAU) * r]), band = L.add(mesh(new THREE.RingGeometry(...BAND, 96).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#7fe07a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), null, false)), rims = BAND.map(r => L.fx.add(new Trail(L.fx, { color: '#9be88a', w: 9, px: 1, alpha: 0, max: 130 })).set(flatRing(r)));
    const pull = new Arrow(L.set, '#4aa8ff', { r: 0.09, k: 0.78 });

    // ---------- The ground: craters, and dust that flies its own clean arcs ----------
    const ground = (x, y) => { p1.set(x, 0, -y).transformDirection(L.G.M); const M = L.G.MW; return (RM + moonHeight([M.x, M.y, M.z].map(a => a[0] * p1.x + a[1] * p1.y + a[2] * p1.z))) / KM; };
    const dust = L.fx.add(new Grains(L.fx, { max: 900, stretch: 0.05, px: 1.3, order: 3, shine: 0.1 })), bits = [], holes = [];
    const crater = (n, r) => { const R = 0.42 + 0.05 * rnd(), g = lathe([[1.75, -0.22], [1.5, 0.02], [1.24, 0.24], [1.06, 0.58], [0.97, 0.68], [0.88, 0.54], [0.72, 0.1], [0.5, 0.02], [0.25, 0], [0, 0]].map(q => [q[0] * R, q[1] * R * 0.42]), 40), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), w = 1 + 0.05 * Math.sin(a * 5 + r * 90) + 0.03 * Math.sin(a * 11); P.setXYZ(i, x * w, P.getY(i) * (1 + 0.14 * Math.sin(a * 7 + 1)) + Math.sqrt(r * r - (x * x + z * z) * w * w) - r, z * w); } g.computeVertexNormals(); const m = L.add(plain(mesh(g, matte('#d3d0c8'), null, false))); m.position.copy(n).multiplyScalar(r); m.quaternion.setFromUnitVectors(UP, n); holes.push(m); L.tween(0.35, k => m.scale.setScalar(Math.max(0.01, k * (1 + 0.25 * Math.sin(k * PI))))); if (holes.length > 6) { const o = holes.shift(); o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } };
    const curtain = (n, r) => { const a = V(0, 1, 0), b = V().crossVectors(n, a).normalize(); a.crossVectors(b, n); bits.length = 0; for (let i = 0; i < 880; i++) { const q = rnd() * TAU, u = 9 + 36 * rnd() ** 1.4, e = 0.92 + (rnd() - 0.5) * 0.22, c = Math.cos(e) * u, f = Math.sin(e) * u, w = p2.copy(a).multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); bits.push({ x: n.x * r + w.x * 0.32, y: n.y * r + w.y * 0.32, z: n.z * r + w.z * 0.32, vx: w.x * c + n.x * f, vy: w.y * c + n.y * f, vz: w.z * c + n.z * f, s: 6 + 26 * rnd() ** 3, c: 0.7 + 0.28 * rnd() }); } };

    // ---------- Words ----------
    const brake = L.button('right', { label: 'Brake!', key: 'Space', kind: 'red big', hold: true }), again = L.button('left', { label: 'Come in again', key: 'KeyR', onClick: () => { if (S.phase !== 'wait') come(5.8, 1); } }); L.show([brake, again], false);
    const cry = (text, kind, sec, left, top, high = '24%') => { const s = L.shoutEl.style; s.scale = innerHeight < 520 ? '0.66' : ''; s.left = tall() ? '' : left; s.top = tall() ? high : top; L.shout(text, kind, sec); }, say = html => { if (L.stepId !== 'answer') L.say(html); };
    const TELL = { open: 'Slower, slower… but still fast enough to <b>get away</b>.', egg: 'Your way closes: now the Moon <b>holds</b> you!', round: 'Round! <b>Let go!</b>', down: 'Too much! Now you <b>fall down</b>.' };
    const met = k => { const n = S.seen.size; S.seen.add(k); if (S.free && S.seen.size === 4 && n < 4) { S.all = true; L.wait(1.8).then(() => { cry('All four!', 'good', 2, flat() ? '29%' : '50%', '30%'); L.play('win', 0.6); }); } };

    // ---------- One flight ----------
    function come(r0, turn, phase = 'in') {
      if (S.phase !== 'wait' && S.phase !== 'none') { if (S.phase === 'gone') { trail.color('#cfd9ea'); trail.u.uDash.value = 0.5; trail.u.uFade.value = 0; trail.alpha = 0.3; ghosts.push(trail); if (ghosts.length > 1) L.fx.remove(ghosts.shift()); } else L.fx.remove(trail); trail = newTrail(); }
      Object.assign(S, { o: start(r0), phase, rate: phase === 'wait' ? 1.6 : 30, off: 9, told: 0, braked: 0, lap: 0, last: null, turnTo: turn, auto: S.idle >= 2, cut: false, spot: null, sunk: 0 }); ship.g.visible = true; ship.g.position.set(0, 0, 0); ship.body.scale.set(1, 1, 1); ship.g.rotation.set(0, 0, -PI / 2); if (S.can) brake.enable(true); if (S.auto) say('Watch: this time the <b>computer</b> brakes.');
    }
    function flung() {
      S.phase = 'gone'; S.told = 0.01; met('open'); trail.color(COL.open); L.play('miss', 0.5); cry('Flung away!', 'bad', 1.7, '72%', '24%');
      if (!S.can) { L.judge('away', 3); L.say('The Moon only <b>bends</b> your way, and off you go. You are <b>too fast</b> to stay.'); } else if (S.braked < 0.15) { S.idle++; say('Nobody braked, so nothing could hold you. <b>Hold</b> the red button when you are close!'); } else { S.fails++; say('Still too fast to stay. Hold the brake <b>longer</b>!'); }
    }
    function crash() {
      const { x, y } = S.o, r = Math.hypot(x, y), n = V(x / r, 0, -y / r); S.phase = 'crashed'; S.told = 0.01; S.crashes++; S.fails++; met('down'); trail.color(COL.down); trail.n = Math.max(2, trail.n - 6); trail.sync(); S.spot = n; S.spotR = r; crater(n, r); curtain(n, r); L.play('crash', 0.8, 0.9); L.play('whoomph', 0.5, 0.6); L.rig.shake = 7; L.untag('end', 'near'); cry('New crater!', 'bad', 1.8, '25%', '26%'); brake.enable(false);
      say(['Too slow, and the Moon pulls you <b>down</b>. Let go a little earlier!', 'One more crater. The Moon is <b>used to it</b>. Let go earlier!', 'Soon it will look like a <b>cheese</b>. Let go when your way is round!'][Math.min(2, S.crashes - 1)]);
    }
    function caught() { S.phase = 'egg'; S.lap = 0; S.th = undefined; met('egg'); trail.color(COL.egg); L.play('checkpoint', 0.6); cry('Caught!', 'good', 1.5, '82%', '24%', '73%'); }
    function win() { S.phase = 'round'; S.lap = 0; S.th = undefined; S.idle = 0; S.fails = 0; met('round'); trail.color(COL.round); if (!S.free) brake.enable(false); L.play('win', 0.5); L.play('checkpoint', 0.6); cry('Round!', 'good', 1.6, '80%', '24%'); }

    // ---------- The way ahead ----------
    const at2 = r => { const p = S.p, l = p.lo * (1 + p.e); return Math.acos(clamp((l / r - 1) / Math.max(1e-4, p.e), -1, 1)); };
    const place = (p, nu, out) => { const [x, y] = p.at(p.w + S.dir * nu); return out.set(x, 0, -y); };
    function ahead(real) {
      const p = S.p, k = S.kind, at = at2, show = (S.phase === 'in' || S.phase === 'egg' || S.phase === 'down') && S.can ? 1 : S.phase === 'wait' ? 0.8 : 0; plan.alpha += (show - plan.alpha) * (1 - Math.exp(-real * 9)); if (plan.alpha < 0.01) { L.untag('end', 'near'); return; }
      let to = S.nu + TAU; if (S.phase === 'wait') to = -0.3; else if (k === 'open') to = at(Math.min(16, p.hi * 0.985)); if (p.lo < RL) { const hit = at(RL); to = Math.min(to, S.nu < -hit ? -hit : TAU - hit); } const from = Math.min(to, S.nu + 0.5 / Math.hypot(S.o.x, S.o.y)), n = plan.n = Math.max(2, Math.min(168, Math.ceil((to - from) / 0.04))); for (let i = 0; i < n; i++) { place(p, mix(from, to, i / (n - 1)), p2); plan.put(i, p2.x, p2.y, p2.z); } for (let i = 0; i < n; i++) plan.aim(i); plan.sync(); plan.color(S.phase === 'wait' ? '#ffffff' : COL[k]); S.to = to;
      if (S.phase === 'wait') L.untag('end'); else if (k === 'down') L.tag('end', 'crunch!', () => place(S.p, S.to, p2), { side: 't', col: COL.down }); else if (k === 'egg' && S.p.hi > 3.6) L.tag('end', 'here you turn back', () => place(S.p, PI, p2), { side: 't', col: COL.egg }); else if (k === 'open' && S.nu < 0.7) { const q = tall() ? 3.5 : 4.5; L.tag('end', 'gone for ever', () => place(S.p, at2(q), p2), { side: 't', col: COL.open }); } else L.untag('end');
      if (S.off > 0 && S.nu < -0.12 && k !== 'round' && k !== 'down' && S.can && (S.phase === 'in' || S.phase === 'egg') && !(S.phase === 'egg' && S.nu < -2.4)) L.tag('near', 'brake here', () => place(S.p, 0, p2), { side: flat() ? 't' : 'b', col: '#ffd35c' }); else L.untag('near');
    }

    // The three ends it may have: on the ground, on a ring round the Moon, or out on the other side.
    const guesses = () => { const a = S.p.w + S.dir * 2.5; return [{ id: 'down', label: 'Into the ground', at: place(S.p, 0.35, V()).normalize().multiplyScalar(RL) }, { id: 'hold', label: 'Round and round', at: V(Math.cos(a) * 2.5, 0, -Math.sin(a) * 2.5) }, { id: 'away', label: 'Past it, and away', at: place(S.p, at2(tall() ? 3.1 : flat() ? 3.7 : 4.4), V()) }]; };

    // ---------- The camera ----------
    const base = () => S.try || (tall() ? { at: [0, 1.5, 0], w: 6.6, h: 9.4, az: -6, el: 50, fov: 40 } : { at: [0, 0.55, 0], w: 10.6, h: 6, az: -8, el: 37, fov: 38 }), cam = { ...base(), at: [...base().at] };
    const look = real => {
      const b = base(), g = { x: b.at[0], y: b.at[1], z: b.at[2], w: b.w, h: b.h, az: b.az, el: b.el }, o = S.o, p = S.p; if (S.phase === 'gone') { const k = smooth(-0.6, 1.4, S.told), q = tall() ? 0.62 : 0.42; g.x = o.x * q * k; g.z = -o.y * q * k; g.w *= 1 + 0.5 * k; g.h *= 1 + 0.5 * k; } if ((S.phase === 'egg' || S.phase === 'in' || S.phase === 'down') && S.can && p.e < 1 && p.hi <= LOST) { const k = smooth(4, LOST, p.hi), t = tall(); g.w *= 1 + (t ? 0.34 : 0.14) * k; g.h *= 1 + (t ? 0.1 : flat() ? 0.36 : 0.2) * k; g.y += 0.35 * k; g.x -= (t ? 0.55 : 0.3) * k; } if (tall() && (S.phase === 'wait' || S.phase === 'in') && S.nu < 0) { const k = smooth(2.6, 4.8, Math.hypot(o.x, o.y)); g.x += 1.7 * k; g.w *= 1 + 0.24 * k; g.y += 0.3 * k; } if (S.phase === 'round') { g.w *= 0.84; g.h *= 0.88; g.y = b.at[1] * 0.4; }
      if (L.spots) { if (tall()) { g.x -= 0.75; g.w *= 1.1; } else if (flat()) { g.y -= 0.5; g.h *= 1.08; } }   /* room for the rings */
      const hit = S.phase === 'crashed' ? S.spot : S.phase === 'down' && S.kind === 'down' && S.to - S.nu < 1.5 ? place(S.p, S.to, p2).normalize() : null; if (hit) { g.az = Math.atan2(hit.x, hit.z) / RAD + 62; if (g.az > 90) g.az -= 360; g.el = 20; g.x = hit.x * 1.62; g.y = 0.2; g.z = hit.z * 1.62; g.w = tall() ? 3 : 5.6; g.h = tall() ? 4.4 : 3.3; }
      const s = 1 - Math.exp(-real * (hit ? 1.7 : 1.9)); cam.at[0] += (g.x - cam.at[0]) * s; cam.at[1] += (g.y - cam.at[1]) * s; cam.at[2] += (g.z - cam.at[2]) * s; for (const k of ['w', 'h', 'az', 'el']) cam[k] += (g[k] - cam[k]) * s; cam.fov = b.fov;
    };

    L.script([
      { id: 'come', enter: () => { L.point('You come from the Earth, <b>very fast</b>. Where will the Moon send you? <b>Put your flag there!</b>', guesses()).then(id => { S.bet = id; }); }, until: () => !!S.bet },
      { id: 'watch', say: 'The blue arrow is the Moon’s <b>pull</b>. Watch it grow!', enter: () => { S.phase = 'in'; }, until: () => S.phase === 'gone' && S.told > 3.6 },
      { id: 'brake', say: 'Once more, tail first: the engine is your brake. <b>Hold the red button</b> when you are close!', enter: () => { S.can = true; L.show(brake); come(6.6, 1); L.play('servo', 0.4, 1.2); }, until: () => (S.phase === 'round' ? 'round' : S.phase === 'egg') },
      { id: 'egg', say: 'The Moon holds you, but your way is an egg. Brake <b>once more</b> when you are close again!', until: () => (S.phase === 'round' ? 'round' : S.phase === 'crashed' && S.told > 3.2 ? 'brake' : false), hint: `Wait until you are close, then hold the red button${touch ? '' : ' or the space bar'} until your way is <b>round</b>.`, after: 13 },
      { id: 'round', say: 'Low and round. Now you are a little <b>moon of the Moon</b>.', until: () => S.lap > 1.1 },
    ]);
    plain(L.set); L.rig.go(cam, 0); ship.fire(0, 0, 0); let last = '';
    return {
      S, brake, come, cam, ship, yaw, start,
      arrive() { S.here = true; },
      free() { S.free = true; brake.enable(true); L.show([again, brake]); },
      update(dt, t, real) {
        let o = S.o; const fly = S.phase !== 'crashed', r0 = Math.hypot(o.x, o.y); let k = S.kind;
        // The brake, by hand or by the computer, which also lets go in time for whoever has had three bad landings. Held on far too long, the engine
        // stops: it could hang over the ground for minutes, and the crater would never come
        const auto = S.auto && S.can && (S.phase === 'in' || S.phase === 'egg') && S.nu > -0.42 && S.nu < 1.3 && S.p.hi > 2.85, may = S.can && (S.phase === 'in' || S.phase === 'egg' || S.phase === 'down' || (S.phase === 'round' && S.free)); if (!brake.down) S.cut = false; else if ((k === 'down' && S.p.lo < 1.05) || (S.fails >= 3 && k === 'round' && S.p.hi < 2.95 && !S.free)) S.cut = true; const on = may && (auto || (brake.down && !S.cut)); if (on) { S.braked += real; S.off = 0; } else S.off += real;
        // How fast time runs: slowly close to the Moon, slowest while the engine burns
        const T = k === 'open' ? 0 : TAU * Math.sqrt((S.p.a * KM) ** 3 / GL), rate = S.phase === 'wait' ? 1.6 : S.phase === 'gone' ? 40 : S.phase === 'round' && !on ? 62 : S.phase === 'crashed' ? 10 : on ? (S.p.hi < 4.4 ? 4 : 6.5) : S.phase === 'down' && S.to - S.nu < 0.5 ? 9 : S.phase === 'egg' ? mix(9, Math.max(34, T / 4.6), Math.max(smooth(0.25, 1, S.nu), smooth(-0.8, -1.6, S.nu))) : mix(S.can ? 9 : 12, 34, smooth(2.55, 4.4, r0)); S.rate += (rate - S.rate) * (1 - Math.exp(-real * (on ? 14 : 4)));
        if (fly) { const n = Math.max(1, Math.ceil(dt * S.rate / 0.5)), h = dt * S.rate / n; for (let i = 0; i < n; i++) { const v = Math.hypot(o.vx, o.vy), a = on && v > 4 ? -BRAKE / v : 0; fall(o, GL, h, a * o.vx, a * o.vy); const r = Math.hypot(o.x, o.y); if (r < 1.8 && r < ground(o.x, o.y) + 0.02) { crash(); break; } } }
        let r = Math.hypot(o.x, o.y); const th = Math.atan2(o.y, o.x), v = Math.hypot(o.vx, o.vy); if (S.phase !== 'crashed') { const p = S.p = pathOf(o, GL); S.dir = -p.way; S.nu = wrap((th - p.w) * S.dir); k = S.kind = kindOf(p); }
        if (on && k !== S.last) { if (S.last !== null || k !== 'open') L.play(k === 'round' ? 'checkpoint' : k === 'down' ? 'beep' : 'tick', 0.5, k === 'egg' ? 1.5 : 1); S.last = k; say(TELL[k]); }
        if (S.th !== undefined) S.lap += Math.abs(wrap(th - S.th)) / TAU; S.th = th; if (S.told) S.told += real;
        // What comes of it, once the brake is let go
        if (S.phase === 'in' || S.phase === 'egg') { if (k === 'open' && S.nu > 0 && r > (S.can ? 4.3 : 4.8) && !on) flung(); else if (S.off > 0.3 && S.off < 8 && S.braked > 0.05) { if (k === 'round') win(); else if (k === 'down') S.phase = 'down'; else if (k === 'egg' && S.phase === 'in') caught(); } if (S.phase === 'egg' && S.lap > 2.4) S.auto = true; }
        if (S.phase === 'round' && S.free && k !== 'round' && S.off > 0.3) { S.phase = k === 'down' ? 'down' : 'egg'; } if ((S.phase === 'gone' || S.phase === 'crashed') && S.can && S.told > (S.phase === 'gone' ? 2.6 : 3.4) && (L.stepId === 'brake' || S.free)) { come(5.8, 1); o = S.o; r = 5.8; S.th = undefined; }
        const pale = S.phase === 'in' || S.phase === 'egg' ? 0.3 : 0; for (const g of ghosts) g.alpha += (pale - g.alpha) * (1 - Math.exp(-real * 4));

        // Ship and flame
        const go = Math.atan2(o.vy, o.vx); S.turn += clamp(S.turnTo - S.turn, -real / 1.1, real / 1.1); yaw.position.set(o.x, 0, -o.y); if (S.phase !== 'crashed') yaw.rotation.set(0, go + PI * smooth(0, 1, S.turn), 0); S.flame += ((on ? 1 : 0) - S.flame) * (1 - Math.exp(-real * 16)); ship.fire(S.flame < 0.02 ? 0 : S.flame, 0, t); L.loop('rocket', 0.5 * S.flame, 0.9, 0.06); if (on) L.rig.shake = Math.max(L.rig.shake, 0.5);
        if (S.phase === 'crashed') { S.sunk = Math.min(1, S.sunk + real * 7); const w = 0.5 * Math.exp(-S.told * 2.6) * Math.sin(S.told * 22); yaw.position.copy(S.spot).multiplyScalar(S.spotR + 0.36 - 0.26 * S.sunk); yaw.rotation.set(0, 0, 0); yaw.quaternion.setFromUnitVectors(p1.set(1, 0, 0), p2.copy(S.spot).addScaledVector(UP, 0.3).normalize()).multiply(Q.setFromAxisAngle(UP, 0.35 + w)); ship.body.scale.set(1.12, 0.74, 1.12); } else trail.add(o.x, 0, -o.y, 0.07);
        // The Moon's pull, as large as it is
        const g = GL / (r * r * 1e6), pulls = S.phase === 'wait' || (!S.can && (S.phase === 'in' || S.phase === 'gone')); if (pulls) { const f = (r - 0.26) / r; pull.set(p1.set(o.x * f, 0.1, -o.y * f), -o.x / r * g, 0, o.y / r * g); if (g > 0.3) L.tag('pull', 'the Moon’s pull', () => p2.copy(yaw.position).setY(flat() ? 0 : -0.5), { side: flat() ? 'r' : 'b', col: '#4aa8ff', gap: flat() ? 30 : 4 }).e.lastChild.style.display = 'none'; else L.untag('pull'); } else { pull.show(false); L.untag('pull'); }
        // The ring where it wants to be
        const want = S.can && S.phase !== 'gone' && S.phase !== 'crashed' ? 1 : 0; S.band += (want - S.band) * (1 - Math.exp(-real * 4)); const glow = k === 'round' && S.phase !== 'gone' ? 1 : 0; S.glow = (S.glow || 0) + (glow - (S.glow || 0)) * (1 - Math.exp(-real * 7)); band.material.opacity = S.band * (0.15 + 0.17 * S.glow); band.visible = S.band > 0.02; for (const e of rims) e.alpha = S.band * (0.4 + 0.5 * S.glow); ahead(real);
        // Dust
        let c = 0; if (bits.length) { const h = dt * S.rate; for (const b of bits) { const q = Math.hypot(b.x, b.y, b.z), a = -GL / (q * q * 1e6) * h / q; b.vx += b.x * a; b.vy += b.y * a; b.vz += b.z * a; b.x += b.vx * h / KM; b.y += b.vy * h / KM; b.z += b.vz * h / KM; if (q < S.spotR - 0.04) continue; dust.set(c, b.x, b.y, b.z, b.s, b.vx * S.rate / KM, b.vy * S.rate / KM, b.vz * S.rate / KM, b.c, b.c * 0.98, b.c * 0.93, 1, 0); bits[c++] = b; } bits.length = c; } dust.count = c; dust.sync();
        // Numbers and camera
        const miss = { open: 'try it without the brake', egg: 'try a long egg', round: 'try a round one', down: 'try a crater' }, s = S.free ? `${S.seen.size} of 4${tall() ? '' : ' endings'} <small>${S.seen.size > 3 ? 'all of them!' : miss[['down', 'egg', 'round', 'open'].find(q => !S.seen.has(q))]}</small>` : S.phase === 'wait' || S.phase === 'crashed' ? '' : `${Math.round(v * 3.6 / 5) * 5} <small>km/h</small>`; if (s !== last) { last = s; L.score(s || null); } look(real); besideCard(L);
      },
      dispose() { ship.dispose(); },
    };
  },
};
