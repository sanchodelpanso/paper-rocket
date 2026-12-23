// Missions 2 and 3 and free flight, put together for main.js: the rules (mission2.js, mission3.js), what they show in the
// world (view/missionStage.js) and their sounds. Each has Mission 1's interface, plus vehicle, title, hour, enter / leave,
// animate, autopilot, stats and what the HUD reads (route, things, clocks, air, relight; see ui/hud.js).
import { Mission2, FreeFlight } from './mission2.js';
import { Mission3 } from './mission3.js';
import { MatchDay, BANNER } from './matchDay.js';
import { progress } from './progress.js';
import { AroundStage, LeapStage } from '../view/missionStage.js';
import { MatchStage } from '../view/matchStage.js';
import { Sound } from '../platform/audio.js';

export function planeMissions({ scene, models = {}, plane }) {
  const m2 = new Mission2(), m3 = new Mission3(), free = new FreeFlight('racer'), freejet = new FreeFlight('jet'), boca = new MatchDay();
  const sound = () => Sound.it, play = (id, vol, rate) => Sound.it?.play(id, vol, rate);
  m2.view = new AroundStage({ scene, models, sound }); m3.view = new LeapStage({ scene, models, sound });
  free.view = freejet.view = new AroundStage({ scene, models, sound, whole: false });   // the places to land at night: home and the floating strip
  boca.view = new MatchStage({ scene, models, sound }); boca.clouds = -0.35;
  // What the banner says: written on the mission's card (ui/journey.js), or ?banner=… in the address.
  const asked = new URLSearchParams(globalThis.location?.search || '').get('banner'), enter = boca.enter; boca.enter = function () { this.words = (asked || progress.get('banner') || BANNER).slice(0, 16); enter.call(this); };
  m3.clouds = -0.6; m2.clouds = -0.15;   // fewer clouds than usual (sky.coverage), so that gates and kites are not hidden in one
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) for (const m of [m2, m3, free, freejet, boca]) m.byTouch = true;
  if (Sound.it) Sound.it.craft = plane;   // the engine sound follows what is flown (audio.js)

  // The jet's own sounds. Its roar, whine and wind follow the engine every frame; these are the moments.
  for (const m of [m3, freejet]) m.on(type => {
    if (type === 'flameout') { play('click', 1, 0.8); play('backfire', 0.35, 0.7); }
    if (type === 'spark') { play('click', 1); play('spark', 0.6); }
    if (type === 'relit') { play('spark', 0.5); play('whoomph', 1); }
    if (type === 'start') play('starter', 0.4);
  });
  boca.on((type, d) => {
    if (type === 'hooked') { play('decouple', 0.5, 1.3); play('cheer', 0.35); }
    if (type === 'missed') play('miss', 0.5);
    if (type === 'stand') { play('roar', 0.75, 0.94 + 0.05 * d.i); play('hoop', 0.45); }
    if (type === 'allup') play('cheer', 0.8);
    if (type === 'rain') { play('puff', 0.9); play('paper', 0.8); }
    if (type === 'goal') { play('roar', 1); play('whistle', 0.5); }
    if (type === 'letgo') play('puff', 0.5);
    if (type === 'done') play('cheer', 0.5);
  });
  return { m2, m3, free, freejet, boca };
}
