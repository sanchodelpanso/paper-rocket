// The Lantern, third part: round the Moon with Grandmother's camera (m11), and down to it with a paper plane in the pocket (m12).
import { AIR } from '../../sim/size.js';
export const SAID = {
  june: {
    jn11call: 'Tomi, it’s June! Grandmother’s camera has four pictures left. And do you know what she always wanted to see? The back of the Moon!',
    jn11face: 'Oh yes! It always shows us the same face. Everybody who ever lived has seen only that one side.',
    jn11dance: 'She would have danced on the table!',
    jn11see: 'Did you get them? Tell me, what does it look like?',
    jn11end: 'Craters, and craters, and craters! So that is what it has been hiding all the time. Oh Grandmother, look!',
    jn11stamp: 'I made this stamp myself, out of a potato. For the other side of the Moon!',
  },
  alma: {
    al11face: 'For thirty years I have seen only this face of the Moon. Be careful, Tomi: behind it nobody can hear you!',
  },
  maya: {
    my11all: 'They are all listening today, Tomi. On the ice, in San Francisco, in London, everywhere!',
    my11far: 'You are farther away than anybody I have ever guided. And the Lantern still hears you.',
    my11lost: 'In a moment the Moon will stand between us. Then you will hear nobody. Don’t be afraid. I am here when you come out again.',
    my11back: 'Tomi? Tomi! There you are! Do you know how long these minutes were?',
    my12fire: 'No air, no wings, no parachute. Only your fire, Tomi. And you know it better than anybody.',
  },
  emi: {
    mu12rise: 'Tomi? The Moon is just coming up over Barcelona, big and round. And Beto says that you want to land on it, with his hammer in your bag?',
    mu12wave: 'With the biggest tablecloth I have!',
    mu12fear: 'So am I, my pilot. That is allowed.',
    mu12paper: 'Put your old paper plane in your pocket. Then a piece of home is with you.',
    mu12see: 'I see the Moon, and you are on it! The whole balcony is crying. Even the baker!',
    mu12stamp: 'The best stamp in the whole book. And now come home, my pilot. The lentils are getting cold.',
  },
  beto: {
    b12both: 'Do me a favour, Tomi. Take my hammer in one hand, and your paper plane in the other. And then let go of both!',
    b12same: 'Together! There is no air to carry the paper, and none to slow it down. So up there everything falls the same way.',
  },
};
export const CALLS = {
  camera: { who: 'june', script: ['jn11call', { say: { 'The Moon has a back?': 'jn11face', 'I will show it to her!': 'jn11dance' } }] },
  silence: { who: 'alma', script: ['al11face'] },
  balcony12: { who: 'emi', script: ['mu12rise', { say: { 'Will you wave to me?': 'mu12wave', 'I am a little scared.': 'mu12fear' } }, 'mu12paper'] },
};
export const BEFORE = { m11: ['camera', 'silence'], m12: ['balcony12'] };
export const TALE = {
  m11: [
    { id: 'my11all', when: f => f.T > 5 && f.k.alt < 900 * AIR },
    { id: 'my11far', gap: 1.4, when: f => f.m.sailing && !f.k.s.on },
    { id: 'my11lost', gap: 0.8, when: f => f.leg?.name === 'the Moon' && !f.k.s.on },
    { id: 'my11back', gap: 0.2, when: f => f.m.heardAgain && (f.m.shots?.earth !== undefined || f.leg?.name === 'the way home') },
    { id: 'jn11see', gap: 1.2, when: f => f.m.heardAgain && f.heard.has('my11back') },
  ],
  m12: [
    { id: 'my12fire', gap: 1, when: f => f.leg?.name === 'the way down' && !f.k.s.on },
    { id: 'b12both', gap: 0.2, when: f => f.leg?.name === 'the ring' && f.m.roll > 5 },
    { id: 'b12same', gap: 0.2, when: f => f.m.letT > 1.5 },
  ],
};
