// Calls: somebody rings, and the player answers (ui/phone.js). script: lines of lines.js one after another; { say: { what Tomi can answer: the line that follows, or null } }.
// Tomi's answers are never right or wrong: they only lead the talk one way or the other.
// Who rings before a flight, a lesson or a part of the story (the globe), the first time only: in the garage (garage/hub.js), before a rocket flight out at the pad (rocketGame.js).
import { TALES } from './trips/index.js';
export const BEFORE = Object.assign({ boca: ['mum', 'nico'], globe: ['june'] }, ...TALES.map(t => t.BEFORE || {}));
export const CALLS = {
  mum: { who: 'emi', script: ['mum', { say: { 'I landed on the ice!': 'onice', 'It was so cold!': 'freeze' } }, 'balcony'] },
  nico: { who: 'nico', script: ['nico', { say: { 'It lies right here!': 'today', 'It’s as long as two buses!': 'huge' } }, { once: 'today' }] },
  ...Object.assign({}, ...TALES.map(t => t.CALLS || {})),
};
