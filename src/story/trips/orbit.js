// The Lantern, second part: into orbit (m8), the space engine (vacuum), Arthur's old satellite (m9) and home through the fire (m10).
import { AIR } from '../../sim/size.js';
export const SAID = {
  beto: {
    b8fell: 'It fell down because it only went up, Tomi. To stay up there, you have to fall past the Earth.',
    b8past: 'So fast sideways that the ground curves away before you reach it. You fall, and fall, and never arrive!',
    b8fast: 'A thousand kilometres an hour, and a bit more. Faster than anything we have ever built.',
    vacuum: 'Arthur’s Kettle flies where there is no air at all. So what does an engine push against up there? Let’s find out.',
    vago: 'No ground, no air, and still it pushes. This time you fly up there yourself, Tomi! Give the Kettle my regards!',
    va1: 'What does a rocket push against? This engine is corked up. Hold the button and heat the gas inside.',
    va2: 'Hot gas pushes on every wall. But each push has a partner on the other side. So nothing moves.',
    va3: 'Now give the gas a way out. Pull the cork!',
    va4: 'So is it the ground it pushes against? Here is a piece of lawn. Pull it away, and watch the needle!',
    va5: 'Not the ground, then. The air? Take that away too: up into space!',
    va6: 'No ground, no air. The only thing left is its own gas. Shut that off!',
    va7: 'It throws its gas one way, and that pushes the rocket the other way. It needs nothing else.',
    va8: 'Short on the ground, long in space. So the best bell grows on the way up.',
  },
  maya: {
    my8real: 'This is the real one, Tomi. Two years of work. And every single screw has a name!',
    my8up: 'Fly, Lantern, fly! All of Gander is listening.',
    my8side: 'It is so quiet up there. Now sideways, Tomi, always sideways. So that it falls, and never hits the Earth!',
    my8hear: 'Quiet, everybody… There! The ship near Iceland. The night plane to Paris. And it does not stop!',
    my8end: 'Round and round it goes, and I hear them all! From tonight on, nobody is alone out there. Thank you, Tomi.',
    my8stamp: 'And this stamp comes from nowhere on Earth. Press hard!',
  },
  emi: {
    mu8: 'Tomi! Can you hear how clear this is? As if you were standing in my kitchen!',
    mu8wave: 'Then tonight I will go out on the balcony and wave to it.',
    mu8soup: 'Lentils. You would have to hurry!',
  },
  arthur: {
    ar9call: 'Tomi, dear pilot, Arthur here. I have read about your Lantern. And now I cannot sleep.',
    ar9young: 'You see, when I was young I built a satellite, too. We called it the Kettle, because it whistled. One night it stopped.',
    ar9still: 'Oh yes. There is nothing up there to slow it down. It has been going round in silence for sixty years.',
    ar9visit: 'Could you pay it a visit? Perhaps it only needs a friendly knock.',
    ar9there: 'Can you see it? There, behind all that rubbish! Oh, my poor old Kettle.',
    ar9gap: 'Beautifully steered! My hands are shaking, and I am only sitting in an armchair.',
    ar9sing: 'It whistles! Do you hear? Sixty years, and it still knows its tune!',
    ar9stamp: 'A stamp from orbit! Nobody else in my tea club has one of those.',
  },
  nico: {
    ni10sea: 'Tomi, this is Nico! We are out at sea, with the boat and all the drums. Come down to us! But please, not on top of us!',
    ni10ring: 'Splash! Right in the middle of the ring! Do you hear the drums? All of La Boca is dancing on the deck!',
    ni10row: 'There you are! We only had to row a little. Welcome home, Tomi! Do you hear the drums?',
  },
  ingrid: {
    in10film: 'I have got you on film! A streak of fire, right across the sky. Now you are a shooting star yourself, Tomi!',
  },
};
export const CALLS = {
  sideways: { who: 'beto', live: true, script: ['b8fell', { say: { 'Fall past it?': 'b8past', 'How fast is that?': 'b8fast' } }] },
  real: { who: 'maya', script: ['my8real'] },
  kitchen: { who: 'emi', script: ['mu8', { say: { 'That is our Lantern, Mum!': 'mu8wave', 'What are you cooking?': 'mu8soup' } }] },
  kettle: { who: 'arthur', script: ['ar9call', 'ar9young', { say: { 'Is it still up there?': null, 'Poor Kettle!': null } }, 'ar9still', 'ar9visit'] },
};
export const BEFORE = { m8: ['sideways', 'real'], vacuum: ['kitchen', 'kettle'] };
export const TALE = {
  m8: [
    { id: 'my8up', when: f => f.T > 5 && f.k.alt < 900 * AIR },
    { id: 'my8side', gap: 1.5, when: f => f.leg?.name === 'space' && !f.k.s.on && f.k.alt > 1050 * AIR },
    { id: 'my8hear', gap: 0.4, when: f => !!f.m.freeT },
  ],
  m9: [
    { id: 'ar9there', gap: 1.2, when: f => f.m.time > 0.5 },
    { id: 'ar9gap', gap: 1, when: f => f.m.passed === 1 && !f.drift?.push },
  ],
  m10: [
    { id: 'ni10sea', gap: 1.6, when: () => true },
    { id: 'in10film', gap: 1, when: f => f.leg?.name === 'the fire' && f.m.hot > 0.3 && (f.k.glow || 0) < 0.12 },
  ],
};
