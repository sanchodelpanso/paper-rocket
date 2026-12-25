// Cielito (called Paper Rocket until 25 Dec 2026; keys, folders and the app's id keep the old name). Boots physics, builds the toy planet, and runs the loop: title, opening, the journey map, garage, plane
// missions and rockets. go(step) opens any step of the journey (game/steps.js).
import * as THREE from 'three';
import './view/chunks.js';   // first: keeps a copy of three.js's own lighting code before the game patches it
import { loadPhysics, Physics, PlaneSim, STEP } from './sim/physics3d.js';
import { drawnPlane } from './view/drawnPlane.js';
import { M1, R, clamp, coastsOf, dirOf, dirOfGeo, openEarth, setEarth, smooth } from './sim/planet.js';
import { HOOPS } from './game/mission1.js';
import { progress } from './game/progress.js';
import { album } from './game/album.js';
import { stepOf, nextOf } from './game/steps.js';
import { autopilot } from './game/autopilot.js';
import { initMaterials, rng, INK, mats } from './view/toy.js';
import { Terrain } from './view/terrainView.js';
import { Crew } from './view/crew.js';
import { gate, installGate } from './view/gate.js';
import { GATE_R } from './game/mission3.js';
import { Waterfalls } from './view/waterfalls.js';
import { Moments, groundOf } from './view/moments.js';
import { buildWorld3d, paintRing } from './view/world3d.js';
import { buildPlane, loadRacer } from './view/plane.js';
import { ChaseCam } from './view/chase.js';
import { quake } from './view/quake.js';
import { Cinema } from './view/cinema.js';
import { paintPlane } from './view/paint.js';
import { paintOf } from './game/paints.js';
import { Puffs, cloudPuffs } from './view/fx.js';
import { ForceArrows3d } from './view/fx3d.js';
import { Hud } from './ui/hud.js';
import { Journey } from './ui/journey.js';
import { Cards } from './ui/cards.js';
import { Quiet } from './ui/quiet.js';
import { PauseCard, WAYS } from './ui/pause.js';
import { Games } from './ui/games.js';
import { craftOf, known, likeBefore, snap } from './game/saves.js';
import { SkyPath } from './view/skyPath.js';
import { Child, Easy } from './game/easy.js';
import { LANG, dressPage, onLang, setLang, t as tongue, tr, wireLang } from './story/lang.js';
import { planeMissions } from './game/planeMissions.js';
import { RocketGame } from './game/rocketGame.js';
import { buildJet } from './view/jetView.js';
import { Input } from './platform/input.js';
import { Sound } from './platform/audio.js';
import { Assets } from './platform/assets.js';
import { Opening, CAPTIONS, HAND_OVER, PAPER } from './view/opening.js';
import { callsFor, partBefore } from './garage/hub.js';
import { BEFORE } from './story/calls.js';
import { narrator } from './story/narrator.js';
import { face } from './story/people.js';
import { phone } from './ui/phone.js';
import { book } from './ui/book.js';
import { SkySpacePipeline } from './view/skySpace.js';
import { SkyPreview } from './view/skyInspector.js';
import { Looks } from './view/looks.js';
import { installBend } from './view/bend.js';
import { loadModels } from './view/models.js';
import { buildDecor } from './view/decor.js';
import { buildNightLights } from './view/nightLights.js';
import { heightDir, WATER } from './sim/planet.js';
import { setTileMeshes } from './sim/tiles.js';
import { settlements } from './sim/settle.js';
import { FarShadow } from './view/farShadow.js';
import { loadPlaceMap } from './view/placeGround.js';
import { loadTileMeshes, forgetful } from './sim/tileMesh.js';
import { loadCountries } from './sim/countries.js';
import { space, tOfClock } from './sim/celestial.js';
import { FreeCam } from './view/freecam.js';
import { ExploreCard } from './ui/exploreCard.js';
import { MoonStage } from './view/moonView.js';
import { EngineCam } from './view/engineCam.js';
import { ModelView } from './garage/modelView.js';
import { Garage, hasLesson } from './garage/garage.js';
import { Melt } from './view/melt.js';
import { inland } from './sim/inland.js';
import { setInlandMap } from './view/inlandWater.js';

const $ = id => document.getElementById(id);
const say = t => { const m = $('loadmsg'); if (m) m.textContent = tongue(t); };
const coarse = matchMedia('(pointer: coarse)').matches;
const V3 = o => new THREE.Vector3(o.x, o.y, o.z);
// How to fly, for the map's help card (ui/journey.js splits it at the dots).
const HOWTO = coarse
  ? 'Left: throttle lever. Right: thumb stick. Pull it down to climb, push it up to dive, sideways to turn. Let go and the wings level out.'
  : 'Shift / X: throttle (keep holding Shift at 100% to boost: watch the engine heat) · W / S or ↑ / ↓: push / pull the stick (nose down / up; Y flips it) · A / D or ← / →: roll · Q / E: rudder · G: gear · F: flaps · B: brakes · H: helpers · V: forces · I: engine · M: movie camera · C: explore · P: pause. A gamepad works too. Let go and the wings level out.';

async function boot() {
  const lang = new URLSearchParams(location.search).get('lang'); LANG.now = LANG.all[lang] ? lang : progress.get('lang', LANG.now); dressPage(document.body, '#lever .lab, #config .lab, #pad .lab'); onLang(k => progress.set('lang', k)); wireLang($('start'));   // before the first word is seen (story/lang.js)
  installBend();
  const hands = window.__hands; delete window.__hands; const crew = hands?.length ? new Crew(hands, coarse ? 1 : 2) : null;   // workers that share the making of the Earth, and make the ground in flight (view/crew.js); the page has started them already (index.html), and without them (?noworker, ?land) the game makes it all itself
  say('Waking up the physics…');
  const assets = new Assets();
  const mountains = loadTileMeshes('assets/terrain/andes.bin').catch(e => { console.warn('no mountain meshes:', e.message); crew?.quit('the game itself has no mountain meshes'); return null; });   // optional: without it the Andes use the plain grids
  const [earth, meshes] = await Promise.all([fetch('assets/earth.json').then(r => r.json()), mountains, loadPhysics(), assets.load()]);
  if (meshes) setTileMeshes(meshes);
  loadPlaceMap();   // the ground's paint at the places built by hand (view/placeGround.js); no need to wait for it
  const coasts = coastsOf(earth), land = (async () => { if (crew) { openEarth(coasts); if (await crew.land()) return; } setEarth(coasts); })();   // the mountains, lakes and rivers (sim/planet.js): grown by the workers, or here
  const settling = settlements(land);   // towns and highways, planned ahead (npm run settle) or in a worker meanwhile
  say('Building the tiny Earth…');
  await new Promise(r => setTimeout(r, 30));

  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.75)); installGate(renderer);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.4, 9000);
  initMaterials();
  // Generated models and textures; each one is optional.
  const [models, grassTex, waterTex, facadeTex, cropsTex] = await Promise.all([loadModels(), ...['grass_detail', 'water', 'facade', 'crops'].map(id => assets.texture(id))]);
  loadCountries();   // which country is where, for the HUD (optional file; until it loads, only seas are named)
  if (grassTex) { mats.ground.map = grassTex; mats.ground.needsUpdate = true; }
  // Decor first: it levels the ground under the towns (planet.js setTownFlats), which the world's roads, fields and
  // props must already stand on.
  const racer = loadRacer(), settled = await settling;
  const decor = await buildDecor(scene, models, facadeTex, settled, crew);
  const falls = new Waterfalls(scene, decor, models);   // before the farms and the trees, which keep off them
  const farms = crew?.share('farms', { taken: decor.clears.list(), wheels: Object.keys(models).filter(n => /_(rotor|wheel)$/.test(n)) });   // the farms of the Earth, laid out by the workers while the rest of the world is built here
  setInlandMap(inland);   // after the decor: the river mouths are fitted to the ground as it is drawn
  const world = buildWorld3d(scene, { crops: cropsTex, models, taken: d => decor.clears.has(d, true) });
  if (waterTex) world.setRipples(waterTex);
  const terrain = new Terrain(scene, decor, models, crew, (await farms)?.flat().sort((a, b) => a[0] - b[0]).map(f => f[1]));
  const landShadow = new FarShadow(renderer, scene);
  const night = buildNightLights(scene, decor);   // windows, city lights and town glow after sunset
  world.light.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  let pv = buildPlane(await racer); scene.add(pv.group); await terrain.ready();
  const craft = { racer: pv };   // what is flown: the racer, or the jet (made when it is first needed)
  const paint = () => { for (const k in craft) paintPlane(craft[k].group, paintOf(progress.get('paint', 'red'))); };   // the paint chosen in the passport
  paint();
  const puffs = new Puffs(scene), trail = new Puffs(scene, 36, cloudPuffs(), { drag: 0.6, clearView: true, vertexColors: true, glow: '#e6ecf3', glowK: 0.62 }), arrows = new ForceArrows3d(scene), moments = new Moments(scene);   // moments: splash, touchdown, crash, hoop
  const cam = new ChaseCam(camera), film = new Cinema(camera, { fog: p => (looks.name === 'anime' && looks.anime?.clouds?.thick?.(p)) || 0 });   // film: the movie camera (M)
  const opening = new Opening(camera);
  const sky = new SkySpacePipeline(renderer, { resolutionScale: 0.5 });
  const skyPreview = new SkyPreview(camera, world, sky);
  const looks = new Looks(sky, { renderer, world, terrain, decor, flyer: () => (state === 'rocket' ? { at: rocket.shade, size: 1.2 } : state === 'flying' && !free.active ? { at: pv.group.position, size: 1 } : null) });   // which art direction draws the world: classic, or the painted one (src/anime)

  const phys = new Physics(); phys.patient = true; const plane = new PlaneSim(phys);
  let seen = null;   // the plane between two steps of the physics: what is drawn (view/drawnPlane.js)
  const hud = new Hud(), input = new Input(), sound = new Sound(); assets.sound = sound;
  // The plane missions, by step. `mission` is the one being flown, `stepId` the step of the journey we are on.
  const missions = planeMissions({ scene, models, decor, world, plane });
  let mission = missions.m1, stepId = 'm1';
  // The flights that know their way (mission.goalNow: all of them) have the quiet screen, arrows in the sky and three ways of flying: easy (as long as nobody chooses another), pilot, ace. docs/plan/19.
  const asked = new URLSearchParams(location.search);
  let mode = [asked.get('fly'), progress.get('fly')].find(k => WAYS.some(w => w.id === k)) || 'easy', aid = true, sim = { ...progress.get('sim', {}) };   // aid: the helpers of the other flights (H) · sim: the switches of the simulation (ui/pause.js SIM)
  const quiet = new Quiet(input, hud), easy = new Easy(), skyPath = new SkyPath(scene); let kid = new Child();   // kid: the test pilot of easy flying
  const free = new FreeCam(camera, $('view'), input), xcard = new ExploreCard(free, coarse), moon = new MoonStage(sky); if (crew) moon.view.map.wait(crew.moon);   // moon: its ground, seen from closer than 30 km
  // The simulation has the old instrument panel instead of the quiet screen: `hush` is true while the quiet one is there.
  const hush = () => quiet.on && mode !== 'sim', aided = () => (mode === 'sim' ? !!sim.help : mode !== 'ace');
  const dress = () => { quiet.set(mission, mode); const full = mode === 'sim'; document.body.classList.toggle('sim', full); if (full) document.body.classList.remove('quiet'); hud.last = {}; };
  sound.load();
  const fxr = rng(99);

  let lastNote = '', lastWho, later = null, thin = false, thinT = 0, alert = null, alertCand = null, alertT = 0;
  // Warnings for the sticky note, most urgent first. While one shows, mission notes wait (thin = true).
  const ALERTS = {
    seized: () => 'The engine has seized: it got too hot! The propeller won’t turn again. Glide down and land gently.',
    empty: () => 'Out of fuel! The engine has stopped. Keep the nose a little down to hold your speed and glide.',
    negg: () => 'The engine cut out! Pushing over lifts the fuel away from the carburettor. Ease the stick back.',
    hot: () => `Engine hot: ${Math.round(plane.temp)}°C! Ease off the boost and the throttle, or dive a little to cool it.`,
    low: () => 'Fuel low! Head for home.',
    bend: () => 'Easy! The wings are bending a lot. Pull more gently.',
    thin: () => `Thin air! Only ${Math.round(plane.rho / 1.225 * 100)}% of the air down below. The engine is gasping and the wings grip less. Dive lower to breathe.`,
  };
  const alertNow = () => plane.seized ? 'seized' : plane.fuel <= 0 ? 'empty' : plane.cut ? 'negg' : plane.temp > 245 ? 'hot'
    : plane.fuel < 0.12 ? 'low' : plane.wingG > 6.2 ? 'bend' : thinT > 0.6 && !mission.talksThin ? 'thin' : null;   // on a climb that is about the thin air, the mission's own notes explain it
  let indoors = null;   // what runs in state 'garage'
  let chain = 0, over = '', overT = 0, skimming = 0, drenched = 0;   // hoops in a row; what lies below, low down; spray
  let state = 'menu', paused = false, acc = 0, shake = 0, trailT = 0, failAt = 0, endShown = false, streamT = 0;

  let rotateOk = false;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); cam.fit(w / h); sky.resize(w, h); rocket.resize(w, h); garage.resize(w, h);
    const turn = coarse && w < h && !rotateOk && state === 'flying'; if (turn && $('rotate').hidden) setTimeout(() => { if (!$('rotate').hidden) $('bRotOk').click(); }, 8000); $('rotate').hidden = !turn;   // a hint, gone by itself
  }
  addEventListener('resize', resize);
  $('bRotOk').onclick = () => { rotateOk = true; $('rotate').hidden = true; };

  // ---------- Mission events ----------
  moments.hit = wet => { failAt = performance.now() - 500; shake = wet ? 0.35 : 0.6; sound.play(wet ? 'splash' : 'crash', 0.8); if (!wet) moments.fling(pv.blades, moments.wreck.v); };   // what fell out of the sky arrives
  const tell = d => { later = null; lastNote = (coarse && d.touch ? d.touch : d.note).replace('{up}', input.upKey); lastWho = d.who; if (hush()) quiet.say(lastNote, d.who, d.tell ? 0 : 4); else if (!thin) hud.note(lastNote, lastWho); if (d.tell) narrator.say(d.tell, 0.35, { phone: !mission.busy }); };   // over the radio, unless one stands beside the plane
  const onMission = (type, d) => {
    if (type === 'note') { if (d.tell || narrator.over) tell(d); else later = d; }   // nobody talks over somebody else
    if (type === 'visit') { cam.cue(d ? 'visit' : mission.over ? 'orbit' : 'chase'); } if (type === 'jump') melt.ask(() => { d(); cam.ready = false; cam.cue(mission.busy ? 'visit' : 'chase'); }); if (type === 'hush') narrator.stop(); if (type === 'load') cam.cue('load');
    if (type === 'papers') book.stamp(d.id, { tell: d.tell, spanish: quiet.on }).then(d.done); if (type === 'call') phone.call(d.id, { air: mission.phase === 'air' }).then(d.done);
    if (type === 'schooled') progress.seen('school'); if (type === 'checkpoint') { held = null; soon = 0; }
    if (type === 'ring' && d.school) {   // a hoop of the practice round
      if (d.ok) { const g = d.goal, row = d.i % 6; skyPath.hit(); sound.play('hoop', 0.7, 2 ** ([0, 2, 4, 7, 9, 12][row] / 12)) || sound.blip(660, 1320, 0.25); moments.hoop(new THREE.Vector3(...g.c).multiplyScalar(R + g.alt), new THREE.Vector3(...g.n), g.r, V3(plane.v), clamp(1 - d.off / 8, 0, 1)); }
    } else if (type === 'ring') {
      if (mission === missions.m1) paintRing(world.rings[d.i], d.ok ? 'hit' : 'miss');
      if (d.ok) {
        const row = Math.min(chain++, 5); sound.play('hoop', 0.7, 2 ** ([0, 2, 4, 7, 9, 12][row] / 12)) || sound.blip(660, 1320, 0.25);   // hoop after hoop the chime climbs; a miss starts it over
        if (mission === missions.m1) world.rings[d.i].pop = 0;
        const g = d.hoop, dd = dirOfGeo(g.lat, g.lon), c = new THREE.Vector3(dd[0], dd[1], dd[2]).multiplyScalar(R + g.alt);
        const v = V3(plane.v); moments.hoop(c, mission === missions.m1 ? new THREE.Vector3(...HOOPS[d.i].n) : v, mission === missions.m1 ? M1.ringR : d.hoop.r || (mission === missions.m3 ? GATE_R : 8), v, d.off == null ? 0.4 : clamp(1 - d.off / 6, 0, 1));
      } else chain = 0, sound.play('miss', 0.5) || sound.blip(400, 260, 0.2, 'square', 0.12);
    }
    if (type === 'checkpoint' && !d?.quiet) { sound.play('checkpoint', 0.6) || sound.blip(520, 780, 0.15); iced = tAll; }
    if (type === 'takeoff') sound.play('takeoff', 0.45) || sound.blip(500, 900, 0.2);
    if (type === 'touchdown') sound.play('touchdown', 0.7) || sound.blip(300, 420, 0.12, 'sine', 0.2);
    if (type === 'fail') {
      soon = 0;
      narrator.stop(); later = null; phone.hang();
      // Water splashes, ground flies up, and what breaks high in the air simply comes apart.
      const c = V3(plane.p), v = V3(plane.v), on = groundOf(c), high = plane.agl > 9 && c.length() - R - WATER > 9, sea = !high && on === 'water', tone = paintOf(progress.get('paint', 'red')), paints = [tone.hex, tone.trim, INK.wood];
      failAt = performance.now(); shake = sea ? 0.35 : 0.6; sound.play(sea ? 'splash' : 'crash', 0.9) || sound.crunch(); sound.quiet(); cam.cue('crash');
      if (sea) { moments.splash(c.clone().setLength(R + Math.max(WATER, c.length() - R - Math.max(0, plane.agl))), v); moments.settle('water', v); } else if (high) moments.apart(c, v, paints); else if (['WRONG_FIELD', 'MOWED', 'BELLY'].includes(d.key)) { moments.touchdown(wheelsOf(plane), v, 2.6, on); moments.settle('slide', v); } else { moments.crash(c.clone().setLength(c.length() - Math.max(0.6, plane.agl - 0.3)), v, on, paints); moments.settle('ground', v); moments.fling(pv.blades, v); }
    }
    if (type === 'done') {
      const id = stepId, had = { ...progress.stamps(id) }; progress.award(id, d, d.best, d.rule); soon = 0; cam.cue('orbit'); assets.stop(); sound.play('win', 0.8) || sound.blip(520, 1040, 0.35);
      setTimeout(() => { if (state !== 'flying' || stepId !== id) return; state = 'menu'; sound.quiet(); showResult({ step: stepOf(id), got: d, had, stats: mission.stats ? mission.stats(d) : hud.stats1(d), pics: album.of(id) }); }, 1800);
    }
  };
  for (const m of Object.values(missions)) m.on(onMission);
  hud.onBeat = now => { sound.play(now ? 'beep' : 'tick', now ? 0.8 : 0.7); };   // the count-in of Match Day's button
  // A picture for the album (game/album.js), one per flight: over the ice, where the propeller gasps, on top of the leap.
  const photo = (wait = 0) => { if (!album.shot) album.ask(stepId, wait, () => { const p = V3((mission.past ? mission.view.ghost : plane).p).project(camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; }); };
  let iced = 0;   // when the turn hoop over the ice was passed
  const bestMoment = { boca: () => mission.past && mission.tv?.t > 3.4, m1: () => mission.crate != null && mission.t - mission.crate > 3, m2: () => mission.next >= 6 && plane.alt > 300, m3: () => plane.cfg?.jet && !plane.lit && plane.alt > 680 && V3(plane.v).dot(V3(plane.up)) < 3 };

  // ---------- The journey: one step at a time ----------
  // One switch for the sound, wherever its button is. It is remembered.
  function toggleSound(m = !sound.muted) { sound.setMuted(m); progress.set('quiet', m); for (const b of document.querySelectorAll('#bSound, [data-a=sound], [data-t=sound]')) b.setAttribute('aria-pressed', !m); return m; }
  if (progress.get('quiet')) toggleSound(true);
  const cards = new Cards({ sound });
  const engineCam = new EngineCam({ renderer, looks });   // the running engine in its window (key I)
  const melt = new Melt(renderer.domElement); melt.busy = () => gate.busy || !terrain.settled();
  const garage = new Garage({ renderer, melt, canvas: $('view'), scene, camera, looks, world, sound, assets, cards, progress, toggleSound, onExit: where => go(where), setHour: h => { if (!params.has('time')) { sky.setTime(h); space.t = tOfClock(355, h); } } });   // the lessons in 3D
  const journey = new Journey({ progress, sound, onGo: go, onOpening: playOpening, onEvening: () => go('last'), onExplore: () => { toTitle(); explore(true); }, onFree: kind => freeFlight(kind), onGames: () => { keep(); toTitle(); games.open('list'); }, howto: () => HOWTO });
  const rocket = new RocketGame({ renderer, scene, camera, world, terrain, decor, sky, input, sound, assets, puffs, trail, moments, coarse, progress, cards, models, hud, moon, looks, toggleSound, onExit: where => go(where) });
  function clearScreens() {
    if (free.active) { free.active = false; free.hold = 0; free.release(); document.body.classList.remove('exploring'); }
    narrator.stop(); later = null; phone.hang(); mission.leave?.();   // its kites or gates go with it; setMission brings them back
    sky.coverage = 0;
    for (const id of ['start', 'paused', 'cine', 'hud']) hud.show(id, false);
    cards.close(); if (state === 'map') journey.close((page, end) => melt.cover(page, end)); if (garage.active) garage.leave(); rocket.close(); opening.active = false; paused = false; sound.pause(false); sound.quiet(); document.body.classList.remove('rocket');
  }
  const LOOSE = ['own', 'lander', 'probe'], home = () => (stepOf(stepId) ? 'map' : 'shelf');   // free flights that are no step of the journey · where a flight goes back to
  // Open a step of the journey ('m1', 'tunnel'...), a free flight, the 'map', its 'shelf' or the 'title'. The old scene melts into the new one.
  function go(id, opts) { return melt.ask(() => goNow(id, opts)); }
  function goNow(id, opts) {
    const landed = state === 'flying' || state === 'rocket'; clearScreens(); sound.start();
    if (id === 'title') return toTitle(); if (id === 'paper') { hud.show('cine'); garage.prepare(); opening.start(); opening.t = PAPER - 0.4; paper = false; state = 'opening'; return; } if (id === 'shelf') return openMap({ shelf: true }); if (id === 'garage') return intoGarage(opts);
    if (LOOSE.includes(id)) { state = 'rocket'; document.body.classList.add('rocket'); const up = rocket.open(id, opts); resize(); return up; }
    if (id === 'prop' || id === 'globe' || id === 'last') { clearScreens(); state = 'garage'; indoors = garage; toGarage(id === 'last' ? 'opening' : 'lab'); return garage.open(id); }   // the paper plane's propeller and Beto's globe, parts of the story without stamps
    if (missions[id] && !stepOf(id)) return begin(false, id);   // 'free' and 'freejet': the racer and the jet without a mission
    const s = stepOf(id); if (!s) return openMap(opts);
    stepId = id;
    if (hasLesson(id) && !opts?.direct && (landed || garage.unseen(id) || partBefore(id))) return intoGarage({ step: id });   // after a flight, when a machine is new, and when a part of the story comes first, the lesson begins at the machine it is about
    if (hasLesson(id)) { state = 'garage'; indoors = garage; toGarage(); return garage.open(id).catch(e => { console.error(e); openMap(); }); }
    if (s.kind === 'plane') { if (!missions[id]) return openMap(); if (!opts?.direct && callsFor(id)) return intoGarage({ step: id }); return begin(false, id); }   // somebody wants to talk to him first (hub.js)
    state = 'rocket'; document.body.classList.add('rocket'); const up = rocket.open(id, { ...opts, calls: !opts?.direct && callsFor(id) ? BEFORE[id] : null }); resize(); return up;   // somebody rings first
  }
  // The world as the garage needs it: a late sunny afternoon at home, the plane out of the way.
  function toGarage(music = 'lab') { assets.play(music); setMission('m1'); mission.reset(false); mission.start(plane); pv.group.visible = false; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; } garage.resize(innerWidth, innerHeight); }
  function intoGarage(opts) { clearScreens(); state = 'garage'; indoors = garage; toGarage(); return garage.openHub(opts); }
  function openMap(opts = {}) { clearScreens(); state = 'map'; assets.play('lab'); melt.keep(journey.root); journey.open({ focus: stepId, ...opts }); keep(); }
  function turnAway(k) { if (camera.aspect > 1.9) camera.rotateY(k * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 0.52)); else camera.rotateX(-0.135 * k); }
  function toTitle() { clearScreens(); games.title(); state = 'title'; opening.t = 0; opening.update(0); hud.show('start'); }
  // After Mission 13 (or with "let me try everything"): fly anything, no goals.
  function freeFlight(kind) { if (kind === 'racer' || kind === 'jet') return begin(false, kind === 'racer' ? 'free' : 'freejet'); go(kind === 'rocket' ? 'own' : kind); }
  function showResult(r) {
    const id = r.step.id, nx = id === 'atl' && progress.get('toMum') && !progress.done('bcn') ? stepOf('bcn') : id === 'bcn' ? stepOf('aurora') : nextOf(id);   // Arthur asked whether he wants to surprise his mum first
    cards.result({ ...r, next: nx, onNext: () => go(nx.id), onAgain: () => begin(false), onMap: () => go('map') });
  }

  // ---------- Opening ----------
  function playOpening() {
    clearScreens(); hud.show('cine');
    sound.start(); assets.play('opening');
    setMission('m1'); mission.reset(false); mission.start(plane); world.rings.forEach(r => paintRing(r, 'open'));
    garage.prepare(); delete $('caption').dataset.id; opening.start(); paper = false; state = 'opening'; tilt = 1; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; }
  }
  // The second half of the film, which the player flies: a paper plane comes in from the side (garage/lessons/paper.js). The fall goes on until everything for it is there.
  let paper = false;
  function paperPlane() {
    paper = true; toGarage('opening'); garage.open('paper', { fall: opening, still: () => state === 'opening' && opening.active }).then(L => { if (!L) return; opening.active = false; hud.show('cine', false); $('caption').classList.remove('on'); $('ctitle').className = ''; state = 'garage'; indoors = garage; }).catch(e => console.error('paper plane:', e));
  }
  function endOpening() {
    narrator.stop(); hud.show('cine', false); $('caption').classList.remove('on'); $('ctitle').className = '';
    opening.active = false; const first = !progress.seen('garage'); progress.seen('opening'); hud.show('cine', false);
    state = 'garage'; indoors = garage; toGarage(); garage.arrive({ first });   // one move, from space to the racer
  }
  // Those who know the film only fall and glide in.
  function comeIn() { if (!progress.d.seen.opening) return playOpening(); clearScreens(); hud.show('cine'); sound.start(); setMission('m1'); mission.reset(false); mission.start(plane); garage.prepare(); opening.start(true); state = 'opening'; tilt = 1; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; } }
  let tilt = 0;   // how much of the title's turned-away view is left
  $('view').addEventListener('pointerdown', () => { if (state === 'opening' && opening.quick && opening.t > 1) endOpening(); });
  $('bSkip').onclick = () => { if (opening.quick || paper) return endOpening(); narrator.stop(); opening.t = Math.max(opening.t, PAPER - 0.4); paperPlane(); };   // past the fall, to the paper plane, which has a "Skip" of its own
  $('bSkipToFly').onclick = () => begin(false, 'm1');

  // ---------- Going on where one left off (game/saves.js), and more than one game (ui/games.js) ----------
  let held = null, soon = 5, lived = 0;   // held: the last calm moment of this flight · soon: seconds until it is written down again · lived: seconds played since
  const loose = ['model', 'sky', 'land'].some(k => asked.has(k));   // tools: nothing of theirs is a place in a game
  function where() {
    if (state === 'rocket') return rocket.at(); if (state === 'garage') return garage.at(); if (state === 'map') return { k: 'go', id: 'map' }; if (state !== 'flying') return undefined;   // title, film, result card: what was last written stays
    const id = stepId, cp = mode === 'sim' && sim.strict ? null : mission.checkpoint || null; if (mission.over) return mission.fail ? { k: 'plane', id, cp } : { k: 'go', id: 'map' };
    const s = snap(mission, plane); if (s) held = { snap: s, plane: craftOf(plane) }; return { k: 'plane', id, cp, ...held };
  }
  function keep() { if (loose) return; soon = 5; let at; try { at = where(); } catch (e) { console.error('saving:', e); } if (at === undefined) return; progress.here(at, lived); lived = 0; }   // a save that fails must not stop the flight
  // "Continue". A flight waits on its pause card until the player is ready.
  function goOn() {
    const at = progress.d.at; if (!known(at) || at.id === 'garage' && at.k === 'go') return comeIn(); if (at.k === 'go') return go(at.id, { direct: true }); if (at.k === 'rocket') return go(at.id, { direct: true, fly: true, ids: at.ids, from: at.from, at });
    const m = missions[at.id]; if (!m) return go(at.id, { direct: true });
    return melt.ask(() => {
      const from = at.snap || at.cp || null; m.checkpoint = from; begin(!!from, at.id); if (!from) return;
      if (at.snap) { likeBefore(plane, at.plane); input.throttle = plane.throttle; mission.checkpoint = at.cp || null; held = { snap: at.snap, plane: at.plane }; } pause(true);
    });
  }
  // Another game is there now: whatever belongs to a game and was read at the start is read again.
  function otherGame() {
    mode = WAYS.some(w => w.id === progress.get('fly')) ? progress.get('fly') : 'easy'; sim = { ...progress.get('sim', {}) }; held = null; lived = 0; stepId = 'm1'; for (const m of Object.values(missions)) m.checkpoint = null; rocket.built = {};
    if (!!progress.get('quiet') !== sound.muted) toggleSound(!!progress.get('quiet')); if (LANG.all[progress.get('lang')]) setLang(progress.get('lang')); paint();
  }
  const games = new Games(progress, { resume: goOn, change: otherGame, begin: ({ runway }) => (runway ? begin(false, 'm1') : comeIn()) });
  addEventListener('pagehide', () => keep());

  // ---------- Free camera: explore the Earth from the title screen or in flight (the flight waits) ----------
  let exploreFrom = null;
  function explore(on) {
    if (on === free.active) return;
    if (on) {
      if (state !== 'flying' && state !== 'title') return;
      if (state === 'flying' && mission.over) return;
      exploreFrom = state;
      if (state === 'title') { hud.show('start', false); hud.show('hud'); }
      hud.show('paused', false); sound.pause(false); sound.quiet();   // music keeps playing; engine and wind go quiet
      $('bBack').textContent = tongue(state === 'flying' ? 'Back to the plane' : 'Back to the title') + (coarse ? '' : ' (C)');
      free.enter(); if (!coarse) free.grab(); document.body.classList.add('exploring'); $('bExplore').setAttribute('aria-pressed', true);
    } else {
      free.active = false; free.hold = 0; free.release(); input.wheel = 0; document.body.classList.remove('exploring'); $('bExplore').setAttribute('aria-pressed', false);   // wheel turns made while exploring set no throttle
      if (exploreFrom === 'flying') { cam.ready = false; cam.cue('chase'); paused = false; sound.pause(false); }
      else if (state === 'title') { hud.show('hud', false); hud.show('start'); }
    }
  }
  $('bExplore').onclick = () => explore(!free.active);
  $('bExploreT').onclick = () => explore(true);
  $('bBack').onclick = () => explore(false);
  const toMoon = () => { if (free.active) xcard.press(); };
  $('bMoon').onclick = toMoon; input.bind('KeyM', () => (free.active ? toMoon() : movie()));
  for (const [id, v] of [['bUp', 1], ['bDown', -1]]) {
    const b = $(id), stop = () => { free.hold = 0; };
    b.addEventListener('pointerdown', e => { free.hold = v; try { b.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); });
    b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); b.addEventListener('lostpointercapture', stop);
  }

  // Take a plane mission's own plane and its things in the world (hoops, kites, gates).
  function setMission(id) {
    const m = missions[id] || missions.m1, kind = m.vehicle || 'racer'; if (mission !== m) mission.leave?.(); mission = m; m.mode = undefined; quiet.set(null); document.body.classList.remove('sim'); if (missions[id]) stepId = id;
    if (!craft[kind]) { craft[kind] = buildJet(); scene.add(craft[kind].group); craft[kind].ready?.then(paint); }
    paint(); if (m.paint) paintPlane(craft[kind].group, m.paint); for (const k in craft) craft[k].group.visible = k === kind; pv = craft[kind] || craft.racer; pv.group.visible = true; plane.setKind?.(kind);
    for (const r of world.rings) r.mesh.visible = m === missions.m1; mission.enter?.(); hud.setMission(mission, stepOf(id));
  }
  function begin(fromCheckpoint, id = missions[stepId] ? stepId : 'm1') {
    clearScreens(); setMission(id); album.drop(); iced = 0; chain = 0; moments.clear();
    sound.start(); assets.play(mission.music || 'flight');
    if (mission.goalNow) { mission.mode = mode; mission.skip = !!progress.d.seen.school; dress(); easy.reset(); kid = new Child(); } plane.assist = mission.goalNow ? aided() : aid; held = null; soon = 2; if (plane.assist) plane.autoGear = true;
    mission.reset(fromCheckpoint);
    if (!params.has('time')) { sky.setTime(mission.hour); space.t = tOfClock(355, mission.hour); }   // every plane flight has its own hour, on 21 December (a Moon flight may have left the clock weeks later)
    sky.coverage = mission.clouds ?? 0;
    if (mission === missions.m1) world.rings.forEach((r, i) => paintRing(r, mission.rings[i]));
    mission.start(plane); if (fromCheckpoint && mode === 'sim' && !sim.refill && mission.checkpoint) { plane.fuel = mission.checkpoint.fuel; plane.setMass(); }   // nobody fills the tank for free
    input.throttle = plane.throttle; input.pitch = input.roll = input.yaw = 0; input.wheel = 0;
    pv.group.scale.set(1, 1, 1);
    cam.ready = false; cam.cue(fromCheckpoint ? 'chase' : 'intro'); movie(params.has('movie'), true);
    acc = 0; endShown = false; paused = false; thin = false; thinT = 0; alert = alertCand = null; alertT = 0;
    state = 'flying'; hud.show('hud'); sound.start(); sound.pause(false); resize();
  }
  function pause(p) {
    if (state !== 'flying' || mission.over || free.active) return;
    paused = p; if (p) keep(); hud.show('paused', p); sound.pause(p); pauseCard.open(p && quiet.on); if (!p) $('view').focus?.();
  }
  // Another way of flying, also in the middle of a flight.
  function flyAs(id) {
    mode = id; progress.set('fly', id); if (!quiet.on) return; mission.mode = id; plane.assist = aided(); plane.autoGear = true; easy.reset(); dress(); if (mission === missions.m1) for (const r of world.rings) r.mesh.visible = true;
    if (id === 'easy') { plane.flapCmd = 0; } else { input.throttle = plane.throttle; input.pitch = input.roll = 0; mission.dropSchool?.(); }
  }
  // One of the simulation's switches, from the pause card or with H.
  function simSet(k, on = !sim[k]) { sim[k] = on; progress.set('sim', { ...sim }); if (k === 'help' && mode === 'sim' && quiet.on) { plane.assist = on; if (on) plane.autoGear = true; } }
  const pauseCard = new PauseCard($('paused'), { mode: flyAs, sim: k => simSet(k), lang: k => { setLang(k); dress(); }, movie: () => { movie(); if (paused) pause(false); }, forces: () => forces(), engine: () => engine(), explore: () => explore(true), sound: () => toggleSound(), flip: () => invert(), resume: () => pause(false), again: () => begin(false), map: () => go(home()) },
    () => ({ mode, sim, title: tr(mission.title), pad: input.gamepad, up: input.nose > 0, sound: !sound.muted, forces: arrows.group.visible, engine: !$('engwin').hidden }));
  const toggle = (btn, el, on) => { btn.setAttribute('aria-pressed', on); if (el) hud.show(el, on); };

  $('bRestart2').onclick = () => begin(false);
  $('bResume').onclick = () => pause(false);
  $('bPause').onclick = () => pause(true);
  const forces = () => { arrows.group.visible = !arrows.group.visible; toggle($('bForces'), 'forcekey', arrows.group.visible); };
  const engine = () => engineCam.toggle();
  $('bForces').onclick = forces; $('bEngine').onclick = engine;
  addEventListener('click', e => { if (e.target.closest('button')) sound.play('click', 0.4); });
  $('bSound').onclick = () => toggleSound();
  $('bMap').onclick = () => go(home());
  input.bind('KeyV', forces); input.bind('KeyI', engine);
  // Gear, flaps, helpers and the stick direction. The card beside the throttle shows them and can be tapped.
  const flying = () => state === 'flying' && !free.active && !mission.over;
  // The movie camera films while you fly: M or its button switches it on and off, N or a tap on the picture cuts to the next shot.
  let filming = false; const movie = (on = !filming, sure = false) => { if (on && !sure && !flying()) return; filming = on; $('bMovie2').textContent = tongue(on ? 'Normal camera' : 'Movie camera'); if (on && paused) pause(false); }, cut = () => { if (film.live && !paused) film.next(); };
  $('bMovie').onclick = () => { movie(); $('bMovie').blur(); }; $('bMovie2').onclick = () => { movie(); if (paused) pause(false); }; input.bind('KeyN', cut); input.bind('Pad8', () => movie()); $('view').addEventListener('pointerdown', () => { if (mission.past && state === 'flying') mission.press(); else cut(); });
  const filmkeys = () => { $('filmkeys').innerHTML = tongue(coarse ? 'Tap the picture for the next shot' : '<b>M</b> back to the plane &nbsp; <b>N</b> next shot'); }; filmkeys(); onLang(filmkeys);
  // Called every frame: starts and stops it with the flight. After a crash or the landing the other camera goes on from where this one stood.
  function movieLive() {
    const on = filming && flying() && !mission.busy; if (on === film.live) return on;
    document.body.classList.toggle('cinema', on); $('bMovie').setAttribute('aria-pressed', on);
    if (on) film.start(); else { film.stop(); cam.fit(camera.aspect); if (state === 'flying' && mission.over) { cam.pos.copy(camera.position); cam.look.set(plane.p.x, plane.p.y, plane.p.z); cam.ready = 'here'; } else cam.ready = false; }
    return on;
  }
  const mine = () => flying() && mission.mode !== 'easy';   // in easy flying the wheels and the flaps are not the player's business
  const gear = () => { if (mine() && plane.toggleGear()) sound.play('click', 0.5); };
  const flaps = () => { if (mine()) { plane.cycleFlaps(); sound.play('click', 0.5); } };
  const helpers = () => { if (hush()) { if (mode !== 'easy' && flying()) { flyAs(mode === 'ace' ? 'pilot' : 'ace'); quiet.tip(tr(WAYS.find(w => w.id === mode).name)); } return; } if (quiet.on) simSet('help', !plane.assist); else aid = plane.assist = !plane.assist; if (plane.assist) plane.autoGear = true; hud.note(plane.assist
    ? 'Helpers on: the wings level when you let go, turns are coordinated, the stall guard and auto gear are on.'
    : 'Helpers off: you fly it all yourself. Watch the stall, use the rudder (Q/E), and lower the gear (G) to land!'); };
  const invert = () => { const inv = input.toggleInvert(); quiet.stick(); if (hush()) { if (!paused) quiet.tip(tr(inv ? { es: '↑ nariz arriba', en: '↑ nose up' } : { es: '↓ nariz arriba', en: '↓ nose up' })); return; } hud.note(inv ? 'Stick flipped: W / ↑ now lifts the nose.' : 'Stick normal: W / ↑ pushes the nose down, S / ↓ pulls it up.'); };
  input.bind('KeyG', gear); input.bind('KeyF', flaps); input.bind('KeyH', helpers); input.bind('KeyY', invert);
  input.bind('Pad0', gear); input.bind('Pad2', flaps); input.bind('Pad3', helpers); input.bind('Pad9', () => pause(!paused));
  input.bindBoost($('bBoost'));
  $('bGear').onclick = gear; $('bFlaps').onclick = flaps; $('bHelp').onclick = helpers;
  input.bindWheel(renderer.domElement);
  input.bind('KeyP', () => pause(!paused)); input.bind('Escape', () => { if (!free.active) pause(!paused); else if (!free.escape()) explore(false); });   // exploring: Esc first frees the mouse
  input.bind('KeyC', () => explore(!free.active));
  input.bind('KeyR', () => state === 'flying' && begin(false));
  input.bind('Enter', () => { if (!$('start').hidden) $('bBegin').click(); });
  input.bindPad($('pad'), $('padknob'));
  input.bindLever($('track'));


  const params = new URLSearchParams(location.search);
  let auto = params.has('auto');   // the test pilot flies (also __game.pilot = true)
  const skyMode = params.has('sky');
  const controls = () => {
    if (mission.mode === 'easy') { const a = easy.fly(STEP, plane, mission, auto ? kid.want(STEP, plane, mission, easy) : input.wish()); plane.throttle = input.throttle = a.throttle; plane.pitch = a.pitch; plane.roll = a.roll; plane.yaw = 0; plane.brake = a.brake; plane.boost = a.boost; return; }
    const own = !auto && mission.auto; mission.nose = input.nose; if (own) mission.wish = input.wish();   // `auto`: the flight holds the stick itself for a while (mission.steer), and the keys do something else
    if (auto || mission.hands || own) { const a = own ? mission.steer(plane, mission.wish) : (mission.autopilot || autopilot)(plane, mission); input.throttle = a.throttle; input.pitch = a.pitch; input.roll = a.roll; }
    plane.throttle = input.throttle; plane.pitch = input.pitch; plane.roll = input.roll; plane.yaw = input.yaw;
    if (mission.busy) { plane.throttle = input.throttle = 0; plane.brake = true; plane.boost = false; return; }   // a stop with people: she stands still
    plane.brake = !auto && !own && !mission.hands && input.brake; plane.boost = !auto && !own && !mission.hands && input.boost;
  };
  // Where the main wheels touch, and what they roll on (a strip that floats on the sea is a wooden deck).
  const wheelsOf = P => [1.45, -1.45].map(z => V3(P.p).addScaledVector(V3(P.fwd), 0.9).addScaledVector(V3(P.bup), -1.6).addScaledVector(new THREE.Vector3().crossVectors(V3(P.fwd), V3(P.bup)), z)), landOf = P => { const g = groundOf(V3(P.p)); return g === 'water' ? 'rock' : g; };
  let rolls = null, exhaust = 0;
  const simStep = () => {
    if ((streamT = (streamT + 1) % 12) === 0) phys.stream(plane.p.x, plane.p.y, plane.p.z, 700, 1);
    controls(); plane.preStep(STEP); phys.step(); plane.postStep(STEP); if (plane.touchdown) moments.touchdown(wheelsOf(plane), V3(plane.v), plane.touchdown.descent, landOf(plane)); mission.tick(STEP, plane); seen?.step();
  };
  // Fast-forward for automated checks: step the simulation without drawing.
  const ff = sec => { for (let i = 0; i < sec / STEP && !mission.over; i++) simStep(); cam.ready = false; cam.cue('chase'); tAll += sec; };
  window.__game = { renderer, gate, looks, melt, landShadow, plane, get mission() { return mission; }, missions, go, rocket, journey, cards, progress, begin, keep, goOn, games, ff, input, trail, world, camera, scene, cam, film, movie, quiet, skyPath, easy, flyAs, LANG, pause, falls, moments, opening, sky, skyPreview, playOpening, endOpening, sound, assets, decor, terrain, night, moon, free, explore, get pv() { return pv; }, get state() { return state; }, get indoors() { return indoors; }, set pilot(on) { auto = on; rocket.auto = on; } };

  // ---------- Loop ----------
  let last = performance.now(), begun = Infinity, tAll = 0, replay = false, through = false;
  const ex = new THREE.Vector3(), tmp = new THREE.Vector3(), q = new THREE.Quaternion();
  // The graphics can be gone at any moment, even in the middle of a picture (see `wait` below). Such a picture is left out, and the loop goes on until they are back.
  const gone = () => renderer.getContext().isContextLost();
  // A phone held upright shows only "Turn your phone" (#turn in style.css, the same condition): the game stands still behind it, once its first picture is there. Safari on iPhones cannot be told to lock the screen.
  const upright = matchMedia('(orientation: portrait) and (max-width: 599px) and (pointer: coarse)');
  function frame(now) {
    if (gone() || upright.matches && window.__game.drawn) last = now; else try { picture(now); } catch (e) { if (!gone()) throw e; }
    requestAnimationFrame(frame);
  }
  function picture(now) {
    const dt = melt.held || !window.__game.drawn && now - begun < 8000 ? 1e-4 : Math.min(0.05, (now - last) / 1000); last = now;   // behind the old picture nothing goes on until the new place can be seen
    gate.open(); const shot = movieLive(); if (state === 'map') { window.__game.drawn = true; return; }   // paper only: the planet rests
    const flight = state === 'rocket'; phone.tick(dt); book.tick(dt); phone.auto = book.auto = auto;
    if (state === 'flying' && !paused && !free.active) { narrator.tick(dt); if (later && narrator.over) tell(later); }
    if (flight) tAll += rocket.update(dt);
    if (state === 'flying' && !paused && !free.active) {
      if (!mission.over) {
        input.update(dt);
        acc += dt * (mission.slow ?? 1);   // slower while two pictures lie side by side (view/trips/usa.js)
        while (acc >= STEP) { simStep(); acc -= STEP; if (mission.over) break; }
      } else if (mission.fail && !endShown && now - failAt > (moments.wreck?.kind === 'fall' ? 4500 : 1800)) {
        endShown = true;
        cards.fail({ step: stepOf(stepId), who: mission.who || 'beto', ...mission.fail, title: tr(mission.title), stamp: tr(mission.fail.stamp), why: tr(mission.fail.why), own: quiet.on, onRetry: mission.checkpoint && !(mode === 'sim' && sim.strict) ? () => begin(true) : null, onRestart: () => begin(false), onMap: () => go(home()) });
      }
      tAll += dt;
    }
    if (!paused && !free.active && !rocket.paused && ['flying', 'rocket', 'garage'].includes(state)) lived += dt; if (!auto && !paused && (soon -= dt) < 0) keep();
    const real = (seen ||= drawnPlane(plane)).at(acc / STEP);   // where it is now, not at the last physics step: or it trembles
    mission.blend = acc / STEP; mission.paused = paused || free.active; const past = state === 'flying' && !free.active && mission.past, P = past ? mission.view.pose(mission, real) : real;   // past: Match Day shows the last seconds again
    if (state === 'flying' && !free.active && !mission.over && mission.pace && !params.has('time')) space.t = tOfClock(355, mission.hour);   // its day waits for a slow flyer
    if (!!past !== replay) { replay = !!past; document.body.classList.toggle('replay', replay); document.body.classList.toggle('cinema', replay || film.live); $('replay').querySelector('b').textContent = tr({ es: 'Repetición', en: 'Replay' }); $('replay').querySelector('span').textContent = coarse ? tr({ es: 'Tocá para seguir', en: 'Tap to go on' }) : tr({ es: 'Espacio para seguir', en: 'Space to go on' }); if (!replay) { mission.view.filming = false; cam.fit(camera.aspect); cam.ready = false; cam.cue('chase'); } }
    pv.group.position.set(P.p.x, P.p.y, P.p.z);
    pv.group.quaternion.set(P.q.x, P.q.y, P.q.z, P.q.w);
    pv.animate(P, dt);   // ailerons, elevator and rudder follow the controls
    if (mission.fail && state !== 'rocket') { if (moments.wreck?.kind === 'ground') pv.group.scale.set(1, 0.8, 0.92); if (!past) moments.pose(pv.group); }
    if (!paused) moments.step(dt);
    mission.animate?.(tAll, dt, P, camera);

    // Animation: propeller, wind pump, flag, hoops, clouds and puffs.
    if (state === 'opening' || state === 'title' || (free.active && state === 'flying')) tAll += dt;
    if (!paused) {
      const pdt = dt;
      if (pv.blades) { pv.blades.rotation.x += (plane.rpm / 60) * Math.PI * 2 * dt * 0.21 + dt * 3; pv.disc.material.opacity = clamp((plane.rpm - 900) / 2200, 0, shot ? 0.2 : 0.4); }
      for (const s of world.spin) s.obj.rotation[s.axis || 'z'] -= s.rate * dt * 2;
      world.flag?.wave(tAll);
      world.rings.forEach(g => { if (g.state !== 'hit') { g.mesh.matrix.copy(g.base); g.mesh.matrix.multiply(new THREE.Matrix4().makeRotationX(Math.sin(tAll * 2.4) * 0.05)); } else if (g.pop < 1.5) { g.pop += dt; const s = 1 + 0.09 * Math.exp(-4 * g.pop) * Math.sin(g.pop * 22); g.mesh.matrix.copy(g.base).multiply(new THREE.Matrix4().makeScale(1, s, s)); } });
      puffs.step(pdt);
      world.seaTime.value = tAll;
      // The smoke trail: separate fluffy puffs that drop away below and behind the plane, spaced so the
      // world shows between them. Puffs near the camera or in its line of sight to the plane fade out.
      trailT -= dt;
      if (state === 'flying' && !free.active && !mission.over && !past && !mission.noTrail && !plane.contact.wheel && plane.agl > 3 && plane.spool > 0.25 && trailT <= 0 && !(plane.cfg.jet && plane.alt > 300)) {   // a jet above the clouds leaves nothing until its long white trail begins (view/jetView.js)
        trailT = Math.max(0.12, 9 / Math.max(plane.speed, 1));   // about one puff every 9 m
        const f = P.fwd, u = P.bup, w = P.up;
        tmp.set(P.p.x - f.x * 3.6 - u.x * 0.9, P.p.y - f.y * 3.6 - u.y * 0.9, P.p.z - f.z * 3.6 - u.z * 0.9);
        const vel = new THREE.Vector3(plane.v.x * 0.12 - w.x * 1.5 + (fxr() - 0.5) * 0.8, plane.v.y * 0.12 - w.y * 1.5 + (fxr() - 0.5) * 0.8, plane.v.z * 0.12 - w.z * 1.5 + (fxr() - 0.5) * 0.8);
        trail.spawn(tmp, vel, '#ffffff', 1.5 + fxr() * 0.7, 2.8, 1.25, new THREE.Vector3(-w.x * 1.6, -w.y * 1.6, -w.z * 1.6));
      }
      trail.step(pdt, { cam: camera.position, target: pv.group.position });
      decor.life.update(tAll, camera.position);
      if (state === 'flying' && !free.active && !mission.over && !past) {
        const f = P.fwd, u = P.bup;
        ex.set(P.p.x + f.x * 2.4 - u.x * 0.55, P.p.y + f.y * 2.4 - u.y * 0.55, P.p.z + f.z * 2.4 - u.z * 0.55);
        if (!plane.cfg.jet && (exhaust = Math.min(1.5, plane.spool > 0.04 ? exhaust + dt * 13 : 0)) >= 1) {   // as many puffs a second at any frame rate (the jet has its fire instead: view/jetTail.js)
          exhaust--;
          const cough = plane.misfire > 0 || plane.engine < 0.6 || plane.temp > 245 || plane.wear > 0.2;
          tmp.set(-f.x * 4 + plane.v.x * 0.3, -f.y * 4 + plane.v.y * 0.3, -f.z * 4 + plane.v.z * 0.3);
          puffs.spawn(ex, tmp, cough ? '#8f8a86' : '#ece6da', cough ? 0.26 : 0.1 + plane.spool * 0.06, 0.55, cough ? 1.4 : 1.1);
        }
        if (plane.contact.wheel && plane.speed > 7) moments.roll(dt, wheelsOf(P), V3(plane.v), rolls ||= landOf(plane)); else rolls = null;
        // Low over the water, the sand or the snow; and through a waterfall's spray.
        if (plane.agl < 9 && !plane.contact.wheel) { if ((overT -= dt) < 0) { overT = 0.12; over = groundOf(pv.group.position); } skimming = moments.skim(dt, pv.group.position, V3(plane.v), over, plane.agl); } else skimming = 0;
        if ((drenched -= dt) < 0 && falls.touch(pv.group.position)) { drenched = 1.2; moments.drench(pv.group.position.clone(), V3(plane.v)); sound.play('splash', 0.35, 1.5); }
      }
      if (state === 'flying') engineCam.frame(plane, free.active ? 0 : pdt);
    }

    if (skyPreview.active) {
      tAll += dt;
      skyPreview.update(dt);
    } else if (flight) {
      // the rocket game has set the camera
    } else if (free.active) {
      sky.tick(tAll); free.update(dt); xcard.update(dt);   // the clock first: the camera rides along with the Moon
    } else if (state === 'garage') { tAll += dt; space.t -= dt * 0.96; indoors.frame(dt, tAll);   /* in here the sun all but stands still */   // the garage and its lessons (src/garage)
    } else if (state === 'opening') {
      opening.update(dt * (opening.rate || 1)); if (tilt > 0) { tilt = Math.max(0, tilt - dt * 0.7); turnAway(tilt * tilt * (3 - 2 * tilt)); } if (!opening.quick && !paper && opening.t >= PAPER) paperPlane(); if (opening.t >= HAND_OVER) endOpening();
      const t = opening.t, on = opening.quick ? [] : CAPTIONS.filter(([a, b]) => t >= a && t < b);
      $('ctitle').className = on.some(c => c[3] === 'title') ? 'on' + (on.some(c => c[3] === 'sub') ? ' sub' : '') : '';
      narrator.tick(dt); const note = on.find(c => c[3] === 'tell'), el = $('caption');
      if (note && el.dataset.id !== note[2]) { el.dataset.id = note[2]; el.innerHTML = `${face('beto')}<span>${narrator.say(note[2])}</span>`; }
      el.classList.toggle('on', !!note);
    } else if (state === 'title') { opening.update(opening.t < 5 ? dt * 0.15 : 0); turnAway(1); }   // the Earth stands above the title card, on a sideways phone beside it
    else if (past) mission.view.film(mission, camera, dt, P);
    else if (state === 'flying' && (through = mission.view?.eye?.(mission, camera, dt, P))) { if (through !== 'keep') cam.ready = false; }   // a flight that looks through a camera of its own (view/trips/aurora.js; 'keep': it moves the ordinary one along itself, usa.js)
    else if (shot) {   // whatever goes wrong with the film, the flight goes on, with the normal camera
      try { film.update(paused ? 0 : dt, P, pv.group.position, () => mission.target()); document.body.classList.toggle('steer', film.steering); if (!Number.isFinite(camera.position.x + camera.quaternion.x)) throw new Error('no place for the camera'); }
      catch (e) { console.error('movie camera:', e); movie(false); movieLive(); cam.update(dt, P); }
    }
    else { cam.toward = hush() && !mission.over && !mission.busy ? mission.skyWay?.aim : null; cam.high = state === 'flying' && plane.cfg?.jet && !plane.lit && !plane.contact.wheel ? smooth(1.0, 1.3, plane.alt / plane.cfg.outAlt) : 0; cam.tow = state === 'flying' && !mission.over && mission.towCam ? mission.towCam(camera.aspect) : null; cam.update(dt, moments.wreck && !past ? Object.create(P, { p: { value: pv.group.position } }) : P); }   // the jet's fire is out and it coasts: look down at the round Earth
    if (shake > 0) { shake -= dt; const q = quake(shake, Math.max(0, shake) * 0.5); camera.position.x += q[0]; camera.position.y += q[1]; camera.position.z += q[2]; }
    const lit = (hush() || quiet.on && sim.arrows) && state === 'flying' && !free.active && !past; skyPath.show(lit); if (lit && !paused) skyPath.update(dt, P, mission, camera, mission.goalAfter?.()); if (hush() && mission === missions.m1) world.rings.forEach((r, i) => { r.mesh.visible = !mission.school && i < mission.next + 2 && (i >= mission.next || r.state === 'hit' && r.pop < 1.5 || r.state === 'miss' && i === mission.next - 1); });   // only the next ones: the hoops of the way home stand right beside those of the way out
    if (!flight && state !== 'garage') arrows.update(P, camera.position);
    terrain.update(camera.position); falls.update(dt, camera.position, world.sunDir); sound.loopTo('falls', paused || !['flying', 'title', 'rocket'].includes(state) ? 0 : 0.42 * falls.near, 1, 0.25);
    const calt = camera.position.length() - R;
    const far = Math.max(9000, calt + 2 * R + 6000), near = state === 'garage' ? indoors.near : flight && rocket.near ? rocket.near : Math.max(0.4, Math.min(calt * 0.02, camera.position.distanceTo(P.p) - 6.5));   // a far-off camera needs a far near plane, or sea and sea floor flicker; but it must not cut the plane open
    if (camera.far !== far || camera.near !== near) { camera.far = far; camera.near = near; camera.updateProjectionMatrix(); }
    // Update the volumetric sky/space uniforms & altitude-coupled lights, plus shadow box following the plane.
    if (flight) rocket.syncClock();
    sky.update(camera, world, tAll);
    const light = world.light;
    const box = state === 'garage' ? indoors.box || 14 : flight ? rocket.box : 80, sc = light.shadow.camera; if (sc.right !== box) { sc.left = sc.bottom = -box; sc.right = sc.top = box; sc.updateProjectionMatrix(); }   // close up, shadows need a finer map
    light.shadow.bias = state === 'garage' ? -0.00004 : -0.0005; light.shadow.normalBias = state === 'garage' ? 0.02 : 0.06;   // indoors the coarse ones let the sun leak in along the walls
    if (flight) light.target.position.copy(rocket.shade);
    else if (state === 'garage') light.target.position.copy(indoors.focus);
    else if (free.active) light.target.position.copy(free.up).multiplyScalar(R + free.ground());   // shadows where the explorer looks
    else light.target.position.set(P.p.x, P.p.y, P.p.z);
    light.position.copy(world.sunDir).multiplyScalar(450).add(light.target.position);
    light.target.updateMatrixWorld();

    if (state === 'flying') {
      hud.update(plane, mission, input);
      if (!hush()) hud.aim(P, mission.over || mission.busy ? null : mission.target(), camera, tmp); if (quiet.on && !paused && !free.active) { quiet.over(hud.place, mission); quiet.update(dt, P, mission, camera, tmp, !narrator.over); }
      if (!mission.over) {
        if (bestMoment[stepId] ? bestMoment[stepId]() : mission.best?.(plane)) photo();
        // Thin air: up high the engine can't get enough air and starts to cough. Say so once, then give the
        // mission note back when the plane is low enough to breathe again.
        thinT = plane.starving ? Math.min(thinT + dt, 2) : Math.max(thinT - dt, 0);
        // The same for the other warnings (engine heat, fuel, cut-out, wing load): each must last a moment to show.
        const a = alertNow();
        if (a !== alertCand) { alertCand = a; alertT = 0; } else alertT += dt;
        if (alertCand !== alert && alertT > (alertCand ? 0.4 : 0.8)) {
          alert = alertCand; thin = !!alert;
          if (hush()) quiet.warn(alert); else if (alert) { hud.note(ALERTS[alert]()); if (alert !== 'thin' && alert !== 'bend') sound.play('click', 0.6); }
          else if (lastNote) hud.note(lastNote, lastWho);
        }
        sound.engine(plane.rpm, plane.spool, plane.speed, !paused && !free.active, film.live ? film.sound : undefined);
        // The ground below: birdsong over land, surf over water.
        const u = plane.up, low = 1 - smooth(25, 110, plane.agl), wet = heightDir(u.x, u.y, u.z) < WATER;
        const still = paused || free.active;
        sound.ambience(wet || still ? 0 : low * (1 - falls.near), still || !wet ? 0 : low * (1 - 0.6 * falls.near) + 0.8 * skimming);
      }
    }
    night.update(camera, world.sunDir, renderer);
    landShadow.update(camera, world.sunDir, now / 1000, R);   // the mountains' own shadows (farShadow.js)
    if (!flight) { moon.eager = free.active; moon.update(camera, dt); }   // rocket flights draw their own Moon
    gate.work();   // what will be needed soon, drawn ahead
    looks.render(scene, camera);
    if (!flight && moon.on) looks.overlay(moon.scene, moon.cam, { vac: 1 });
    if (state === 'flying' && !free.active) mission.view?.after?.(renderer, camera);   // … and what it does with the finished picture
    if (state === 'flying' && !free.active && !film.live) engineCam.draw(world.sunDir);
    if (flight) rocket.draw();   // in space: the ship, the Moon and whatever floats about, in front of the planet
    album.tick(renderer.domElement); gate.tick(melt.held || !window.__game.drawn ? Infinity : 1); melt.tick(); if (!window.__game.drawn && !gate.was) { window.__game.drawn = true; forgetful(); }   // until then index.html mends a mix of old and new files (`mend`)
  }

  // Out of sight: no sound, and a flight waits on its pause card until the player is back. A phone may put the sound to sleep by itself (a call): the next tap wakes it.
  const wait = () => { if (auto) return; if (state === 'flying') pause(true); else if (state === 'rocket' && !rocket.bookOpen) rocket.pause(true); };
  const rest = () => { if (document.hidden && window.__game.drawn) keep(); const off = document.hidden || upright.matches; sound.sleep(off); if (off) wait(); };
  document.addEventListener('visibilitychange', rest); upright.addEventListener('change', rest); rest();
  // The system can take the graphics away, mostly from a game in the background. They come back by themselves, and what lived in them starts afresh (garage/air.js, anime/volume.js). If they don't within 6 seconds that the player sees, the page starts again.
  let dark = 0; const again = n => { dark = setTimeout(() => document.hidden ? again(0) : n < 5 ? again(n + 1) : location.reload(), 1000); };
  $('view').addEventListener('webglcontextlost', () => { wait(); clearTimeout(dark); again(0); }); $('view').addEventListener('webglcontextrestored', () => clearTimeout(dark));
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => sound.wake(), { passive: true });

  say('Mixing the paint…'); await looks.ready;
  mission.start(plane);
  cam.cue('orbit');
  resize();
  state = 'title'; hud.show('start');
  const want = params.get('go');
  if (params.has('model')) { clearScreens(); pv.group.visible = false; indoors = new ModelView({ scene, camera, params }); state = 'garage'; if (params.has('time')) { sky.setTime(+params.get('time')); space.t = tOfClock(355, +params.get('time')); } }   // ?model=name: look at one model (garage/modelView.js)
  else if (auto && !LOOSE.includes(want) && (!want || !stepOf(want) || stepOf(want).kind === 'plane')) begin(false, want || 'm1');   // the test pilot; rocket flights have their own (legs/*.js)
  else if (want === 'on') goOn();   // ?go=on: where the last game was left
  else if (params.has('go')) go(want, { direct: true });   // ?go=m5, ?go=piston, ?go=map: straight to a step
  else if (skyMode) {
    hud.show('start', false);
    skyPreview.enable(params.get('sky') || '1');
    skyPreview.mountUI();
  } else if (params.has('land')) {   // land look panel (dev tool): explore mode with sliders for ground, palette and sea
    free.lockable = false;   // the sliders need the mouse: hold a button to look
    import('./view/landPanel.js').then(m => m.landPanel({ free, explore, terrain, sky })).catch(e => console.error(e));
  }
  // Title screen backdrop: the tiny Earth from space, turning slowly.
  if (state !== 'opening') opening.t = 0; opening.update(0);
  requestAnimationFrame(frame); begun = performance.now(); const shown = () => { if (window.__game.drawn || performance.now() - begun > 8000) $('loading')?.remove(); else requestAnimationFrame(shown); }; requestAnimationFrame(shown);   // the loading card stays until the first picture is there and complete: its shaders take a moment

  // Installed as an app, the game fetches the rest of its files in the background, so that it also plays without a network (sw.js).
  try {
    const app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { if (app && !navigator.connection?.saveData) setTimeout(() => r.active?.postMessage('fill'), 40000); }).catch(() => {});
  } catch {}
}

boot().catch(e => { console.error(e); if (window.mend) window.mend(e.message); else say('Something broke: ' + e.message); });   // mend: index.html
