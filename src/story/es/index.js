// The Spanish of everything on the screen: { 'English text': 'Texto en español' }, by part of the game. How it is found: story/lang.js. What has none yet: node tools/spanish.mjs
// {} is a gap where the game puts something in, {1} {2} say which gap when their order changes; null: no words for a player. Spoken lines stand in story/es.js, by their id. A caption that is
// spoken has to say the very words of its line. Spanish as spoken in Buenos Aires: vos, acá, allá. New words: write them here beside their English, short, then run node tools/spanish.mjs check.
import { CHAPTERS, EXTRAS, STEPS } from '../../game/steps.js';
import page from './page.js';
import menus from './menus.js';
import garage from './garage.js';
import yard from './yard.js';
import flights from './flights.js';
export const UI = { ...page, ...garage, ...yard, ...flights, ...menus };
// The steps that carry their Spanish with them (steps.js).
for (const s of [...STEPS, ...EXTRAS]) if (s.es) { UI[s.title] = s.es.title; if (s.es.take) UI[s.take] = s.es.take; for (const k in s.es.goals || {}) UI[s.goals[k]] = s.es.goals[k]; }
for (const c of CHAPTERS) if (c.es) UI[c.title] = c.es;
