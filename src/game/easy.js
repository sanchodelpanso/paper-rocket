// Easy flying: simple controls, but the player flies. Left and right lean her over and she turns, down pulls the nose up, up pushes it down, one button makes her faster; nothing else.
// The helper does what hands of eleven years cannot do at the same time: it levels the wings and holds the height when nobody steers, keeps the turn round, does not let her stall, looks after wheels and flaps, and sits her down over the last three metres.
// Everything else is the player's (the user's wish, 25 Dec 2026: "too easy, it should still be challenging"): to aim at the hoops, to climb and dive to them, to stay off the hills, to come down onto the runway, to make the fuel last. A climb costs speed, a dive brings some.
// How much more it does is `m.aid` (0 … 1, planeFlight.js): nothing for a player who manages, and more after a crash, a few misses or a landing flown past, until it goes well again. At 1 she finds the gates and the runway by herself. A goal with `sure` always has all of it (while the player has something else to do).
// It only moves the same stick and throttle a pilot has, so everything else (physics, stamps, rules) is the same in all three ways of flying. Rules only: runs in Node, too (tools/easy.mjs).
// A flight may change some of the numbers for a while (`m.helps`: { cruise, top, … }): slower where there is something to look at, say. Three more: glide (kili.js), rock: left and right rock the wings at once (bcn.js), float (mission3.js).
//   want: { x: −1 … 1 (+ right), y: −1 … 1 (+ nose up), go: is "Faster" held? }     m.goal2, m.skyWay: the gate or runway that comes next, and the way there (planeFlight.js asks the mission's goalNow)
import { WATER, clamp, heightDir, smooth } from '../sim/planet.js';
import { roll as rollOn } from './planeFlight.js';
import { ahead, cross, dot, list, metres } from './onSphere.js';
import { LANE, courseOf, level, onLane } from './way.js';

// cruise, calm (near the runway), land, lift: km/h · bank (the jet: 2 less when she is slow), up, down: degrees · top: m · low: m over the ground · slow: between these speeds (km/h) she may lean and climb more and more · rise: how high she climbs by herself after the take-off (m), for whom nothing pulled · clear: how high at least, whoever lets go early: over roofs and trees
export const EASY = { cruise: 158, calm: 128, land: 102, bank: 46, up: 15, down: 17, top: 330, low: 5, lift: 90, slow: [98, 128], climb: [82, 118], rise: 32, clear: 18 };
// The jet's world lies high (her fire goes out at 1,300 m and lights again by itself further down, physics3d.js), and she is fast up there. rises, sinks: how steeply she follows a way that leads up or down (metres for every metre she flies)
export const EASYJET = { cruise: 560, calm: 300, land: 166, bank: 58, up: 15, down: 13, top: 1420, low: 18, lift: 147, slow: [170, 260], climb: [170, 400], rise: 90, clear: 45, rises: 0.2, sinks: 0.16, jet: true };
const D2R = Math.PI / 180, mix = (a, b, t) => a + (b - a) * t;

export class Easy {
  constructor() { this.reset(); }
  reset() { this.hold = null; this.bankT = 0; this.gammaT = 0; this.green = 0; this.going = false; this.idle = 9; this.held = this.heldY = 0; this.slid = this.up = false; this.catch = 0; this.feed = 0; this.floorG = this.needG = -99; this.n = 0; }

  of(P, m) { const c = P.cfg?.jet ? EASYJET : EASY, o = m.helps; return o ? { ...c, ...o } : c; }
  fly(h, P, m, want) {
    if (m.hands) want = { x: 0, y: 0, go: false };   // the replay is on (matchDay.js): she flies on by herself
    m.wish = want; if (m.auto) { this.hold = null; this.bankT = clamp(P.bank, -45, 45); this.gammaT = 0; this.idle = 9; return { brake: false, boost: false, ...m.steer(P, want) }; }   // she is flown by the flight itself for a while, and the keys do something else: they turn a camera (usa.js), or hold a loop (mum.js)
    const C = this.of(P, m), jet = !!C.jet;
    const x = clamp(want.x || 0, -1, 1), fast = jet ? smooth(330, 460, P.speed * 3.6) : 1, tilt = C.bank - 2 * (1 - fast), k = (!jet && P.wind && P.airV || P.speed) * 3.6;   // a racer measures her speed through the air: a wind from behind is a present, no reason to throttle down (jets: a flight says itself how much of it she may keep, atl.js)
    const y = C.glide && !want.go && want.y > 0 && k < 235 ? 0 : clamp(want.y || 0, -1, 1);   // without the engine pulling up only costs speed
    if (m.busy) { this.reset(); return { throttle: 0, pitch: 0, roll: 0, brake: true, boost: false }; }
    if (m.phase !== 'air') return this.ground(h, P, m, want, k, C);
    const g = m.goal2, A = g?.sure ? 1 : clamp(Math.max(m.aid || 0, m.school ? 0.5 : 0), 0, 1), S = jet && g?.lane && m.skyWay?.total < 4200 ? g.air ? Math.max(A, 0.6) : 1 : A;   // how much she does by herself · S: the same sideways; a jet needs kilometres to line up with a runway, so there she finds the line, and coming down is the player's
    if (A > 0.6 && P.fuel < 0.06) P.fuel = 0.06;   // who has run dry once is not left without a drop again
    const W = m.skyWay, down = !!g?.lane && !g.air, near2 = down && !jet && metres(list(P.up), g.at) < 2400, go = !!want.go && !(jet ? down && W?.total < 6500 : near2 && (k > 205 || P.alt > g.top + 110)); if (down) m.lastLane = g;   // go: who comes in at full speed cannot land, so near the runway the button does nothing (the racer's: not above 205 km/h)
    const u = list(P.up), on = !!W?.on && down, lane = on ? onLane(u, g) : null, over = lane && !g.air && lane.a < (jet ? Math.max(60, P.speed * 2.2) : 60) && Math.abs(lane.w) < g.half + 4, off = over ? Math.max(0, Math.min(P.agl, P.alt - g.top - 1)) : P.agl;   // off: metres over the runway
    if (this.n++ % 6 === 0) { this.look(P, C, A, on ? g : null); m.peril = this.needG > (m.peril ? 0.5 : 3) && (m.peril || this.needG > Math.asin(clamp(P.vRad / Math.max(P.speed, 20), -1, 1)) / D2R + 3); }   // peril: a hill ahead that she would fly into; until it is cleared (planeFlight.js says so)
    this.idle = Math.abs(x) > 0.12 ? 0 : this.idle + h; this.held = Math.abs(x) > 0.12 ? Math.min(1, this.held + h / 1.1) : 0;
    if (C.float) { this.hold = null; this.bankT = this.gammaT = 0; return { throttle: 0.7, pitch: 0, roll: 0, boost: false, brake: false }; }   // up where no air holds the wings (mission3.js)
    // --- Left and right. Hands off, she flies straight on; pointed nearly the right way, she finds the middle of the gate or the line of the runway by herself.
    let bank = C.rock ? -x * 42 : -x * (20 + (tilt - 20) * this.held);   // a tap turns her a little, holding on turns her hard
    // Turning toward the way, she stops there by herself for a moment, even if the key is still down: small hands are late. Who holds on turns past it.
    const e = W ? Math.abs(W.aim) : 99; if (x && W && x * W.aim < 0 && e > 11) this.catch = 0.9; else if (x) this.catch -= h; const caught = x && S > 0.5 && this.catch > 0 && e <= 11;
    if ((!x && this.idle > 0.2 || caught) && W) { const near = W.total < (jet ? 1450 : 420), soft = g.easier || 0, own = near && e < (jet ? 9 : 7) ? (jet ? 9 : 6) : 0, most = on || g.air && W.on ? mix(e < 9 ? 10 : 0, 30, S) : S < 0.05 ? own : Math.max(own, S * (caught ? 24 : g.lane || g.path ? (e < (S > 0.9 ? 110 : 30) ? 24 + (S > 0.9 && jet && e > 12 ? 20 : 0) : 0) : near && e < 16 + 6 * soft + (jet ? 8 : 0) ? 18 + 4 * soft + (jet ? 14 : 0) : e < (jet ? 16 : 12) ? (jet ? 22 : 12) : 0)); bank = clamp(W.aim * (jet ? on ? 5.5 : clamp(3 * (P.speed / 115) ** 2, 3, 6.5) : clamp(2.4 * (P.speed / 44) ** 2, 2.4, 3.4)), -most, most); }   // the faster, the more she has to lean for the same curve
    if (x && on && lane.a < (jet ? 1300 : 560)) bank = clamp(W.aim * 2 * S - x * mix(24, 14, S), -24, 24);   // on the last stretch she leans only a little
    if (x && W?.on && g.air && this.held < 0.9) bank = clamp(W.aim * 2.6 * A - x * mix(26, 12, A), -30, 30);   // the same on a line in the air, for a second: who holds on longer does want to leave it
    if (W && g.shift && Math.abs(W.err) < 60 && (!x || g.shift(x, h))) bank = clamp(W.aim * 3, -44, 44);   // on a road through the sky the keys move her over to one side, and she stays level beside it (atl.js)
    const most = 14 + (tilt - 14) * smooth(...C.slow, k); bank = clamp(bank, -most, most);   // slow wings must not lean far
    if (over && P.agl < 7) bank = clamp(bank, -6, 6);
    const lean = (jet ? 80 : 150) * h; this.bankT += clamp(bank - this.bankT, -lean, lean);
    // --- Up and down. Hands off, she keeps her height; near a gate she finds its middle, on the last stretch she comes down the slope.
    const V = Math.max(k / 3.6, 20), gs = Math.max(1, P.speed / V), most2 =   // V: through the air, for the wings know nothing of the wind that carries her; gs: how much faster she is over the ground
      jet ? 1.15 * C.rises * V : 7, least2 = on && !jet ? 6 : jet ? 1.15 * C.sinks * V : 7; let gam;
    this.slid = on && (this.slid || y < -0.12);   // slid: he has begun to come down; from then on she stays on the slope of the arrows once she is on it, and he only mends it
    this.heldY = Math.abs(y) > 0.12 ? this.heldY + h : 0; const more = 1 + (jet ? 0.25 : 0.4) * smooth(1, 2.6, this.heldY);   // who keeps pulling or pushing gets a real climb or a real dive
    const was = this.hold; if (Math.abs(y) > 0.12) { gam = y > 0 ? y * C.up * more : y * (on ? Math.min(C.down, mix(Math.atan(g.slope || LANE.slope) / D2R * 1.55, C.down, clamp((P.alt - W.want - 3) / (jet ? 14 : 8), 0, 1))) : C.down * more);   // onto the runway: a little steeper than the arrows, so that holding the key brings her down to them, and steeper still from far above them
      this.hold = P.alt + P.vRad * (jet ? 1.3 : 0.5); this.feed = 0; this.pushed = true; }
    else {
      const marked = !on && W && e < 40 && (jet || g?.lead || g?.cruise);   // on a long leg the racer has a height, too
      if (marked && was != null && this.pushed && Math.abs(W.want - this.hold) < (jet ? 60 : 16)) this.hold = W.want; this.pushed = false;   // let go close to the yellow mark: that is the height he meant
      if (this.hold == null) this.hold = Math.max(P.alt, P.alt - P.agl + C.rise);
      if (P.agl > C.clear - 4 || on) this.up = true; else if (!this.up) this.hold = Math.max(this.hold, P.alt - P.agl + C.clear);   // fresh from the ground
      const mark = marked && Math.abs(W.want - P.alt) < (jet ? 45 : 16) ? 0.6 : 0, pull = (to, down, up) => { const k = Math.max(A, mark) * h; this.hold += clamp(to - this.hold, -down * k, up * k); };   // mark: let go near the yellow mark of the height dial, a jet settles on it (she answers too slowly up there to be put on it by hand)
      if (on) { const keeps = (this.slid || g.air) && Math.abs(P.alt - W.want) < (jet ? 14 : 5), to = Math.min(Math.max(this.hold, g.top + 24), g.top + 1.6 + Math.max(0.2, lane.a * (g.slope || LANE.slope))); if (A > 0.95 || keeps) this.hold = to; else pull(to, jet ? 16 : 9, 4); }
      else if (jet) { if (W && e < 40 && (g.lane || g.lead || g.path || W.total < 1450 && Math.abs(g.alt - this.hold) < 90 || mark)) pull(W.want, C.sinks * V, C.rises * V); }
      else if (W && (g.air || g.path || g.lead || down && g.cruise && this.hold > W.want + 8 || mark)) { if (e < 45) pull(W.want, 7, 7); }
      else if (W && !g.lane && W.total < 380 && e < 24 && Math.abs(g.alt - this.hold) < 16) pull(g.alt, 7, 7);
      if (jet) this.feed += (clamp((this.hold - (was ?? this.hold)) / h, -least2, most2) * (Math.abs(this.hold - (was ?? this.hold)) < 2 ? 1 : 0) - this.feed) * Math.min(1, h * 3);   // up in the thin air a jet answers slowly: she goes along with the way and only mends the rest, or she would swing up and down round it
      gam = Math.asin(clamp(clamp(this.feed + (this.hold - P.alt) * (jet && !(on && !g.air) ? 0.28 : on ? 0.9 : 0.5), -least2, most2) / V, -0.4, 0.4)) / D2R;
    }
    gam = Math.min(gam, (C.top - P.alt) * 0.25);
    if (over && off < 14 && Math.abs(y) < 0.12) gam = Math.min(gam, -Math.asin(clamp((0.9 + Math.max(0, off + P.vRad * 0.9) * 0.4) / V, 0, 1)) / D2R);   // let go over the runway, she settles by herself; pulling holds her off it
    if (over && off < 22) gam = Math.max(gam, -Math.asin(clamp(((jet ? 1.9 : 1.6) + Math.max(0, off + P.vRad * 0.9) * 0.5) / V, 0, 1)) / D2R);   // the air under low wings carries her: nobody drives her into the runway
    gam = Math.max(gam, this.floorG > 0 ? Math.min(30, this.floorG * gs) : this.floorG);           // hills and water: she eases over a gentle rise, a steep one is the player's
    gam = Math.min(gam, 2 + Math.max(C.up * more, this.floorG > C.up ? 22 : 0) * smooth(...C.climb, k));        // too slow to climb: speed first
    this.gammaT += clamp(gam - this.gammaT, (jet && on && !g.air ? -9 : -26) * h, 30 * h);
    const gamma = Math.asin(clamp(P.vRad / V, -1, 1)) / D2R, nose = dot(list(P.om), list(P.right)) / D2R;
    let pitch = jet ? clamp((this.gammaT - gamma) * 0.09 - (on && !g.air ? nose * 0.012 : 0), -0.6, 0.6) : clamp((this.gammaT - gamma) * 0.075 - nose * 0.018, -0.7, 0.75);
    // --- Speed. She keeps it; the button opens the throttle. A jet needs a long way to slow down, so she begins early.
    let throttle, boost = false; if (C.glide && !go && Math.abs(y) < 0.12) {
      const least = Math.max(-14, this.floorG); pitch = k > 285 ? 0 : clamp((k - 262) * 0.012 - (P.vRad - (P.ride || 0)) * 0.004, -0.5, 0.5); if (gamma < least) pitch = Math.max(pitch, clamp((least - gamma) * 0.09, 0, 0.6));   // speed comes back in a gentle dive, never in a steep one
    }
    if (jet) {
      // Near the runway never fast, or her circles get wider than the way.
      const D = down ? W?.total ?? 1e9 : 1e9, final = on && lane.a < 1150, goal = final ? C.land : Math.min(down && metres(u, g.at) < 5200 ? 305 : C.cruise, Math.max(down && !on && e > 12 && D > 900 ? 238 : 0, C.land + 8 + Math.max(0, D - 1300) * 0.066)); P.flapCmd = down && D < 1900 && k < 270 ? 1 : 0;
      throttle = clamp((goal - k) * (final ? 0.05 : 0.02) + 0.3 + this.gammaT * 0.035, 0, 1); if (final) throttle = Math.min(throttle, 0.85);
    } else {
      // Near the runway not fast: her circles would get wider than the arrows' way.
      const slow = on && !want.go && lane.a < 520, goal = slow ? C.land : m.school || g?.lane && W?.total < 1000 ? C.calm : near2 ? Math.min(C.cruise, 175) : C.cruise, near = on || !!m.school; throttle = clamp((goal - k) * (near ? 0.05 : 0.016) + (slow ? 0.16 + this.gammaT * 0.03 : 0.46 + (goal - 158) * 0.0032 + this.gammaT * (near ? 0.035 : 0.012)), 0, 1);   // away from the runway the throttle stays about where it is: climbing makes her slow, diving fast
    }
    if (C.glide && !go) throttle = P.alt < 125 ? 0.7 : 0;   // a flight without the engine (kili.js): she keeps the speed that carries farthest
    if (go) { throttle = 1; boost = !jet && P.fuel > 0.3; }
    if (jet && !P.lit && !m.relight) { P.askRelight(); throttle = 0.6; }   // where the fire is not part of the game, it is lit again for him
    // --- The last metres: throttle shut, nose up a little, and she sits down.
    if (over && P.agl < (jet ? 4.5 : 3.6) && y <= 0.3) { throttle = 0; boost = false; pitch = jet ? 0 : clamp((6.5 - P.pitchDeg) * 0.12 - nose * 0.012, -1, 1); }
    let roll = clamp((P.bank - this.bankT) * (jet ? 0.05 : 0.07) - (P.rollRate || 0) * 0.02, -1, 1); if (Math.abs(roll) < 0.02) roll = 0;
    return { throttle, pitch, roll, brake: false, boost };
  }

  // How steeply she has to climb to stay clear of what lies ahead (looked up now and then).
  // floorG: what she does about it by herself (little, unless she helps more: `A`) · needG: what it takes (then the screen says "up!")
  look(P, C, A = 1, g = null) {
    const K = C.jet ? 3.1 : clamp(P.speed / 48, 1, 3), far = 170 + 250 * A;
    const u = list(P.up), f = courseOf(P), l = cross(u, f), bend = 9.81 * Math.tan(clamp(P.bank, -50, 50) * D2R) / Math.max(P.speed, 25) ** 2; let s = -99, all = -99;   // bend: how the way curves (1/m), + = to the left
    for (const way of [0, 1, 2, 3]) for (const d of [0, 30, 70, 120, 180, 250, 330, 420]) {   // along the curve she flies, straight on, and to both sides, for she may turn there next
      if (way && d > (way === 1 ? 260 : 190) || way > 1 && (A < 0.5 || g)) break; const D = d * K, a = way ? [0, 0.3, -0.3][way - 1] * Math.min(1, d / 120) : clamp(bend * D * 0.5, -1.2, 1.2), p = ahead(u, [0, 1, 2].map(i => f[i] * Math.cos(a) + l[i] * Math.sin(a)), D), q = g && onLane(p, g); if (q && q.a < 70) continue;   // the runway is no hill, and what lies behind it does not matter to who lands
      const low = g ? Math.min(C.low, 4) : mix(C.low, C.low * 2, A), top = Math.max(WATER, heightDir(p[0], p[1], p[2])) + low - P.alt;
      const a1 = d < 40 ? top * 2.4 : Math.atan2(top, top > 0 ? Math.max(D - 45 * K, D * 0.4) : D) / D2R + (top > -4 ? 1.5 : 0); if (way < 2) all = Math.max(all, a1); if (d <= far) s = Math.max(s, a1);   // over the top a little before she is there: a wall in the Andes is steeper than any climb
    }
    this.needG = all; this.floorG = Math.min(s, mix(8, 24, A));
  }

  // On the wheels: hold the button and she runs; when she is fast enough, pulling the nose up lifts her off. Who forgets it is lifted off at last by the air under the wings. After the landing she brakes and keeps to the middle.
  ground(h, P, m, want, k, C) {
    m.peril = false; const a = rollOn(P, m), off = m.phase === 'ground' && !m.flown || m.phase === 'ground' && m.stopped; this.hold = null; this.up = false; this.bankT = this.gammaT = 0; this.idle = 9;
    if (!off) { this.going = false; this.green = 0; const s = this.keep(P, m); return { throttle: 0, pitch: 0, roll: s, brake: true, boost: false }; }
    if (want.go) this.going = true; else if (k < 40) this.going = false;   // let go of early, she stops again; later she runs on
    this.green = k >= C.lift ? this.green + h : 0;
    const lift = this.green > 0 && (want.y > 0.3 || this.green > mix(3.4, 1.3, m.aid || 0) || k > C.lift * mix(1.34, 1.24, m.aid || 0));
    return { throttle: this.going ? 1 : 0, pitch: lift ? clamp((11 - P.pitchDeg) * 0.12, -1, 1) : 0, roll: P.offWheels > 0 ? 0 : a.roll || clamp((want.x || 0) * 0.15, -0.15, 0.15), brake: false, boost: false };
  }
  // Rolling out: back to the middle of the strip, whichever way she runs.
  keep(P, m) { const g = m.lastLane; if (!g) return 0; const { w } = onLane(list(P.up), g), dir = dot(list(P.fwd), g.right || [0, 0, 0]); return clamp((clamp(-w * 0.025, -0.16, 0.16) - dir) * 3.5, -0.6, 0.6); }
}

// Test pilot for easy flying: a child who looks at the arrows and the hoops and presses keys. late: seconds until a hand follows the eye · dead: how many degrees off are still "about right" · lazy: share of the time nothing is done.
// For something big the key is held and let go a little before, for something small it is only tapped, and then the child waits to see what it did.
export class Child {
  constructor({ late = 0.35, dead = 7, lazy = 0, fast = false, keep = 0, seed = 5 } = {}) { Object.assign(this, { late, dead, lazy, fast, keep, q: [], s: seed, off: 0, t: 0, keys: { x: { on: 0, tap: 0, wait: 0 }, y: { on: 0, tap: 0, wait: 0 } } }); }
  rnd() { return (this.s = (this.s * 16807) % 2147483647) / 2147483647; }
  // One finger: how far off it looks (+: press +1), what counts as right, up to where a tap does, how long a tap for how much, and how far before the right place it lets go.
  finger(h, k, off, dead, big, per, lead) {
    k.wait -= h; const s = Math.sign(off), a = Math.abs(off);
    if (k.tap > 0) { k.tap -= h; if (k.tap <= 0) { k.on = 0; k.wait = this.late + 0.4; } return k.on; }
    if (k.on) { if (s !== k.on || a < lead) { k.on = 0; k.wait = this.late + 0.25; } return k.on; }
    if (k.wait > 0 || a < dead) return 0; k.on = s; if (a < big) k.tap = Math.min(1.4, Math.max(0.12, a * per)); return k.on;
  }
  want(h, P, m, E) {
    this.t += h / (m.slow || 1); /* where time runs slowly, his hands do not */ if (m.busy) { if (m.shot && !m.shot.kept) { m.pose(); return { x: 0, y: 0, go: false }; } if (m.button?.ready && m.stay?.t > (m.view ? 1.4 : 0.1)) m.press(); return { x: 0, y: 0, go: false }; }
    if (m.phase !== 'air') return { x: 0, y: E.green > this.late ? 1 : 0, go: m.phase === 'ground' };
    if (this.lazy) { if (this.off > 0) this.off -= h; else if (this.rnd() < this.lazy * h) this.off = 0.6 + this.rnd() * 2; }
    const W = m.skyWay, g = m.goal2, now = { x: 0, y: 0 }, jet = !!P.cfg?.jet;
    if (W && !(this.off > 0)) {
      const says = m.ask?.act === 'left' ? 1 : m.ask?.act === 'right' ? -1 : 0, final = W.on && !!g?.lane, close = !final && g?.c && W.total < (jet ? 900 : 240) && Math.abs(W.aim) < 40, sharp = final || close ? 0.45 : 1;
      // Close by, the child looks at the hoop itself and points the nose at it.
      const u = list(P.up), c = g?.c, see = c && !final && W.total < (jet ? 1500 : 430) ? Math.asin(clamp(dot(cross(courseOf(P), level(c, u)), u), -1, 1)) / D2R : 99, e = final ? W.aim : Math.abs(see) < 32 ? see : close ? W.aim : says ? says * 90 : W.aim, turn = 9.81 * Math.tan(0.7) / Math.max(P.speed, 30) * 57;   // degrees a second when she leans
      now.x = -this.finger(h, this.keys.x, e, this.dead * (Math.abs(see) < 32 ? 0.4 : sharp), 14, 1 / (turn * 0.6), Math.min(12, turn * (this.late + 0.25)));
      // Up and down: to the height of the hoop, or of the arrows, and onto the runway along them.
      const V = Math.max(!jet && P.wind && P.airV || P.speed, 30), climb = V * 0.24, r = final ? W.want - P.alt - (W.climb < -5 ? (jet ? 6 : 3) : 0) : jet ? (close ? g.alt - P.alt : W.climb) : (g?.lead || g?.cruise) && W.total > 900 ? W.want - P.alt : W.total < Math.max(620, P.speed * 14) || W.total > 9e4 || g?.path || g?.air ? (g?.c ? W.rise : W.want - P.alt) : 0, ok = final ? (jet ? 5 : 2) + this.dead * 0.25 : jet ? (close ? 8 : 30) : close ? 2.5 + this.dead * 0.25 : (g?.lead || g?.cruise) && W.total > 900 ? 14 + this.dead * 0.5 : 6 + this.dead * 0.4;
      now.y = this.finger(h, this.keys.y, r, ok, climb * 1.1, 1 / climb, Math.min(jet && !final ? 60 : ok * 0.9, climb * (this.late + (jet && !final ? 1.2 : 0.15))));
      if (m.ask?.now && (m.ask.act === 'up' || m.ask.act === 'down')) now.y = m.ask.act === 'up' ? 1 : -1;
    }
    m.kid?.(P, now, this);   // what a flight's own game asks for
    this.q.push([this.t, now]); while (this.q.length > 1 && this.q[1][0] <= this.t - this.late) this.q.shift();
    const o = this.q[0][1]; return { x: o.x, y: o.y, go: o.go ?? (this.fast && P.fuel > this.keep && !!W && !W.on && Math.abs(W.err) < 6 && W.total > 500) };
  }
}
