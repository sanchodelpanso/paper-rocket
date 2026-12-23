// The rocket and space missions of the journey (4 to 13): what each one is made of. The rules live in the legs
// (game/legs/), the flying in flight.js. Texts are for an 11-year-old: short, and always with the reason why.
import { clampN, m0, tripTime, R, dot, mad } from './flight.js';
import { up, noChute } from './legs/up.js';
import { climb, circle, letgo, missing, height, kmh } from './legs/orbit.js';
import { brake, fire, overshoot, ZONE } from './legs/entry.js';
import { meet } from './legs/drift.js';
import { away, caught, photos, rise, homeward, SHOTS } from './legs/moon.js';
import { drop, land, roll } from './legs/land.js';
import { spiral, sunny, pebble, sample, sunOrbit } from './legs/spiral.js';
import { wander, hop, loiter, again, finish } from './legs/free.js';
import { RM, SITE, moonDir, moonHeight, moonState, ofMoon } from '../sim/moon.js';
import { GM_EARTH, tOfClock, spaceOfWorld } from '../sim/celestial.js';
import { LAUNCH } from '../sim/launchSite.js';
import { add, cross, mul, unit } from '../sim/vec.js';

export const MORNING = tOfClock(355, 7.3);   // a bright summer morning: the sun stands to the right of the pad, a little behind the camera
const down = k => k.vUp < -2 && k.s.starts > 0 && !k.s.on;
// On a round orbit over the pad, heading east: `ahead` degrees past the pad (space time t).
const inOrbit = (f, t, ahead, h = 1500) => { const u = spaceOfWorld(LAUNCH.dir, t), e = unit(cross([0, 0, 1], u)), a = ahead * Math.PI / 180, r = R + h, v = Math.sqrt(GM_EARTH / r); f.k.orbit(add(mul(u, r * Math.cos(a)), mul(e, r * Math.sin(a))), add(mul(u, -v * Math.sin(a)), mul(e, v * Math.cos(a))), t); };
const wall = 650;   // where the jet's engine went out (Mission 3)

export const FLIGHTS = {
  // ---------- 4 · Ignition ----------
  m4: {
    id: 'm4', title: 'Ignition', legs: [up], start: f => f.onPad(MORNING), wind: h => h < 600 ? -3 : h < 800 ? -3 * (800 - h) / 200 : 0,
    up: {
      pace: 0.7, clouds: [{ x: -16, h: 235, r: 34 }, { x: 96, h: 400, r: 34 }, { x: 2, h: 560, r: 34 }], marks: [{ h: wall, label: 'The jet gave up here', dim: true }, { h: 800, label: 'Goal' }],
      way: p => p.h < 190 ? [34, 235] : p.h < 355 ? [46, 400] : p.h < 520 ? [66, 560] : [p.x, p.h + 100],
      note(f) {
        const k = f.k, s = k.s, p = f.local; if (s.landed) return 'Down in one piece!'; if (s.clamp) return s.on ? 'Fire!' : 'Three storm clouds hang over the pad. Light the motor, then lean with {left} and {right} to slip past them.';
        if (s.chute) return s.chute.torn ? 'The parachute is in ribbons!' : 'Gently down. The wind carries you back toward the pad: the longer you hang, the further it takes you.';
        if (k.vUp < -1) return k.speed > 48 ? 'Falling fast! Wait for the green part of the speed needle before you open the parachute.' : 'The little ribbon holds the speed down. Below 300 m, open the parachute.';
        if (s.on) return p.h < 170 ? 'Up it goes! No off-switch now: solid fuel burns to the end. The first cloud is coming.' : p.h < 330 ? 'Faster and faster. The air grips the fins, so the nose turns more slowly.' : 'Straighten up, then slip past the last one.';
        return k.alt > wall ? 'Burnt out, and still climbing: it coasts like a thrown ball. Up here a jet has no air to burn. We brought our own.' : 'Burnt out! It coasts on like a thrown ball.';
      },
      finish(f) { if (down(f.k) && f.m.top < 800 && f.k.vUp < -3) { f.lose('ALMOST', `The top was ${m0(f.m.top)} m, the goal is 800 m. Every lean costs height, so lean only as much as you need.`, 0.4); return true; } },
      score(f) { const d = f.local.d; f.win({ clean: !f.m.hits, ace: d <= 150 }, { best: m0(f.m.top) + ' m', stats: [['Highest point', m0(f.m.top) + ' m'], ['Fastest', m0(f.m.vMax * 3.6) + ' km/h'], ['Clouds touched', f.m.hits || 'none'], ['Distance from the pad', m0(d) + ' m']] }); },
    },
  },
  // ---------- 5 · Max Q ----------
  m5: {
    id: 'm5', title: 'Max Q', legs: [up], start: f => f.onPad(MORNING), wind: h => h < 700 ? -5 : 0,
    up: {
      pace: 0.6, push: true, marks: [{ h: 1000, label: 'The edge of space', to: 1150 }],
      cut: f => f.path && f.path.apex > 1030, way: p => [p.x + 4, p.h + 100],
      note(f) {
        const k = f.k, s = k.s, over = k.q / s.qMax; if (s.landed) return 'Down in one piece!'; if (s.clamp) return s.on ? 'Fire!' : 'This engine has a throttle: {more} and {less}. Watch the air push: the skin can only take so much.';
        if (s.chute) return s.chute.torn ? 'The parachute is in ribbons!' : 'Gently down.'; if (k.vUp < -1) return k.speed > 48 ? 'Wait for the green part of the speed needle.' : 'Below 300 m, open the parachute.';
        if (s.on && over > 0.98) return 'Too much! The skin is buckling. Throttle down with {less}!'; if (s.on && over > 0.72) return 'Max Q is coming: here the air pushes hardest. Ease off with {less}.';
        if (s.on && k.alt > 420 && over < 0.6 && f.throttle < 0.9) return 'The air is thinner now and pushes less. Full throttle again: {more}!';
        if (s.on && f.path && f.path.apex > 1160) return 'That is plenty. Engine off!'; if (s.on && f.path && f.path.apex > 1030) return 'Now the dashed path reaches the edge of space. Engine off!';
        if (s.on) return k.alt < 120 ? 'Lift-off! Speed is growing, and so is the push of the air.' : 'The dashed line shows how high you would coast if you stopped now.'; return k.alt > 900 ? 'Look: the sky is black, and it is only one kilometre up.' : 'Coasting. Nothing pushes, and still it climbs.';
      },
      finish(f) { if (down(f.k) && f.m.top < 1000 && f.k.vUp < -3) { f.lose('RAN OUT OF PUSH', f.k.stageProp > 20 ? `The engine stopped too early: the top was ${m0(f.m.top)} m. Let the dashed path reach 1,000 m first.` : `The top was ${m0(f.m.top)} m. Flying slowly for too long burns fuel just to hold the rocket up. Ease off only while the needle is in the red.`, 0.4); return true; } },
      score(f) { const t = f.m.top, h = Math.round(f.k.s.hull * 100); f.win({ clean: h >= 90, ace: t >= 1000 && t <= 1150 }, { best: m0(t) + ' m', stats: [['Highest point', m0(t) + ' m'], ['Hull', h + '%'], ['Strongest push of air', (f.k.s.maxQ / 1000).toFixed(1) + ' kPa'], ['Fastest', m0(f.m.vMax * 3.6) + ' km/h']] }); },
      auto(f) { const k = f.k, x = k.q / k.s.qMax; f.throttle = x > 0.8 ? 0.45 : x > 0.7 ? 0.62 : 1; if (k.s.on && f.path && f.path.apex > 1060 && f.path.apex < 1200) f.act(); },
    },
  },
  // ---------- 6 · Staging ----------
  m6: {
    id: 'm6', title: 'Staging', legs: [up], start: f => f.onPad(MORNING),
    up: {
      pace: 0.6, push: true, marks: [{ h: 1000, label: 'The edge of space', dim: true }, { h: 2000, label: 'Goal' }], way: p => [p.x + 3, p.h + 100],
      note(f) {
        const k = f.k, s = k.s, two = k.low.length < s.parts.length, x = k.stageProp / (k.stageCap || 1); if (s.clamp) return s.on ? 'Fire!' : 'Two rockets in one! Stage 1 lifts everything. When it runs dry, drop it with {act}, at once.';
        if (two && f.m.dryAt) return 'Stage 1 is empty! Now it is only weight. Drop it!'; if (two && x < 0.25) return 'Get ready: stage 1 is nearly empty. Finger on {act}…'; if (k.q > s.qMax * 0.8 && s.on) return 'The air pushes hard. Ease off with {less}.';
        if (two) return 'Watch the tank of stage 1 on the card.'; if (!s.on && !s.starts) return 'There it goes, tumbling home. Stage 2 lights by itself.'; if (s.on) return 'The same engine, but half the weight: feel how much faster it goes now!'; return 'All fuel used. And look how high it still climbs!';
      },
      finish(f, h) {
        const k = f.k, s = k.s, t = f.m.top; if (k.low.length < s.parts.length && f.m.dryAt && (k.vUp < -1 || s.t - f.m.dryAt > 14)) { f.lose('DEAD WEIGHT', 'You carried the empty stage 1 along all the way. An empty tank is only weight: drop it the moment it runs dry.', 0.4); return true; }
        const idle = !s.starts && !k.canPush; if (s.on || k.vUp > 0.5 || (!s.starts && !idle) || k.low.length < s.parts.length) return false; if (t < 2000) { f.lose('ALMOST', `The top was ${m0(t)} m, the goal is 2,000 m. ${idle ? 'Nothing pushed after stage 1 fell away. Stage 2 needs an engine with a tank of its own.' : 'Keep the engines at full power whenever the air allows it.'}`, 0.4); return true; }
        if (noChute(k)) { f.lose('LAWN DART', `The top was ${m0(t)} m! But what goes up comes down, and there is no parachute on board. It will come back like a dart.`, 1.6); return true; } const late = f.m.late;   // no first stage to drop: it counts as done, no more
        f.win({ clean: late <= 2, ace: late <= 0.5 }, { best: m0(t) + ' m', stats: [['Highest point', m0(t) + ' m'], late === undefined ? ['Stages', 'only one. With two it flies higher!'] : ['Dropped stage 1 after', late.toFixed(2) + ' s'], ['Fastest', m0(f.m.vMax * 3.6) + ' km/h'], ['Weight at the start and now', `${m0(f.m.m0)} → ${m0(k.W.m)} kg`]] }); return true;
      },
      auto(f) { const k = f.k; f.throttle = k.q > k.s.qMax * 0.85 ? 0.5 : 1; },
    },
  },
  // ---------- 7 · Fairing ----------
  m7: {
    id: 'm7', title: 'Fairing', cargo: 'glasssat', legs: [up], start: f => f.onPad(MORNING), wind: h => h > 180 && h < 430 ? 11 : 0,   // at 13 even a push 0.3 s late lost the rocket; at 11 half a second is enough, and who does nothing still loses
    up: {
      band: { from: 200, to: 420, wind: 11 },
      pace: 0.6, push: true, g: 4, marks: [{ h: 200, to: 400, label: 'Crosswind', wind: true }, { h: 800, to: 900, label: 'Open the shells' }, { h: 1200, label: 'Let the satellite go' }], way: p => [p.x, p.h + 100],
      flip: ['WEATHERVANE', 'The crosswind turned the rocket like a weathervane. Tap against the wind the moment the nose starts to swing.'],
      note(f) {
        const k = f.k, s = k.s, a = k.alt, two = k.low.length < s.parts.length; if (s.clamp) return s.on ? 'Fire!' : 'The satellite on top is made of glass. The shells carry it through the thick air, then they are only weight.';
        if (k.has('glasssat') && s.on && k.gE > 3.6) return 'Too much push for the glass! Ease off with {less}: stay under 4 g.'; if (two && f.m.dryAt) return 'Stage 1 is empty. Drop it!';
        if (a > 195 && a < 420 && k.vUp > 0) return k.tilt > 3 ? 'The wind swings the nose to the right! Push back with {left}.' : k.tilt < -4 ? 'A bit too far. Back up with {right}!' : 'Crosswind! It pushes the nose to the right. Small taps on {left} hold it straight.'; if (!two && a > 60 && a < 200 && k.vUp > 0) return 'Look, wind ahead! See which way the orange ribbons blow, and get ready to hold the nose straight.';
        if (two) return k.q > s.qMax * 0.8 ? 'The air pushes hard. Ease off with {less}.' : 'Steady… the wind starts at 200 m.'; if (k.has('fairing')) return a < 800 ? 'Wait with the shells. Below 800 m the air would smash the glass.' : 'Thin air at last. Open the shells!';
        if (k.has('glasssat')) return a < 1200 ? 'Beautiful! Now carry it up to 1,200 m.' : 'High enough. Let it go!'; return 'There it flies! It will fall back, though: we went up, but not sideways. That is the next secret.';
      },
      action(f) { const k = f.k, a = k.alt; if (!k.s.starts && k.canPush) return null; if (k.has('fairing')) return { id: 'shells', label: 'Open the shells', sub: a < 800 ? 'the air is still thick!' : 'now', hot: a >= 800, run: () => { f.m.shellsAt = k.alt; k.openFairing(); } }; if (k.has('glasssat') && (a > 1000 || k.vUp < 0)) return { id: 'go', label: 'Let it go', sub: a < 1200 ? 'wait for 1,200 m' : 'now', hot: a >= 1200, off: a < 1200, why: 'Not yet! Carry it above 1,200 m first.', run: () => { f.m.freeAt = k.alt; k.release('glasssat'); } }; return null; },
      event(f, type) { if (type === 'stage') f.m.staged = true; if (type === 'payload') f.m.freeT = f.k.s.t; },
      finish(f, h) {
        const k = f.k, s = k.s, a = k.alt; const gust = a > 200 && a < 400 && k.vUp > 0; if (gust && !k.gust) f.emit('gust'); k.gust = gust; if (k.gust) s.hold += (11 + 7 * Math.sin(s.t * 2.1)) * h;   // a gust is stronger than the helper: here you have to hold the nose yourself
        if (k.vUp > 0 && a < 800 && Math.abs(k.tilt) > 52 && s.starts) { f.lose(...this.flip, 1.4); return true; } if (f.m.freeT) { if (s.t - f.m.freeT > 3.2) f.win({ clean: s.maxG <= 4.0, ace: f.m.shellsAt >= 800 && f.m.shellsAt <= 900 }, { best: m0(f.m.freeAt) + ' m', stats: [['Shells opened at', m0(f.m.shellsAt) + ' m'], ['Satellite released at', m0(f.m.freeAt) + ' m'], ['Strongest push', s.maxG.toFixed(1) + ' g'], ['Highest point', m0(f.m.top) + ' m']] }); return true; }
        const none = !f.m.freeT && missing(f), idle = !s.starts && !k.canPush; if (none && (a > 1200 || k.vUp < -1) && !s.on) { f.lose('EMPTY HANDED', `Up to ${m0(f.m.top)} m, with nothing on board! ${none}`, 0.4); return true; }
        if (k.vUp < -1 && !s.on) { if (k.low.length < s.parts.length) f.lose('DEAD WEIGHT', 'The empty stage 1 is still hanging on. Drop it the moment it runs dry.', 0.4); else if (idle && a < 1195) f.lose('ALMOST', `The top was ${m0(f.m.top)} m. Nothing pushed after stage 1 fell away. Stage 2 needs an engine with a tank of its own.`, 0.4); else if (a < 1195) f.lose('ALMOST', f.m.top < 1200 ? `The top was ${m0(f.m.top)} m. The satellite needs 1,200 m. Fly straight, and use full power whenever you can.` : 'It is falling again, and the satellite is still on board. Let it go near the top.', 0.4); return this && f.over === 'fail'; }
      },
      auto(f) { const k = f.k, s = k.s, a = k.alt; f.throttle = k.gE > 3.4 ? 0.55 : k.q > s.qMax * 0.8 ? 0.5 : 1; const x = f.action; if (x && x.hot && (x.id === 'shells' && a > 815 || x.id === 'go')) f.act(); },
    },
  },
  // ---------- 8 · Orbit ----------
  m8: {
    id: 'm8', title: 'Orbit', cargo: 'glasssat', chart: 'orbit', bearing: 90, legs: [climb, circle, letgo], start: f => f.onPad(MORNING),
    climb: { G: { top: 75, soft: 200, kick: 30 }, H: 1500, pace: 0.6, first: 'Look at the chart: straight up means straight back down. To stay up, you need speed <b>sideways</b>. Follow the gold star on the dial.' },
    score(f) { const q = f.m.ring, d = q.high - q.low; f.win({ clean: q.stage >= 0.35, ace: d <= 100 }, { wait: 10.5, shout: 'In orbit!', best: `${m0(q.low)} × ${m0(q.high)} m`, stats: [['Low side', m0(q.low) + ' m'], ['High side', m0(q.high) + ' m'], ['Fuel left', Math.round(q.stage * 100) + '%'], ['One lap round the world', `${Math.floor(q.T / 60)} min ${m0(q.T % 60)} s`]] }); },
  },
  // ---------- 9 · Rendezvous ----------
  m9: { id: 'm9', title: 'Rendezvous', ship: 'Your ship', chart: 'orbit', bearing: 90, vehicle: ['service', 'capsule'], set: 'drift', legs: [meet], start: f => inOrbit(f, tOfClock(355, 10.6), -54),
    keys: '[Space] Hold to push · [A/D] Turn the nose · [E] Turn round · Drag to look around · [M] Big map · [P] Pause' },
  // ---------- 10 · Re-entry ----------
  m10: {
    id: 'm10', title: 'Re-entry', ship: 'Your ship', chart: 'orbit', bearing: 90, vehicle: ['service', 'capsule'], legs: [brake, fire], tune: { heat: 3, glow: 3 }, wait: 49, start: f => inOrbit(f, tOfClock(355, 5.9), -205),
    home(f) { const s = f.k.s, o = overshoot(f, f.k.wdir), d = o ? o.d : 1e9; f.win({ clean: f.m.hot <= 0.7, ace: d <= ZONE && s.landed === 'sea' }, { shout: s.landed === 'sea' ? 'Splashdown!' : 'Home!', best: `${m0(d)} m from the middle`, stats: [['Hottest', Math.round(f.m.hot * 100) + '%'], ['Strongest push', s.maxG.toFixed(1) + ' g'], ['From the middle of the ring', m0(d) + ' m'], ['Touched down at', m0(s.touch.down * 3.6) + ' km/h']] }); },
  },
  // ---------- 11 · Around the Moon ----------
  m11: {
    id: 'm11', title: 'Around the Moon', cargo: 'capsule', chart: 'orbit', bearing: 85, set: 'moon', legs: [climb, circle, away, caught, photos, rise, homeward, fire], spots: SHOTS, tune: { heat: 0.9, glow: 1.6, holds: 1 }, start: f => f.onPad(32595),
    climb: { G: { top: 75, soft: 320, kick: 30 }, H: 1500, pace: 0.6, first: 'The biggest rocket so far: three stages and two boosters, just to throw one small capsule to the Moon. Up first, and follow the star!' },
    moon: { over: unit(SHOTS.map(p => p.d).reduce(add)), side: 1, low: 350 },
    home(f) { const s = f.k.s, m = f.m, n = SHOTS.filter(p => m.shots[p.id] !== undefined).length, t = s.t - m.lift, h = t / 60; f.win({ clean: n === 3, ace: m.fuelLeft >= 0.1 }, { shout: 'Home again!', best: `${n} picture${n > 1 ? 's' : ''}, ${Math.round(m.fuelLeft * 100)}% fuel`, stats: [['Pictures of the far side', `${n} of 3`], ['Fuel left', Math.round(m.fuelLeft * 100) + '%'], ['Farthest from home', (m.far / 1000).toFixed(0) + ' km'], ['The trip took', tripTime(h)]] }); },
  },
  // ---------- 12 · Moon landing ----------
  m12: {
    id: 'm12', title: 'Moon Landing', cargo: 'lander', chart: 'orbit', bearing: 95, set: 'moon', site: true, legs: [climb, circle, away, caught, drop, land, roll], tune: { holds: 1 }, start: f => f.onPad(98370),
    climb: { G: { top: 92, soft: 200, kick: 30 }, H: 1500, pace: 0.6, first: 'Under the shells waits a lander with four folded legs. This time you do not only visit the Moon. You land on it!' },
    moon: { over: moonDir(SITE.lat, SITE.lon), side: -1, low: 330, hold: 800 },
    home(f) { const t = f.m.touch, fuel = Math.round(t.fuel * 100); f.win({ clean: t.fuel >= 0.15, ace: t.off <= SITE.inner }, { shout: 'You landed on the Moon!', wait: 3.2, best: `${t.off.toFixed(1)} m from the middle, ${fuel}% fuel`, stats: [['Touchdown', `${t.down.toFixed(1)} m/s`], ['From the middle', `${t.off.toFixed(1)} m`], ['Fuel left', `${fuel}%`]] }); },
  },
  // ---------- 13 · Ion spiral ----------
  m13: {
    id: 'm13', title: 'Ion Spiral', ship: 'Your probe', chart: 'orbit', bearing: 90, vehicle: ['probe'], set: 'pebble', legs: [spiral, sunny, pebble, sample], start(f) { sunOrbit(f, tOfClock(355, 12), -40); f.m.t0 = f.k.s.t; },
    keys: '[Space] Do it · [E] Look closer, turn round · Drag to look around · [M] Big map · [I] Why? · [P] Pause',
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

const soft = v => `${(v ?? 0).toFixed(1)} m/s`, near = v => `${(v ?? 0).toFixed(1)} m`;
// Where a rocket of your own can go depends on what stands on top: with a capsule or a lander the Moon legs of Missions 11 and 12 follow.
function trips(ids) {
  if (ids.includes('lander')) return { bearing: 95, site: true, tune: { holds: 1, heat: 3, glow: 3 }, start: f => f.onPad(98370), moon: FLIGHTS.m12.moon, legs: [wander, away, caught, drop, hop, roll, ...(ids.includes('capsule') ? [fire, brake, fire] : [])] };
  if (ids.includes('capsule')) return { bearing: 85, spots: SHOTS, tune: { holds: 1, heat: 3, glow: 3 }, start: f => f.onPad(32595), moon: FLIGHTS.m11.moon, legs: [wander, away, caught, photos, rise, homeward, fire, brake, fire] };
  return {};
}
// The lander where the last mission handed it over: a little before the gold ring, about 230 m up, sinking gently.
function nearRing(f) {
  const t = 99411.46, M = moonState(t), S = moonDir(SITE.lat, SITE.lon), w = [0.3435, 0.46, 0.8188], a = unit(mad(w, S, -dot(w, S))), d = unit(mad(S, a, -(34 + Math.random() * 24) / RM)), ahead = unit(mad(a, d, -dot(a, d))), k = f.k, u = ofMoon(M, d), fw = ofMoon(M, ahead), rel = mul(u, RM + moonHeight(d) + 226 + k.W.cm);
  k.orbit(add(M.p, rel), add(add(M.v, cross(M.w, rel)), add(mul(fw, 5), mul(u, -7.5))), t); const s = k.s; s.n = unit(cross(u, fw)); s.mode = 'tilt'; s.hold = 0; s.q = k.want(u); k.derive();
}
// A definition as this stack flies it.
export const flightFor = (id, ids = []) => { const d = FLIGHTS[id]; return d?.pick ? { ...d, ...d.pick(ids.map(x => x.id || x)) } : d; };
