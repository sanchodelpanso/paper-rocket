// Paper Rocket. Boots physics, builds the toy planet, and runs the loop: title, opening, the journey map, garage, plane
// missions and rockets. go(step) opens any step of the journey (game/steps.js).
import * as THREE from 'three';
import './view/chunks.js';   // first: keeps a copy of three.js's own lighting code before the game patches it
import { loadPhysics, Physics, PlaneSim, STEP } from './sim/physics3d.js';
import { drawnPlane } from './view/drawnPlane.js';
import { M1, R, clamp, dirOf, dirOfGeo, setEarth, smooth } from './sim/planet.js';
import { Mission1 } from './game/mission1.js';
import { progress } from './game/progress.js';
import { album } from './game/album.js';
import { stepOf, nextOf } from './game/steps.js';
import { autopilot } from './game/autopilot.js';
import { initMaterials, rng, INK, mats } from './view/toy.js';
import { Terrain } from './view/terrain.js';
import { buildWorld3d, paintRing } from './view/world3d.js';
import { buildPlane, loadRacer } from './view/plane.js';
import { ChaseCam } from './view/chase.js';
import { Cinema } from './view/cinema.js';
import { paintPlane } from './view/paint.js';
import { paintOf } from './game/paints.js';
import { Puffs, cloudPuffs } from './view/fx.js';
import { ForceArrows3d } from './view/fx3d.js';
import { Hud } from './ui/hud.js';
import { Journey } from './ui/journey.js';
import { Cards } from './ui/cards.js';
import { planeMissions } from './game/planeMissions.js';
import { RocketGame } from './game/rocketGame.js';
import { buildJet } from './view/jetView.js';
import { Input } from './platform/input.js';
import { Sound } from './platform/audio.js';
import { Assets } from './platform/assets.js';
import { Opening, CAPTIONS, HAND_OVER } from './view/opening.js';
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
import { readTileMeshes } from './sim/tileMesh.js';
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
const say = t => { const m = $('loadmsg'); if (m) m.textContent = t; };
const coarse = matchMedia('(pointer: coarse)').matches;
const V3 = o => new THREE.Vector3(o.x, o.y, o.z);
// How to fly, for the map's help card (ui/journey.js splits it at the dots).
const HOWTO = coarse
  ? 'Left: throttle lever. Right: thumb stick. Drag up to climb, down to dive, sideways to turn. Let go and the wings level out.'
  : 'Shift / X: throttle (keep holding Shift at 100% to boost: watch the engine heat) · W / S or ↑ / ↓: push / pull the stick (nose down / up; Y flips it) · A / D or ← / →: roll · Q / E: rudder · G: gear · F: flaps · B: brakes · H: helpers · V: forces · I: engine · M: movie camera · C: explore · P: pause. A gamepad works too. Let go and the wings level out.';

async function boot() {
  installBend();
  say('Waking up the physics…');
  const assets = new Assets();
  const mountains = fetch('assets/terrain/andes.bin').then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && readTileMeshes(b)).catch(() => null);   // optional: without it the Andes use the plain grids
  const [earth, meshes] = await Promise.all([fetch('assets/earth.json').then(r => r.json()), mountains, loadPhysics(), assets.load()]);
  if (meshes) setTileMeshes(meshes);
  setEarth(Uint8Array.from(atob(earth.data), c => c.charCodeAt(0)));   // also draws the lakes and rivers (inland.js)
  const settling = settlements();   // towns and highways, planned ahead (npm run settle) or in a worker meanwhile
  say('Building the tiny Earth…');
  await new Promise(r => setTimeout(r, 30));

  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.75));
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
  const decor = buildDecor(scene, models, facadeTex, await settling);
  setInlandMap(inland);   // after the decor: the river mouths are fitted to the ground as it is drawn
  const world = buildWorld3d(scene, { crops: cropsTex, models, taken: d => decor.clears.has(d, true) });
  if (waterTex) world.setRipples(waterTex);
  const terrain = new Terrain(scene, decor, models);
  const landShadow = new FarShadow(renderer, scene);
  const night = buildNightLights(scene, decor);   // windows, city lights and town glow after sunset
  world.light.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  let pv = buildPlane(await loadRacer()); scene.add(pv.group);
  const craft = { racer: pv };   // what is flown: the racer, or the jet (made when it is first needed)
  const paint = () => { for (const k in craft) paintPlane(craft[k].group, paintOf(progress.get('paint', 'red'))); };   // the paint chosen in the passport
  paint();
  const puffs = new Puffs(scene), trail = new Puffs(scene, 36, cloudPuffs(), { drag: 0.6, clearView: true, vertexColors: true, glow: '#e6ecf3', glowK: 0.62 }), arrows = new ForceArrows3d(scene);
  const cam = new ChaseCam(camera), film = new Cinema(camera, { fog: p => (looks.name === 'anime' && looks.anime?.clouds?.thick?.(p)) || 0 });   // film: the movie camera (M)
  const opening = new Opening(camera);
  const sky = new SkySpacePipeline(renderer, { resolutionScale: 0.5 });
  const skyPreview = new SkyPreview(camera, world, sky);
  const looks = new Looks(sky, { renderer, world, terrain, decor, flyer: () => (state === 'rocket' ? { at: rocket.shade, size: 1.2 } : state === 'flying' && !free.active ? { at: pv.group.position, size: 1 } : null) });   // which art direction draws the world: classic, or the painted one (src/anime)

  const phys = new Physics(), plane = new PlaneSim(phys);
  let seen = null;   // the plane between two steps of the physics: what is drawn (view/drawnPlane.js)
  const hud = new Hud(), input = new Input(), sound = new Sound(); assets.sound = sound;
  // The plane missions, by step. `mission` is the one being flown, `stepId` the step of the journey we are on.
  const missions = { m1: new Mission1(), ...planeMissions({ scene, models, decor, world, plane }) };
  let mission = missions.m1, stepId = 'm1';
  const free = new FreeCam(camera, $('view'), input), xcard = new ExploreCard(free, coarse), moon = new MoonStage(sky);   // moon: its ground, seen from closer than 30 km
  sound.load();
  const fxr = rng(99);

  let lastNote = '', thin = false, thinT = 0, alert = null, alertCand = null, alertT = 0;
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
  const onMission = (type, d) => {
    if (type === 'note') { lastNote = (coarse && d.touch ? d.touch : d.note).replace('{up}', input.upKey); if (!thin) hud.note(lastNote); }
    if (type === 'ring') {
      if (mission === missions.m1) paintRing(world.rings[d.i], d.ok ? 'hit' : 'miss');
      if (d.ok) {
        sound.play('hoop', 0.7) || sound.blip(660, 1320, 0.25);
        const g = d.hoop, dd = dirOfGeo(g.lat, g.lon), c = new THREE.Vector3(dd[0], dd[1], dd[2]).multiplyScalar(R + g.alt);
        for (let i = 0; i < 30; i++) puffs.spawn(c, new THREE.Vector3((fxr() - 0.5) * 18, (fxr() - 0.5) * 18, (fxr() - 0.5) * 18), [INK.gold, INK.red, INK.cream, '#3d8fd6'][i % 4], 0.26, 1.3, 0.3);
      } else sound.play('miss', 0.5) || sound.blip(400, 260, 0.2, 'square', 0.12);
    }
    if (type === 'checkpoint') { sound.play('checkpoint', 0.6) || sound.blip(520, 780, 0.15); iced = tAll; }
    if (type === 'takeoff') sound.play('takeoff', 0.45) || sound.blip(500, 900, 0.2);
    if (type === 'touchdown') sound.play('touchdown', 0.7) || sound.blip(300, 420, 0.12, 'sine', 0.2);
    if (type === 'fail') {
      failAt = performance.now(); shake = 0.6; sound.play('crash', 0.9) || sound.crunch(); sound.quiet(); cam.cue('crash');
      const c = V3(plane.p);
      for (let i = 0; i < 34; i++) puffs.spawn(c, new THREE.Vector3((fxr() - 0.5) * 14, (fxr() - 0.5) * 14, (fxr() - 0.5) * 14), [INK.red, INK.cream, '#cfc6b3'][i % 3], 0.6, 1.4, 0.4);
    }
    if (type === 'done') {
      const id = stepId, had = { ...progress.stamps(id) }; progress.award(id, d, d.best, d.rule); cam.cue('orbit'); assets.stop(); sound.play('win', 0.8) || sound.blip(520, 1040, 0.35);
      setTimeout(() => { if (state !== 'flying' || stepId !== id) return; state = 'menu'; sound.quiet(); showResult({ step: stepOf(id), got: d, had, stats: mission.stats ? mission.stats(d) : hud.stats1(d), pics: album.of(id) }); }, 1800);
    }
  };
  for (const m of Object.values(missions)) m.on(onMission);
  hud.onBeat = now => { sound.play(now ? 'beep' : 'tick', now ? 0.8 : 0.7); };   // the count-in of Match Day's button
  // A picture for the album (game/album.js), one per flight: over the ice, where the propeller gasps, on top of the leap.
  const photo = (wait = 0) => { if (!album.shot) album.ask(stepId, wait, () => { const p = V3((mission.past ? mission.view.ghost : plane).p).project(camera); return [(p.x + 1) / 2, (1 - p.y) / 2]; }); };
  let iced = 0;   // when the turn hoop over the ice was passed
  const bestMoment = { boca: () => mission.past && mission.tv?.t > 3.4, m1: () => iced && (Math.abs(plane.bank) > 32 || tAll > iced + 6), m2: () => mission.next >= 6 && plane.alt > 300, m3: () => plane.cfg?.jet && !plane.lit && plane.alt > 680 && V3(plane.v).dot(V3(plane.up)) < 3 };

  // ---------- The journey: one step at a time ----------
  // One switch for the sound, wherever its button is. It is remembered.
  function toggleSound(m = !sound.muted) { sound.setMuted(m); progress.set('quiet', m); for (const b of document.querySelectorAll('#bSound, [data-a=sound], [data-t=sound]')) b.setAttribute('aria-pressed', !m); return m; }
  if (progress.get('quiet')) toggleSound(true);
  const cards = new Cards({ sound });
  const engineCam = new EngineCam({ renderer, looks });   // the running engine in its window (key I)
  const melt = new Melt(renderer.domElement);
  const garage = new Garage({ renderer, melt, canvas: $('view'), scene, camera, looks, world, sound, assets, cards, progress, toggleSound, onExit: where => go(where), setHour: h => { if (!params.has('time')) { sky.setTime(h); space.t = tOfClock(355, h); } } });   // the lessons in 3D
  const journey = new Journey({ progress, sound, onGo: go, onOpening: playOpening, onExplore: () => { toTitle(); explore(true); }, onFree: kind => freeFlight(kind), howto: () => HOWTO });
  const rocket = new RocketGame({ renderer, scene, camera, world, terrain, decor, sky, input, sound, assets, puffs, trail, coarse, progress, cards, models, hud, moon, looks, toggleSound, onExit: where => go(where) });
  function clearScreens() {
    if (free.active) { free.active = false; free.hold = 0; free.release(); document.body.classList.remove('exploring'); }
    mission.leave?.();   // its kites or gates go with it; setMission brings them back
    sky.coverage = 0;
    for (const id of ['start', 'paused', 'cine', 'hud']) hud.show(id, false);
    cards.close(); if (state === 'map') journey.close((page, end) => melt.cover(page, end)); if (garage.active) garage.leave(); rocket.close(); opening.active = false; paused = false; sound.pause(false); sound.quiet(); document.body.classList.remove('rocket');
  }
  const LOOSE = ['own', 'lander', 'probe'], home = () => (stepOf(stepId) ? 'map' : 'shelf');   // free flights that are no step of the journey · where a flight goes back to
  // Open a step of the journey ('m1', 'tunnel'...), a free flight, the 'map', its 'shelf' or the 'title'. The old scene melts into the new one.
  function go(id, opts) { return melt.ask(() => goNow(id, opts)); }
  function goNow(id, opts) {
    const landed = state === 'flying' || state === 'rocket'; clearScreens(); sound.start();
    if (id === 'title') return toTitle(); if (id === 'shelf') return openMap({ shelf: true }); if (id === 'garage') return intoGarage(opts);
    if (LOOSE.includes(id)) { state = 'rocket'; document.body.classList.add('rocket'); const up = rocket.open(id, opts); resize(); return up; }
    if (missions[id] && !stepOf(id)) return begin(false, id);   // 'free' and 'freejet': the racer and the jet without a mission
    const s = stepOf(id); if (!s) return openMap(opts);
    stepId = id;
    if (hasLesson(id) && !opts?.direct && (landed || garage.unseen(id))) return intoGarage({ step: id });   // after a flight, and when a machine is new, the lesson begins at the machine it is about
    if (hasLesson(id)) { state = 'garage'; indoors = garage; toGarage(); return garage.open(id).catch(e => { console.error(e); openMap(); }); }
    if (s.kind === 'plane') { if (!missions[id]) return openMap(); return begin(false, id); }
    state = 'rocket'; document.body.classList.add('rocket'); const up = rocket.open(id, opts); resize(); return up;
  }
  // The world as the garage needs it: a late sunny afternoon at home, the plane out of the way.
  function toGarage() { assets.play('lab'); setMission('m1'); mission.reset(false); mission.start(plane); pv.group.visible = false; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; } garage.resize(innerWidth, innerHeight); }
  function intoGarage(opts) { clearScreens(); state = 'garage'; indoors = garage; toGarage(); return garage.openHub(opts); }
  function openMap(opts = {}) { clearScreens(); state = 'map'; assets.play('lab'); melt.keep(journey.root); journey.open({ focus: stepId, ...opts }); }
  function turnAway(k) { if (camera.aspect > 1.9) camera.rotateY(k * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect * 0.52)); else camera.rotateX(-0.135 * k); }
  function toTitle() { clearScreens(); state = 'title'; opening.t = 0; opening.update(0); hud.show('start'); }
  // After Mission 13 (or with "let me try everything"): fly anything, no goals.
  function freeFlight(kind) { if (kind === 'racer' || kind === 'jet') return begin(false, kind === 'racer' ? 'free' : 'freejet'); go(kind === 'rocket' ? 'own' : kind); }
  function showResult(r) {
    const nx = nextOf(r.step.id);
    cards.result({ ...r, next: nx, onNext: () => go(nx.id), onAgain: () => begin(false), onMap: () => go('map') });
  }

  // ---------- Opening ----------
  function playOpening() {
    clearScreens(); hud.show('cine');
    sound.start(); assets.play('opening');
    setMission('m1'); mission.reset(false); mission.start(plane); world.rings.forEach(r => paintRing(r, 'open'));
    garage.prepare(); opening.start(); state = 'opening'; tilt = 1; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; }
  }
  function endOpening() {
    hud.show('cine', false); $('caption').classList.remove('on'); $('ctitle').className = '';
    opening.active = false; const first = !progress.seen('garage'); progress.seen('opening'); hud.show('cine', false);
    state = 'garage'; indoors = garage; toGarage(); garage.arrive({ first });   // one move, from space to the racer
  }
  // Those who know the film only fall and glide in.
  function comeIn() { if (!progress.d.seen.opening) return playOpening(); clearScreens(); hud.show('cine'); sound.start(); setMission('m1'); mission.reset(false); mission.start(plane); garage.prepare(); opening.start(true); state = 'opening'; tilt = 1; if (!params.has('time')) { sky.setTime(17.5); space.t = tOfClock(355, 17.5); pv.group.visible = false; } }
  let tilt = 0;   // how much of the title's turned-away view is left
  $('view').addEventListener('pointerdown', () => { if (state === 'opening' && opening.quick && opening.t > 1) endOpening(); });
  $('bBegin').onclick = comeIn;
  $('bSkip').onclick = endOpening;
  $('bSkipToFly').onclick = () => begin(false, 'm1');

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
      $('bBack').textContent = (state === 'flying' ? 'Back to the plane' : 'Back to the title') + (coarse ? '' : ' (C)');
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
    const m = missions[id] || missions.m1, kind = m.vehicle || 'racer'; if (mission !== m) mission.leave?.(); mission = m; if (missions[id]) stepId = id;
    if (!craft[kind]) { craft[kind] = buildJet(); scene.add(craft[kind].group); craft[kind].ready?.then(paint); }
    paint(); if (m.paint) paintPlane(craft[kind].group, m.paint); for (const k in craft) craft[k].group.visible = k === kind; pv = craft[kind] || craft.racer; pv.group.visible = true; plane.setKind?.(kind);
    for (const r of world.rings) r.mesh.visible = m === missions.m1; mission.enter?.(); hud.setMission(mission, stepOf(id));
  }
  function begin(fromCheckpoint, id = missions[stepId] ? stepId : 'm1') {
    clearScreens(); setMission(id); album.drop(); iced = 0;
    sound.start(); assets.play(mission.music || 'flight');
    mission.reset(fromCheckpoint);
    if (!params.has('time')) { sky.setTime(mission.hour); space.t = tOfClock(355, mission.hour); }   // every plane flight has its own hour, on 21 December (a Moon flight may have left the clock weeks later)
    sky.coverage = mission.clouds ?? 0;
    if (mission === missions.m1) world.rings.forEach((r, i) => paintRing(r, mission.rings[i]));
    mission.start(plane);
    input.throttle = plane.throttle; input.pitch = input.roll = input.yaw = 0; input.wheel = 0;
    pv.group.scale.set(1, 1, 1);
    cam.ready = false; cam.cue(fromCheckpoint ? 'chase' : 'intro'); movie(params.has('movie'), true);
    acc = 0; endShown = false; paused = false; thin = false; thinT = 0; alert = alertCand = null; alertT = 0;
    state = 'flying'; hud.show('hud'); sound.start(); sound.pause(false); resize();
  }
  function pause(p) {
    if (state !== 'flying' || mission.over || free.active) return;
    paused = p; hud.show('paused', p); sound.pause(p);
  }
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
  let filming = false; const movie = (on = !filming, sure = false) => { if (on && !sure && !flying()) return; filming = on; $('bMovie2').textContent = on ? 'Normal camera' : 'Movie camera'; if (on && paused) pause(false); }, cut = () => { if (film.live && !paused) film.next(); };
  $('bMovie').onclick = () => { movie(); $('bMovie').blur(); }; $('bMovie2').onclick = () => { movie(); if (paused) pause(false); }; input.bind('KeyN', cut); input.bind('Pad8', () => movie()); $('view').addEventListener('pointerdown', () => { if (mission.past && state === 'flying') mission.press(); else cut(); });
  $('filmkeys').innerHTML = coarse ? 'Tap the picture for the next shot' : '<b>M</b> back to the plane &nbsp; <b>N</b> next shot';
  // Called every frame: starts and stops it with the flight. After a crash or the landing the other camera goes on from where this one stood.
  function movieLive() {
    const on = filming && flying(); if (on === film.live) return on;
    document.body.classList.toggle('cinema', on); $('bMovie').setAttribute('aria-pressed', on);
    if (on) film.start(); else { film.stop(); cam.fit(camera.aspect); if (state === 'flying' && mission.over) { cam.pos.copy(camera.position); cam.look.set(plane.p.x, plane.p.y, plane.p.z); cam.ready = 'here'; } else cam.ready = false; }
    return on;
  }
  const gear = () => { if (flying() && plane.toggleGear()) sound.play('click', 0.5); };
  const flaps = () => { if (flying()) { plane.cycleFlaps(); sound.play('click', 0.5); } };
  const helpers = () => { plane.assist = !plane.assist; if (plane.assist) plane.autoGear = true; hud.note(plane.assist
    ? 'Helpers on: the wings level when you let go, turns are coordinated, the stall guard and auto gear are on.'
    : 'Helpers off: you fly it all yourself. Watch the stall, use the rudder (Q/E), and lower the gear (G) to land!'); };
  const invert = () => { const inv = input.toggleInvert(); hud.note(inv ? 'Stick flipped: W / ↑ now lifts the nose.' : 'Stick normal: W / ↑ pushes the nose down, S / ↓ pulls it up.'); };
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

  if (progress.count || progress.d.seen.opening) $('bBegin').textContent = 'Continue';

  const params = new URLSearchParams(location.search);
  let auto = params.has('auto');   // the test pilot flies (also __game.pilot = true)
  const skyMode = params.has('sky');
  const controls = () => {
    if (auto || mission.hands) { const a = (mission.autopilot || autopilot)(plane, mission); input.throttle = a.throttle; input.pitch = a.pitch; input.roll = a.roll; }
    plane.throttle = input.throttle; plane.pitch = input.pitch; plane.roll = input.roll; plane.yaw = input.yaw;
    plane.brake = !auto && !mission.hands && input.brake; plane.boost = !auto && !mission.hands && input.boost;
  };
  const simStep = () => {
    if ((streamT = (streamT + 1) % 60) === 0) phys.stream(plane.p.x, plane.p.y, plane.p.z);
    controls(); plane.preStep(STEP); phys.step(); plane.postStep(STEP); mission.tick(STEP, plane); seen?.step();
  };
  // Fast-forward for automated checks: step the simulation without drawing.
  const ff = sec => { for (let i = 0; i < sec / STEP && !mission.over; i++) simStep(); cam.ready = false; cam.cue('chase'); tAll += sec; };
  window.__game = { renderer, looks, melt, landShadow, plane, get mission() { return mission; }, missions, go, rocket, journey, cards, progress, begin, ff, input, trail, world, camera, scene, cam, film, movie, opening, sky, skyPreview, playOpening, endOpening, sound, assets, decor, terrain, night, moon, free, explore, get pv() { return pv; }, get state() { return state; }, get indoors() { return indoors; }, set pilot(on) { auto = on; rocket.auto = on; } };

  // ---------- Loop ----------
  let last = performance.now(), tAll = 0, replay = false;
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
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const shot = movieLive(); if (state === 'map') { window.__game.drawn = true; return; }   // paper only: the planet rests
    const flight = state === 'rocket';
    if (flight) tAll += rocket.update(dt);
    if (state === 'flying' && !paused && !free.active) {
      if (!mission.over) {
        input.update(dt);
        acc += dt;
        while (acc >= STEP) { simStep(); acc -= STEP; if (mission.over) break; }
      } else if (mission.fail && !endShown && now - failAt > 1400) {
        endShown = true;
        cards.fail({ step: stepOf(stepId), title: mission.title, ...mission.fail, onRetry: mission.checkpoint ? () => begin(true) : null, onRestart: () => begin(false), onMap: () => go(home()) });
      }
      tAll += dt;
    }
    const real = (seen ||= drawnPlane(plane)).at(acc / STEP);   // where it is now, not at the last physics step: or it trembles
    mission.blend = acc / STEP; mission.paused = paused || free.active; const past = state === 'flying' && !free.active && mission.past, P = past ? mission.view.pose(mission, real) : real;   // past: Match Day shows the last seconds again
    if (state === 'flying' && !free.active && !mission.over && mission.pace && !params.has('time')) space.t = tOfClock(355, mission.hour);   // its day waits for a slow flyer
    if (!!past !== replay) { replay = !!past; document.body.classList.toggle('replay', replay); document.body.classList.toggle('cinema', replay || film.live); $('replay').querySelector('span').textContent = coarse ? 'Tap to go on' : 'Space to go on'; if (!replay) { mission.view.filming = false; cam.fit(camera.aspect); cam.ready = false; cam.cue('chase'); } }
    pv.group.position.set(P.p.x, P.p.y, P.p.z);
    pv.group.quaternion.set(P.q.x, P.q.y, P.q.z, P.q.w);
    pv.animate(P, dt);   // ailerons, elevator and rudder follow the controls
    if (mission.fail && state !== 'rocket') pv.group.scale.set(1, 0.8, 0.92);
    mission.animate?.(tAll, dt, P, camera);

    // Animation: propeller, wind pump, flag, hoops, clouds and puffs.
    if (state === 'opening' || state === 'title' || (free.active && state === 'flying')) tAll += dt;
    if (!paused) {
      const pdt = dt;
      if (pv.blades) { pv.blades.rotation.x += (plane.rpm / 60) * Math.PI * 2 * dt * 0.21 + dt * 3; pv.disc.material.opacity = clamp((plane.rpm - 900) / 2200, 0, shot ? 0.2 : 0.4); }
      for (const s of world.spin) s.obj.rotation[s.axis || 'z'] -= s.rate * dt * 2;
      world.flag?.wave(tAll);
      world.rings.forEach(g => { if (g.state !== 'hit') { g.mesh.matrix.copy(g.base); g.mesh.matrix.multiply(new THREE.Matrix4().makeRotationX(Math.sin(tAll * 2.4) * 0.05)); } });
      puffs.step(pdt);
      world.seaTime.value = tAll;
      // The smoke trail: separate fluffy puffs that drop away below and behind the plane, spaced so the
      // world shows between them. Puffs near the camera or in its line of sight to the plane fade out.
      trailT -= dt;
      if (state === 'flying' && !free.active && !mission.over && !past && !plane.contact.wheel && plane.agl > 3 && plane.spool > 0.25 && trailT <= 0) {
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
        if (plane.spool > 0.04 && fxr() < 0.22) {
          const cough = plane.misfire > 0 || plane.engine < 0.6 || plane.temp > 245 || plane.wear > 0.2;
          tmp.set(-f.x * 4 + plane.v.x * 0.3, -f.y * 4 + plane.v.y * 0.3, -f.z * 4 + plane.v.z * 0.3);
          puffs.spawn(ex, tmp, cough ? '#8f8a86' : '#ece6da', cough ? 0.26 : 0.1 + plane.spool * 0.06, 0.55, cough ? 1.4 : 1.1);
        }
        if (plane.contact.wheel && plane.speed > 7 && fxr() < 0.12) {
          const up = P.up;
          tmp.set(P.p.x - up.x * 1.6 + f.x * 0.9, P.p.y - up.y * 1.6 + f.y * 0.9, P.p.z - up.z * 1.6 + f.z * 0.9);
          puffs.spawn(tmp, new THREE.Vector3(-plane.v.x * 0.15 + up.x * 2, -plane.v.y * 0.15 + up.y * 2, -plane.v.z * 0.15 + up.z * 2), '#e8dcc0', 0.2 + fxr() * 0.25, 0.5, 1.2);
        }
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
      opening.update(dt * (opening.rate || 1)); if (tilt > 0) { tilt = Math.max(0, tilt - dt * 0.7); turnAway(tilt * tilt * (3 - 2 * tilt)); } if (opening.t >= HAND_OVER) endOpening();
      const t = opening.t, on = opening.quick ? [] : CAPTIONS.filter(([a, b]) => t >= a && t < b);
      $('ctitle').className = on.some(c => c[3] === 'title') ? 'on' + (on.some(c => c[3] === 'sub') ? ' sub' : '') : '';
      const note = on.find(c => c[3] === 'note'), el = $('caption');
      if (note && el.textContent !== note[2]) { el.textContent = note[2]; }
      el.classList.toggle('on', !!note);
    } else if (state === 'title') { opening.update(opening.t < 5 ? dt * 0.15 : 0); turnAway(1); }   // the Earth stands above the title card, on a sideways phone beside it
    else if (past) mission.view.film(mission, camera, dt, P);
    else if (shot) {   // whatever goes wrong with the film, the flight goes on, with the normal camera
      try { film.update(paused ? 0 : dt, P, pv.group.position, () => mission.target()); document.body.classList.toggle('steer', film.steering); if (!Number.isFinite(camera.position.x + camera.quaternion.x)) throw new Error('no place for the camera'); }
      catch (e) { console.error('movie camera:', e); movie(false); movieLive(); cam.update(dt, P); }
    }
    else { cam.high = state === 'flying' && plane.cfg?.jet && !plane.lit && !plane.contact.wheel ? smooth(640, 860, plane.alt) : 0; cam.tow = state === 'flying' && !mission.over && mission.towCam ? mission.towCam(camera.aspect) : null; cam.update(dt, P); }   // the jet's fire is out and it coasts: look down at the round Earth
    if (shake > 0) { shake -= dt; camera.position.x += (fxr() - 0.5) * shake; camera.position.y += (fxr() - 0.5) * shake; camera.position.z += (fxr() - 0.5) * shake; }
    if (!flight && state !== 'garage') arrows.update(P, camera.position);
    terrain.update(camera.position);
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
      hud.aim(P, mission.over ? null : mission.target(), camera, tmp);
      if (!mission.over) {
        if (bestMoment[stepId]?.()) photo();
        // Thin air: up high the engine can't get enough air and starts to cough. Say so once, then give the
        // mission note back when the plane is low enough to breathe again.
        thinT = plane.starving ? Math.min(thinT + dt, 2) : Math.max(thinT - dt, 0);
        // The same for the other warnings (engine heat, fuel, cut-out, wing load): each must last a moment to show.
        const a = alertNow();
        if (a !== alertCand) { alertCand = a; alertT = 0; } else alertT += dt;
        if (alertCand !== alert && alertT > (alertCand ? 0.4 : 0.8)) {
          alert = alertCand; thin = !!alert;
          if (alert) { hud.note(ALERTS[alert]()); if (alert !== 'thin' && alert !== 'bend') sound.play('click', 0.6); }
          else if (lastNote) hud.note(lastNote);
        }
        sound.engine(plane.rpm, plane.spool, plane.speed, !paused && !free.active, film.live ? film.sound : undefined);
        // The ground below: birdsong over land, surf over water.
        const u = plane.up, low = 1 - smooth(25, 110, plane.agl), wet = heightDir(u.x, u.y, u.z) < WATER;
        const quiet = paused || free.active;
        sound.ambience(wet || quiet ? 0 : low, wet && !quiet ? low : 0);
      }
    }
    night.update(camera, world.sunDir, renderer);
    landShadow.update(camera, world.sunDir, now / 1000, R);   // the mountains' own shadows (farShadow.js)
    if (!flight) { moon.eager = free.active; moon.update(camera, dt); }   // rocket flights draw their own Moon
    looks.render(scene, camera);
    if (!flight && moon.on) looks.overlay(moon.scene, moon.cam, { vac: 1 });
    if (state === 'flying' && !free.active && !film.live) engineCam.draw(world.sunDir);
    if (flight) rocket.draw();   // in space: the ship, the Moon and whatever floats about, in front of the planet
    album.tick(renderer.domElement); melt.tick(); window.__game.drawn = true;   // until then index.html mends a mix of old and new files (`mend`)
  }

  // Out of sight: no sound, and a flight waits on its pause card until the player is back. A phone may put the sound to sleep by itself (a call): the next tap wakes it.
  const wait = () => { if (auto) return; if (state === 'flying') pause(true); else if (state === 'rocket' && !rocket.bookOpen) rocket.pause(true); };
  const rest = () => { const off = document.hidden || upright.matches; sound.sleep(off); if (off) wait(); };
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
  opening.t = 0; opening.update(0);
  requestAnimationFrame(frame); requestAnimationFrame(() => requestAnimationFrame(() => $('loading')?.remove()));   // the loading card stays until the first picture is there: its shaders take a moment

  // Installed as an app, the game fetches the rest of its files in the background, so that it also plays without a network (sw.js).
  try {
    const app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { if (app && !navigator.connection?.saveData) setTimeout(() => r.active?.postMessage('fill'), 40000); }).catch(() => {});
  } catch {}
}

boot().catch(e => { console.error(e); if (window.mend) window.mend(e.message); else say('Something broke: ' + e.message); });   // mend: index.html
