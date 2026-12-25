// The people of the story. Whoever says something has a face, a name and a voice: captions, notes in flight, calls and the pilot's book all take them from here.
//   face    assets/people/<id>.webp (tools/people.py cuts it from docs/reference/people/<id>.jpg)
//   voice   tools/voices/<voice>.wav, the sample that tools/voice.mjs speaks after · tint: the colour round the face · speaks: 'es': always in Spanish, whatever the language of the game
import { LANG } from './lang.js';
export const PEOPLE = {
  tomi: { name: 'Tomi', full: 'Tomás', what: 'Pilot', place: 'Buenos Aires', tint: '#7fae4a' },
  beto: { name: 'Beto', es: { place: 'El taller, cerca de Buenos Aires' }, what: 'Mechanic', place: 'The garage near Buenos Aires', voice: 'grandpa', tint: '#d9483b' },
  emi: { speaks: 'es', name: 'Mum', es: { name: 'Mamá', place: 'Barcelona' }, full: 'Emi', what: 'Tomi’s mum', place: 'Barcelona', voice: 'mama', tint: '#e58aa0' },
  alma: { name: 'Alma', es: { place: 'Base Esperanza, Antártida' }, what: 'Scientist', place: 'Base Esperanza, Antarctica', voice: 'alma', tint: '#ef8a3c' },
  nico: { name: 'Nico', es: { place: 'La Boca, Buenos Aires' }, what: 'Drummer in the stands', place: 'La Boca, Buenos Aires', voice: 'nico', tint: '#f0b92a' },
  june: { name: 'June', es: { place: 'San Francisco' }, what: 'Café owner', place: 'San Francisco', voice: 'june', tint: '#4f9a63' },
  maya: { name: 'Maya', es: { place: 'Gander, Terranova' }, what: 'Air traffic control', place: 'Gander, Newfoundland', voice: 'maya', tint: '#3f7fbf' },
  arthur: { name: 'Arthur', es: { place: 'Londres' }, what: 'Tea lover', place: 'London', voice: 'arthur', tint: '#8a9a4a' },
  ingrid: { name: 'Ingrid', es: { place: 'Tromsø, Noruega' }, what: 'Photographer', place: 'Tromsø, Norway', voice: 'ingrid', tint: '#c0453c' },
  juma: { name: 'Juma', es: { place: 'Kilimanjaro, Tanzania' }, what: 'Coffee farmer', place: 'Kilimanjaro, Tanzania', voice: 'juma', tint: '#b9803e' },
};
export const faceOf = id => `assets/people/${PEOPLE[id] ? id : 'beto'}.webp`;
// A small round face for a caption or a note.
export const face = (id, cls = '') => { const p = PEOPLE[id] || PEOPLE.beto; return `<span class="face ${cls}" style="--c:${p.tint}"><img src="${faceOf(id)}" alt="${p.name}" draggable="false"></span>`; };
// What somebody is called, and where he or she lives, in the language of now (es: true) or in English.
export const calledOf = (id, own = true) => { const p = PEOPLE[id] || PEOPLE.beto; return own && LANG.now === 'es' ? { name: p.name, place: p.place, ...p.es } : { name: p.name, place: p.place }; };
