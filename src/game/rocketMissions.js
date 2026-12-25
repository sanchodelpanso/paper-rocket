// The rocket and space missions of the journey (4 to 13): what each one is made of. The rules live in the legs
// (game/legs/), the flying in flight.js. Texts are for an 11-year-old: short, and always with the reason why.
import { clampN, m0, tripTime, R, dot, mad } from './flight.js';
import { up, noChute, crossOf, BLANKET } from './legs/up.js';
import { HOOP, OVER, aimOf, twinFor, twinStep } from './legs/side.js';
import { climb, circle, letgo, missing, height, kmh } from './legs/orbit.js';
import { brake, fire, overshoot, ZONE } from './legs/entry.js';
import { meet } from './legs/drift.js';
import { away, caught, photos, rise, homeward, SHOTS } from './legs/moon.js';
import { drop, land, roll } from './legs/land.js';
import { spiral, sunny, pebble, gentle, sunOrbit } from './legs/spiral.js';
import { wander, hop, loiter, again, finish } from './legs/free.js';
import { RM, SITE, moonDir, moonHeight, moonState, ofMoon } from '../sim/moon.js';
import { GM_EARTH, tOfClock, spaceOfWorld } from '../sim/celestial.js';
import { LAUNCH } from '../sim/launchSite.js';
import { AIR } from '../sim/size.js';
import { LOW_ORBIT, SPACE } from '../sim/orbit.js';
import { add, cross, len, mul, unit } from '../sim/vec.js';
import { TALE } from '../story/trips/index.js';
import { heardAt, heardOn, SHIPS } from './legs/hear.js';

export const MORNING = tOfClock(355, 7.3);   // a bright summer morning: the sun stands to the right of the pad, a little behind the camera
const down = k => k.vUp < -2 && k.s.starts > 0 && !k.s.on;
// On a round orbit over the pad, heading east: `ahead` degrees past the pad (space time t).
const inOrbit = (f, t, ahead, h = LOW_ORBIT) => { const u = spaceOfWorld(LAUNCH.dir, t), e = unit(cross([0, 0, 1], u)), a = ahead * Math.PI / 180, r = R + h, v = Math.sqrt(GM_EARTH / r); f.k.orbit(add(mul(u, r * Math.cos(a)), mul(e, r * Math.sin(a))), add(mul(u, -v * Math.sin(a)), mul(e, v * Math.cos(a))), t); };
const wall = 650 * AIR, TOP4 = 800 * AIR, TOP6 = 2000 * AIR, OPEN = 800 * AIR, FREE = 1200 * AIR, WIND = { from: 200 * AIR, to: 420 * AIR, wind: 11 };   // where the jet's engine went out (Mission 3) · the goals of Missions 4 and 6 · Mission 7: where the shells may open, where the lantern goes free, the crosswind

export const FLIGHTS = {
  // ---------- 4 · Ignition: Ingrid's camera ----------
  m4: {
    id: 'm4', title: 'Ignition', set: 'sky', radio: 'ingrid', legs: [up], start: f => f.onPad(MORNING), wind: h => -3 * clampN((TOP4 - h) / (200 * AIR), 0, 1),
    up: {
      pace: 1, cross: true, clouds: [{ x: -26, h: 470, r: 50 }, { x: 134, h: 800, r: 50 }, { x: -6, h: 1120, r: 50 }], marks: [{ h: wall, label: 'The jet gave up here', dim: true }, { h: TOP4, label: 'Goal' }],
      way: p => p.h < 400 ? [44, 470] : p.h < 730 ? [58, 800] : p.h < 1050 ? [76, 1120] : [p.x, p.h + 100],
      paceOf: f => down(f.k) && !f.k.s.chute && f.m.top >= TOP4 ? f.k.agl < 330 ? 0.4 : f.k.agl > 480 ? 2.6 : 0 : 0,   // time to watch the cross
      shot(f, G) { const k = f.k, c = k.s.chute; if (k.s.landed || k.vUp > -8 && !c || k.s.clamp || k.agl < 45) return null; return c ? { az: 14, el: 42, d: 46, up: 0, ahead: -6, fov: 56, tau: 1.8 } : { az: 0, el: 76, d: 40, up: -8, ahead: -7, fov: 56, tau: 1.5 }; },   // from above: the rocket, and the cross on the ground under it
      note(f) {
        const k = f.k, s = k.s, p = f.local; if (s.landed) return 'Down in one piece!'; if (s.clamp) return s.on ? 'Fire!' : 'Three storm clouds hang over the pad. Light the motor, then slip past them with {left} and {right}.';
        if (s.chute) return s.chute.torn ? '!The parachute is in ribbons!' : 'Now the wind steers. It carries you all the way down.';
        if (k.vUp < -1) { if (f.m.top < TOP4) return ''; if (k.speed > 48 || k.agl > 420) return 'The cross shows where you come down if the parachute opens <b>now</b>. The higher, the farther the wind takes you!'; const c = crossOf(f); return k.agl < 120 ? '!Now! <b>Open it</b>, before the ground arrives!' : c.on ? '!The cross is on the blanket: <b>parachute!</b>' : c.x < BLANKET.x ? '!Wait… wait until the cross has reached the blanket.' : '!It slides past the blanket. <b>Open it!</b>'; }
        if (s.on) return p.h < 340 ? '!No off-switch now: it burns to the end. The first cloud is coming!' : p.h < 680 ? '!Faster and faster. The next cloud hangs on the right!' : '!Straighten up, then slip past the last one.';
        return k.alt > wall ? 'Burnt out, and still climbing, like a thrown ball.' : 'Burnt out! It coasts on like a thrown ball.';
      },
      finish(f) { if (down(f.k) && f.m.top < TOP4 && f.k.vUp < -3) { f.lose('ALMOST', `The top was ${m0(f.m.top)} m, my camera wants to go to ${m0(TOP4)} m. Every lean costs height, so lean only as much as you need.`, 0.4); return true; } },
      score(f) { const p = f.local, off = Math.hypot(p.x - BLANKET.x, p.z - BLANKET.z), on = off <= BLANKET.r + 1.5; f.win({ clean: !f.m.hits, ace: on }, { tell: on ? 'g4blanket' : 'g4down', papers: { id: 'rocket', tell: 'seal' }, best: m0(f.m.top) + ' m', stats: [['Highest point', m0(f.m.top) + ' m'], ['Fastest', m0(f.m.vMax * 3.6) + ' km/h'], ['Clouds touched', f.m.hits || 'none'], ['From the middle of the blanket', m0(off) + ' m']] }); },
    },
  },
  // ---------- 5 · Max Q: a hoop at the edge of space ----------
  m5: {
    id: 'm5', title: 'Max Q', set: 'sky', legs: [up], start: f => f.onPad(MORNING), wind: h => h < 700 * AIR ? -5 : 0,
    up: {
      pace: 0.85, push: true, hoop: HOOP, marks: [{ h: SPACE, label: 'The edge of space', dim: true }],
      cut: f => aimOf(f).ok, way: p => [p.x + 4, p.h + 100],
      paceOf(f) { const k = f.k; if (k.s.clamp || k.s.landed) return 0; if (k.vUp > 0 && !f.m.hoop) return k.s.starts ? 0.85 : 0; if (k.vUp > 0) return 1.4; return k.s.chute ? k.agl > 40 ? 6 : 2 : k.agl > 420 ? 2.2 * AIR : 1; },   // the parachute was the game of Mission 4
      shot(f, G) { const k = f.k; if (f.m.hoop || k.vUp < 4 || k.alt < 430 * AIR || k.s.clamp) return null; const near = clampN((k.alt - 430 * AIR) / (200 * AIR), 0, 1); return { az: 8, el: 3 - 69 * near, d: 34, up: 3 + 3 * near, ahead: 2, fov: 52 + 8 * near, tau: 1.6 }; },   // from below: the dashed path leads up to the hoop
      // Through the hoop? Measured at the moment the rocket reaches its height.
      side(f) { const m = f.m, p = f.local; if (!m.hoop && m.h0 !== undefined && m.h0 < HOOP.h && p.h >= HOOP.h) { m.miss = Math.hypot(p.x - HOOP.x, p.z - HOOP.z); m.hoop = m.miss < HOOP.r ? 'hit' : 'miss'; if (m.hoop === 'hit') { f.emit('cheer', 'Through!'); f.tell('h5through'); } } else if (!m.hoop && m.h0 > p.h + 0.01 && m.top > SPACE && p.h > SPACE - 10) m.hoop = 'miss'; m.h0 = p.h; },
      event(f, type) { if (type === 'cutoff') { f.m.coast = true; f.throttle = 0.35; } },   // from now on gentle pushes, to aim with
      action(f) { const k = f.k; if (f.m.coast && !k.s.on && !f.m.hoop && k.vUp > 0 && k.stageProp > 0) { const a = aimOf(f); return { id: 'relight', label: 'Short push', sub: a.ok ? 'not needed now' : a.low ? 'a little higher' : a.dx > 0 ? 'lean right first' : 'lean left first', hot: !a.ok && !a.high, run: () => k.ignite() }; } if (f.m.hoop && !k.s.on && k.vUp > 0) return { id: 'none', label: 'Coasting', off: true }; return null; },
      note(f) {
        const k = f.k, s = k.s, over = k.q / s.qMax; if (s.landed) return 'Down in one piece!'; if (s.clamp) return s.on ? 'Fire!' : 'This engine has a throttle: {more} and {less}. The dashed line on the chart shows how far you would coast.';
        if (s.chute) return s.chute.torn ? '!The parachute is in ribbons!' : 'Gently down.'; if (k.vUp < -1) return k.alt > 500 ? 'Down again! The little ribbon keeps the nose up.' : k.speed > 48 ? 'Wait for the green part of the speed needle.' : 'Below 300 m, open the parachute.';
        if (s.on && over > 0.98) return '!Too much! The skin is buckling. Throttle down with {less}!'; if (s.on && over > 0.72) return '!Here the air pushes hardest. Ease off with {less}.'; if (f.m.hoop) return f.m.hoop === 'hit' ? 'Right through the middle of nowhere!' : 'Missed the hoop, but you are at the edge of space!';
        const a = aimOf(f); if (s.on) { if (a.ok) return '!The dashed line leads through the hoop. <b>Engine off!</b>'; if (a.high) return '!That is plenty. <b>Engine off!</b>'; if (a.near) return a.dx > 0 ? '!High enough, but the hoop hangs farther right. Lean with {right}!' : '!High enough, but the hoop hangs farther left. Lean with {left}!'; if (k.alt > 420 * AIR && over < 0.6 && f.throttle < 0.9) return 'The air is thinner now and pushes less. Full throttle again: {more}!'; return k.alt < 120 ? 'Lift-off! The faster you fly, the harder the air pushes back.' : a.dx > 50 ? 'Lean a little with {right}, so that the dashed line bends toward the hoop.' : 'The dashed line grows. It has to reach the hoop.'; }
        return a.ok ? 'Nothing pushes, and still she climbs. The line leads through the hoop. <b>Just wait!</b>' : a.low ? '!The line ends too low. One <b>short push</b>!' : a.high ? 'Too high now! There is hardly any air left to slow you down.' : a.dx > 0 ? '!Only a push can bend the line. Lean {right}, then a <b>short push</b>.' : '!Only a push can bend the line. Lean {left}, then a <b>short push</b>.';
      },
      finish(f) { if (down(f.k) && f.m.top < SPACE && f.k.vUp < -3) { f.lose('RAN OUT OF PUSH', f.k.stageProp > 20 ? `The engine stopped too early: the top was ${m0(f.m.top)} m. Let the dashed line reach ${m0(SPACE)} m first.` : `The top was ${m0(f.m.top)} m. Flying slowly for too long burns fuel just to hold the rocket up. Ease off only while the needle is in the red.`, 0.4); return true; } },
      score(f) { const t = f.m.top, h = Math.round(f.k.s.hull * 100), hit = f.m.hoop === 'hit'; f.win({ clean: h >= 90, ace: hit && t <= HOOP.h + OVER + 30 }, { tell: hit ? null : 'h5near', best: m0(t) + ' m', stats: [['Highest point', m0(t) + ' m'], ['Golden hoop', hit ? `${m0(f.m.miss)} m from the middle` : 'missed'], ['Hull', h + '%'], ['Strongest push of air', (f.k.s.maxQ / 1000).toFixed(1) + ' kPa']] }); },
      auto(f) {
        const k = f.k, x = k.q / k.s.qMax, a = aimOf(f); f.throttle = x > 0.8 ? 0.45 : x > 0.7 ? 0.62 : f.m.coast ? 0.35 : 1; if (k.vUp < 5 || f.m.hoop) { f.ctl.tilt = 0; return; }
        const want = clampN(a.dx * (k.s.on && k.alt < 600 * AIR ? 0.1 : 0.5), -12, 60) * (k.alt > 60 ? 1 : 0), e = want - k.s.hold; f.ctl.tilt = Math.abs(e) > 1.5 ? Math.sign(e) : 0; if (k.s.on ? a.ok || a.high || (!f.m.coast && f.path?.apex > HOOP.h + 25) : f.m.coast && !a.ok && !a.high && Math.abs(e) < 6 && f.action?.id === 'relight') f.act();
      },
    },
  },
  // ---------- 6 · Staging: a race with Ingrid, who throws nothing away ----------
  m6: {
    id: 'm6', title: 'Staging', set: 'sky', legs: [up], start: f => f.onPad(MORNING),
    up: {
      pace: 0.85, push: true, twin: true, marks: [{ h: SPACE, label: 'The edge of space', dim: true }, { h: TOP6, label: 'Goal' }], way: p => [p.x + 3, p.h + 100],
      enter(f) { f.twin = twinFor(f); f.m.gap = 0; }, paceOf: f => f.m.staged && f.m.top > 1500 * AIR && !f.k.s.on ? 3.4 : 0, side(f, h) { twinStep(f, h); }, event(f, type) { if (type === 'stage') f.m.staged = true; },
      shot(f, G) { const k = f.k, g = f.m.gap; if (!f.twin || k.s.landed) return null; if (k.s.clamp) return { az: 16 + Math.sin(G.real * 0.16) * 5, el: 3, d: 40, up: 3, ahead: 9, fov: 50, tau: 2.2 }; if (!f.m.staged) return { az: 6, el: 4, d: 46, up: 0, ahead: 9, fov: 50, tau: 1.7 }; return g > 95 ? null : { az: 10, el: 12, d: 46 + Math.max(0, g) * 0.95, up: -g * 0.45, ahead: 9, fov: 50, tau: 1.5 }; },   // the two of them in one picture, as long as that works
      note(f) {
        const k = f.k, s = k.s, two = k.low.length < s.parts.length, x = k.stageProp / (k.stageCap || 1); if (s.clamp) return s.on ? 'Fire!' : 'Two rockets in one! When stage 1 runs dry, drop it with {act}, at once.';
        if (two && f.m.dryAt) return '!Stage 1 is empty! Now it is only weight. <b>Drop it!</b>'; if (two && x < 0.25) return '!Get ready: stage 1 is nearly empty. Finger on {act}…'; if (k.q > s.qMax * 0.8 && s.on) return '!The air pushes hard. Ease off with {less}.';
        if (two) return 'Same engine, same fuel, same speed. Watch the tank of stage 1 on the card.'; if (!s.on && !s.starts) return 'There it goes, tumbling home. Stage 2 lights by itself.'; if (s.on) return f.m.gap < 0 ? 'Lighter by half! Ingrid is ahead, but watch your speed grow.' : 'The same engine, but half the weight. There she goes, far behind!'; return 'All fuel used. And look how high it still climbs!';
      },
      finish(f, h) {
        const k = f.k, s = k.s, t = f.m.top; if (k.low.length < s.parts.length && f.m.dryAt && (k.vUp < -1 || s.t - f.m.dryAt > 14)) { f.lose('DEAD WEIGHT', 'Now you are flying like me, with an empty stage on your back! It is only weight. Drop it the moment it runs dry.', 0.4); return true; }
        const idle = !s.starts && !k.canPush; if (s.on || k.vUp > 0.5 || (!s.starts && !idle) || k.low.length < s.parts.length) return false; if (t < TOP6) { f.lose('ALMOST', `The top was ${m0(t)} m, the goal is ${m0(TOP6)} m. ${idle ? 'Nothing pushed after stage 1 fell away. Stage 2 needs an engine with a tank of its own.' : 'Keep the engines at full power whenever the air allows it.'}`, 0.4); return true; }
        if (noChute(k)) { f.lose('LAWN DART', `The top was ${m0(t)} m! But what goes up comes down, and there is no parachute on board. It will come back like a dart.`, 1.6); return true; } const late = f.m.late, her = f.twin ? f.twin.s.apex : 0;   // no first stage to drop: it counts as done, no more
        f.win({ clean: late <= 2, ace: late <= 0.5 }, { tell: 'g6lost', best: m0(t) + ' m', stats: [['Your highest point', m0(t) + ' m'], ['Ingrid’s highest point', m0(her) + ' m'], late === undefined ? ['Stages', 'only one. With two it flies higher!'] : ['Dropped stage 1 after', late.toFixed(2) + ' s'], ['Weight at the start and now', `${m0(f.m.m0)} → ${m0(k.W.m)} kg`]] }); return true;
      },
      auto(f) { const k = f.k; f.throttle = k.q > k.s.qMax * 0.85 ? 0.5 : 1; },
    },
  },
  // ---------- 7 · Fairing: a lantern of window glass, and how long it can hear ----------
  m7: {
    id: 'm7', title: 'Fairing', cargo: 'glasssat', legs: [up], start: f => f.onPad(MORNING), wind: h => h > WIND.from - 20 && h < WIND.to + 10 ? WIND.wind : 0,   // at 13 even a push 0.3 s late lost the rocket; at 11 half a second is enough, and who does nothing still loses
    up: {
      band: WIND,
      pace: 0.85, push: true, g: 4, marks: [{ h: WIND.from, to: WIND.to - 20 * AIR, label: 'Crosswind', wind: true }, { h: OPEN, to: OPEN + 100 * AIR, label: 'Open the shells' }, { h: FREE, label: 'Let the lantern go' }], way: p => [p.x, p.h + 100],
      paceOf: f => f.m.freeT ? 3.4 : 0,
      shot(f) { return f.m.freeT && f.k.s.t - f.m.freeT > 2.4 ? { az: 48, el: f.k.vUp < -30 ? 14 : 6, d: 12, up: 0.3, ahead: 0, mix: 1, fov: 46, tau: 2 } : null; },
      // The lantern flies on by itself (sim/rocket.js: debris) and falls. How many of the 200 ships and planes of the world it hears depends only on its height: behind the curve of the Earth it hears nobody. Where the air is thick again, the glass breaks.
      side(f) { const m = f.m, d = m.freeT && !m.gone && f.k.debris.find(d => d.kind === 'payload'); if (!d) return; const h = len(d.r) - R, n = heardAt(h); m.lampTop = Math.max(m.lampTop || 0, h); m.heard = Math.max(m.heard || 0, n); if (n !== m.voices) { if (m.voices !== undefined) f.emit('voice', n); m.voices = n; } if (h < m.lampTop - 40 && h < 760 * AIR) { d.stop = true; m.voices = 0; m.gone = f.k.s.t; f.emit('smash'); } },
      flip: ['WEATHERVANE', 'The crosswind turned the rocket like a weathervane. Tap against the wind the moment the nose starts to swing.'],
      note(f) {
        const k = f.k, s = k.s, a = k.alt, two = k.low.length < s.parts.length; if (s.clamp) return s.on ? 'Fire!' : 'The lantern on top is made of glass. The shells carry it through the thick air.';
        if (f.m.gone) return 'Silence.'; if (f.m.freeT) return `Maya hears <b>${f.m.voices ?? 0} voices</b>. ${a > SPACE && k.vUp > -30 ? 'The higher the lantern, the farther it can hear!' : 'It is falling, and one voice after the other sinks behind the curve of the Earth.'}`;
        if (k.has('glasssat') && s.on && k.gE > 3.6) return '!Too much push for the glass! Ease off with {less}, and stay under 4 g.'; if (two && f.m.dryAt) return '!Stage 1 is empty. <b>Drop it!</b>';
        if (a > WIND.from - 5 && a < WIND.to && k.vUp > 0) return k.tilt > 3 ? '!The wind swings the nose to the right! Push back with {left}.' : k.tilt < -4 ? '!A bit too far. Back up with {right}!' : '!Crosswind! Small taps on {left} hold her straight.'; if (!two && a > 60 * AIR && a < WIND.from && k.vUp > 0) return '!Wind ahead! See which way the orange ribbons blow, and get ready.';
        if (two) return k.q > s.qMax * 0.8 ? '!The air pushes hard. Ease off with {less}.' : `Steady… the wind starts at ${m0(WIND.from)} m.`; if (k.has('fairing')) return a < OPEN ? 'Wait with the shells, until the air is thin.' : '!Thin air at last. <b>Open the shells!</b>';
        if (k.has('glasssat')) return a < FREE ? `Beautiful! Now carry it up to ${m0(FREE)} m.` : '!High enough. <b>Let it go!</b>'; return '';
      },
      action(f) { const k = f.k, a = k.alt; if (!k.s.starts && k.canPush) return null; if (k.has('fairing')) return { id: 'shells', label: 'Open the shells', sub: a < OPEN ? 'the air is still thick!' : 'now', hot: a >= OPEN, run: () => { f.m.shellsAt = k.alt; k.openFairing(); } }; if (k.has('glasssat') && (a > SPACE || k.vUp < 0)) return { id: 'go', label: 'Let it go', sub: a < FREE ? `wait for ${m0(FREE)} m` : 'now', hot: a >= FREE, off: a < FREE, why: `Not yet! Carry it above ${m0(FREE)} m first.`, run: () => { f.m.freeAt = k.alt; k.release('glasssat'); } }; return null; },
      event(f, type) { if (type === 'stage') f.m.staged = true; if (type === 'payload') f.m.freeT = f.k.s.t; },
      finish(f, h) {
        const k = f.k, s = k.s, a = k.alt; const gust = a > WIND.from && a < WIND.to - 20 * AIR && k.vUp > 0; if (gust && !k.gust) f.emit('gust'); k.gust = gust; if (k.gust) s.hold += (11 + 7 * Math.sin(s.t * 2.1)) * h;   // a gust is stronger than the helper: here you have to hold the nose yourself
        if (k.vUp > 0 && a < OPEN && Math.abs(k.tilt) > 52 && s.starts) { f.lose(...this.flip, 1.4); return true; } if (f.m.freeT) { if (f.m.gone && s.t - f.m.gone > 0.7) f.win({ clean: s.maxG <= 4.0, ace: f.m.shellsAt >= OPEN && f.m.shellsAt <= OPEN + 100 * AIR }, { tell: 'mygone', best: m0(f.m.freeAt) + ' m', stats: [['Shells opened at', m0(f.m.shellsAt) + ' m'], ['Lantern released at', m0(f.m.freeAt) + ' m'], ['Maya heard', `${f.m.heard} voices, for ${m0(f.m.gone - f.m.freeT)} s`], ['Strongest push', s.maxG.toFixed(1) + ' g']] }); return true; }
        const none = !f.m.freeT && missing(f), idle = !s.starts && !k.canPush; if (none && (a > FREE || k.vUp < -1) && !s.on) { f.lose('EMPTY HANDED', `Up to ${m0(f.m.top)} m, with nothing on board! ${none}`, 0.4); return true; }
        if (k.vUp < -1 && !s.on) { if (k.low.length < s.parts.length) f.lose('DEAD WEIGHT', 'The empty stage 1 is still hanging on. Drop it the moment it runs dry.', 0.4); else if (idle && a < FREE - 5) f.lose('ALMOST', `The top was ${m0(f.m.top)} m. Nothing pushed after stage 1 fell away. Stage 2 needs an engine with a tank of its own.`, 0.4); else if (a < FREE - 5) f.lose('ALMOST', f.m.top < FREE ? `The top was ${m0(f.m.top)} m. The lantern needs ${m0(FREE)} m. Fly straight, and use full power whenever you can.` : 'It is falling again, and the lantern is still on board. Let it go near the top.', 0.4); return this && f.over === 'fail'; }
      },
      auto(f) { const k = f.k, s = k.s, a = k.alt; f.throttle = k.gE > 3.4 ? 0.55 : k.q > s.qMax * 0.8 ? 0.5 : 1; const x = f.action; if (x && x.hot && (x.id === 'shells' && a > OPEN + 15 || x.id === 'go')) f.act(); },
    },
  },
  // ---------- 8 · Orbit ----------
  m8: {
    id: 'm8', title: 'Orbit', cargo: 'glasssat', radio: 'maya', chart: 'orbit', bearing: 90, legs: [climb, circle, letgo], start: f => f.onPad(MORNING),
    climb: { G: { top: 75, soft: 200 * AIR, kick: 40 }, H: LOW_ORBIT, pace: 0.85, first: 'Straight up means straight back down. Speed <b>sideways</b> is what counts: follow the gold star on the dial.' },
    score(f) { const q = f.m.ring, d = q.high - q.low; f.win({ clean: q.stage >= 0.35, ace: d <= 120 }, { wait: 10.5, shout: 'In orbit!', tell: 'my8end', papers: { id: 'orbit', tell: 'my8stamp' }, best: `${m0(q.low)} × ${m0(q.high)} m`, stats: [['Low and high side', `${m0(q.low)} and ${m0(q.high)} m`], ['Heard in one lap', `${heardOn(q.low, 1)} of ${SHIPS} ships and planes`], ['Fuel left', Math.round(q.stage * 100) + '%'], ['One lap round the world', `${Math.floor(q.T / 60)} min ${m0(q.T % 60)} s`]] }); },
  },
  // ---------- 9 · Rendezvous ----------
  m9: { id: 'm9', title: 'Rendezvous', ship: 'Your ship', radio: 'arthur', chart: 'orbit', bearing: 90, vehicle: ['service', 'capsule'], set: 'drift', legs: [meet], start: f => inOrbit(f, tOfClock(355, 10.6), -54),
    keys: '[Space] Hold to push · [A/D] Turn the nose · [E] Turn round · Drag to look around · [M] Big map · [P] Pause' },
  // ---------- 10 · Re-entry ----------
  m10: {
    id: 'm10', title: 'Re-entry', ship: 'Your ship', set: 'boats', chart: 'orbit', bearing: 90, vehicle: ['service', 'capsule'], legs: [brake, fire], tune: { heat: 2.1, glow: 2.1 }, wait: 49, start: f => inOrbit(f, tOfClock(355, 5.9), -205),
    home(f) { const s = f.k.s, o = overshoot(f, f.k.wdir), d = o ? o.d : 1e9; f.win({ clean: f.m.hot <= 0.7, ace: d <= ZONE && s.landed === 'sea' }, { shout: s.landed === 'sea' ? 'Splashdown!' : 'Home!', tell: s.landed !== 'sea' ? null : d <= ZONE ? 'ni10ring' : 'ni10row', best: `${m0(d)} m from the middle`, stats: [['Hottest', Math.round(f.m.hot * 100) + '%'], ['Strongest push', s.maxG.toFixed(1) + ' g'], ['From the middle of the ring', m0(d) + ' m'], ['Touched down at', m0(s.touch.down * 3.6) + ' km/h']] }); },
  },
  // ---------- 11 · Around the Moon ----------
  m11: {
    id: 'm11', title: 'Around the Moon', cargo: 'capsule', chart: 'orbit', bearing: 85, set: 'moon', legs: [climb, circle, away, caught, photos, rise, homeward, fire], spots: SHOTS, tune: { heat: 0.9, glow: 1.6, holds: 1 }, start: f => f.onPad(121385),
    climb: { G: { top: 75, soft: 320 * AIR, kick: 40 }, H: LOW_ORBIT, pace: 0.85, first: 'Three stages and two boosters, just to throw one small capsule to the Moon. Up first, and follow the star!' },
    moon: { over: unit(SHOTS.map(p => p.d).reduce(add)), side: 1, low: 350 },
    home(f) { const s = f.k.s, m = f.m, n = SHOTS.filter(p => m.shots[p.id] !== undefined).length, t = s.t - m.lift, h = t / 60; f.win({ clean: n === 3, ace: m.fuelLeft >= 0.1 }, { shout: 'Home again!', tell: 'jn11end', papers: { id: 'far', tell: 'jn11stamp' }, best: `${n} picture${n > 1 ? 's' : ''}, ${Math.round(m.fuelLeft * 100)}% fuel`, stats: [['Pictures of the far side', `${n} of 3`], ['Fuel left', Math.round(m.fuelLeft * 100) + '%'], ['Farthest from home', (m.far / 1000).toFixed(0) + ' km'], ['Nobody could hear you for', m.aloneT ? tripTime(Math.max(1, m.aloneT / 60)) : tripTime(h)]] }); },
  },
  // ---------- 12 · Moon landing ----------
  m12: {
    id: 'm12', title: 'Moon Landing', cargo: 'lander', chart: 'orbit', bearing: 95, set: 'moon', site: true, legs: [climb, circle, away, caught, drop, land, roll], tune: { holds: 1 }, start: f => f.onPad(71096),
    climb: { G: { top: 92, soft: 200 * AIR, kick: 40 }, H: LOW_ORBIT, pace: 0.85, first: 'Under the shells waits a lander with four folded legs. Up first, and follow the star!' },
    moon: { over: moonDir(SITE.lat, SITE.lon), side: -1, low: 330, hold: 800 },
    home(f) { const t = f.m.touch, fuel = Math.round(t.fuel * 100); f.win({ clean: t.fuel >= 0.35, ace: t.off <= SITE.inner }, { shout: 'You landed on the Moon!', wait: 3.2, tell: 'mu12see', papers: { id: 'moon', tell: 'mu12stamp' }, best: `${t.off.toFixed(1)} m from the middle, ${fuel}% fuel`, stats: [['Touchdown', `${t.down.toFixed(1)} m/s`], ['From the middle', `${t.off.toFixed(1)} m`], ['Fuel left', `${fuel}%`]] }); },
  },
  // ---------- 13 · Ion spiral ----------
  m13: {
    id: 'm13', title: 'Ion Spiral', ship: 'Your probe', chart: 'orbit', bearing: 90, vehicle: ['probe'], set: 'pebble', radio: 'alma', legs: [spiral, sunny, pebble, gentle], start(f) { sunOrbit(f, tOfClock(355, 12), -40); f.m.t0 = f.k.s.t; },
    keys: '[Space] Do it · [E] Look closer, turn round · [A/D] The little jets · Drag to look around · [M] Big map · [I] Why? · [P] Pause',
  },
  // ---------- After the last mission: free flight, without goals or stamps ----------
  own: {
    id: 'own', title: 'Your rocket', free: true, chart: 'orbit', bearing: 90, set: 'moon', legs: [wander], start: f => f.onPad(MORNING), home: f => wander.home(f), pick: ids => trips(ids),
    stats(f) {
      const m = f.m, top = Math.max(m.top, m.far || 0), n = SHOTS.filter(p => m.shots[p.id] !== undefined).length, out = [['Highest point', height(top), 'high', top, height], ['Fastest', kmh(m.vMax || 0), 'fast', m.vMax || 0, kmh]];
      if (m.lands) out.push(['Landing on the Moon', soft(m.soft), 'soft', m.soft, soft, 1]); else if (m.lap) out.push(['Laps round the world', String(m.lap), 'laps', m.lap, String]); if (n) out.push(['Pictures of the far side', `${n} of 3`]); if (!m.lands && m.down) out.push(['Touched down at', kmh(m.down.v)]); return out.slice(0, 4);
    },
  },
  lander: {
    id: 'lander', title: 'Lander', ship: 'Your lander', free: true, chart: 'orbit', bearing: 95, set: 'moon', site: true, vehicle: ['fairing_base', 'lander'], legs: [hop, roll], start: nearRing,
    keys: '[A/D] Lean left / right · [W/S] Throttle · [Space] Legs, take off · [E] Turn, rover out · Drag to look around · [P] Pause, finish',
    home(f) { const m = f.m, n = m.lands; finish(f, n > 1 ? 'Hop by hop over another world. Here you weigh six times less, so a small push goes a long way.' : 'One landing, soft as snow. And from here you could take off again, any time you like.', n ? 'Well landed!' : 'What a flight!'); },
    stats: f => { const m = f.m; return [['Landings', String(m.lands), 'lands', m.lands, String], ...(m.lands ? [['Softest landing', soft(m.soft), 'soft', m.soft, soft, 1], ['Closest to the ring’s middle', near(m.close), 'close', m.close, near, 1]] : []), ...(m.hop > 5 ? [['Longest hop', height(m.hop), 'hop', m.hop, height]] : [])]; },
  },
  probe: {
    id: 'probe', title: 'Probe', ship: 'Your probe', free: true, chart: 'orbit', bearing: 90, set: 'pebble', vehicle: ['probe'], legs: [loiter, again], start: f => loiter.begin(f, tOfClock(355, 12)),
    keys: '[Space] Hold to push · [A/D] Turn the nose · [E] Take a sample · [,] [.] Slower, faster time · Drag to look around · [P] Pause, finish',
    home(f) { const m = f.m; finish(f, m.round ? 'All the way round, with nothing but small pushes. Pebble pulls so little that it never bent your path.' : m.took ? 'A pocketful of Pebble! Real probes brought home less than that from an asteroid.' : 'You and Pebble sail on together, round and round the Earth.', m.took || m.round ? 'Well flown!' : 'What a flight!'); },
    stats: f => { const m = f.m, x = f.drift.fuel; return [['Samples on board', String(m.took), 'took', m.took, String], ['Laps round Pebble', String(m.round), 'round', m.round, String], ['Closest pass', near(Math.max(0, m.near ?? 0)), 'near', Math.max(0, m.near ?? 0), near, 1], ['Fuel for the jets', Math.round(x * 100) + '%']]; },
  },
};

for (const id in TALE) if (FLIGHTS[id]) FLIGHTS[id].tale = TALE[id];   // what is said on the way (story/trips)

const soft = v => `${(v ?? 0).toFixed(1)} m/s`, near = v => `${(v ?? 0).toFixed(1)} m`;
// Where a rocket of your own can go depends on what stands on top: with a capsule or a lander the Moon legs of Missions 11 and 12 follow.
function trips(ids) {
  if (ids.includes('lander')) return { bearing: 95, site: true, tune: { holds: 1, heat: 2.1, glow: 2.1 }, start: f => f.onPad(71096), moon: FLIGHTS.m12.moon, legs: [wander, away, caught, drop, hop, roll, ...(ids.includes('capsule') ? [fire, brake, fire] : [])] };
  if (ids.includes('capsule')) return { bearing: 85, spots: SHOTS, tune: { holds: 1, heat: 2.1, glow: 2.1 }, start: f => f.onPad(121385), moon: FLIGHTS.m11.moon, legs: [wander, away, caught, photos, rise, homeward, fire, brake, fire] };
  return {};
}
// The lander where the last mission handed it over: a little before the gold ring, about 230 m up, sinking gently.
function nearRing(f) {
  const t = 72062 /* the sun 17° up and rising, as when Mission 12 lands */, M = moonState(t), S = moonDir(SITE.lat, SITE.lon), w = [0.3435, 0.46, 0.8188], a = unit(mad(w, S, -dot(w, S))), d = unit(mad(S, a, -(34 + Math.random() * 24) / RM)), ahead = unit(mad(a, d, -dot(a, d))), k = f.k, u = ofMoon(M, d), fw = ofMoon(M, ahead), rel = mul(u, RM + moonHeight(d) + 226 + k.W.cm);
  k.orbit(add(M.p, rel), add(add(M.v, cross(M.w, rel)), add(mul(fw, 5), mul(u, -7.5))), t); const s = k.s; s.n = unit(cross(u, fw)); s.mode = 'tilt'; s.hold = 0; s.q = k.want(u); k.derive();
}
// A definition as this stack flies it.
export const flightFor = (id, ids = []) => { const d = FLIGHTS[id]; return d?.pick ? { ...d, ...d.pick(ids.map(x => x.id || x)) } : d; };
