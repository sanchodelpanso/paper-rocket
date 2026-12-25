// Northern Lights: London → Tromsø (game/trips/aurora.js). Arthur at the start, Ingrid on the radio and at the strip, Alma on the phone from the ice.
export const SAID = {
  arthur: {
    auup: 'Four o’clock, and dark already! Fly to my friend Ingrid, Tomi. She photographs the northern lights, and builds little rockets!',
  },
  ingrid: {
    auhello: 'Ingrid here! In December the sun never comes up. The lighthouses show you the way.',
    aurule: 'Every lighthouse has its own rhythm. Mine goes short, short, long. Fly to it!',
    autwo: 'Yes, that is the one! Now find long, short, short.',
    authree: 'Good eyes! The last one: short, long, short.',
    auwrong: 'That one shows the way into a dead fjord! Turn round.',
    aupast: 'You have flown past them all! Turn round.',
    ausky: 'Now look up, Tomi. The sky is waking up!',
    auwhy: 'Tiny pieces of the sun hit the air up there. And the oxygen glows green.',
    audown: 'I have lit all my lamps for you. Come down between them!',
    auhi: 'Welcome to the top of the world! Quick, your camera on my tripod.',
    auhold: 'The camera must drink light for ten seconds. Hold, and stand like a stone!',
    auring: 'Let it ring! Not one move!',
    audark: 'Too dark! Hold on for longer.',
    aushaky: 'A picture of a wobble! Hold again. Or wait, and I keep this one.',
    augood: 'The whole dance! And the stars are little lines: the Earth has turned.',
    austamp: 'Your book, please! A stamp from the land of the long night.',
  },
  alma: {
    aualma: 'Tomi, at last! Alma here. Something terrible has happened: we are out of coffee!',
    aubest: 'The best coffee grows on Kilimanjaro. And our last ship leaves soon!',
    autea: 'At forty below zero? My telescope only wakes up when I have had my coffee!',
    auyes: 'You are a hero! Bring a sack home to the harbour.',
    aufar: 'Then fly home over the Pacific. That makes once round the world!',
  },
};
export const CALLS = {
  aucoffee: { who: 'alma', script: ['aualma', { say: { 'Oh no! What now?': null, 'Drink more tea!': 'autea' } }, 'aubest', { say: { 'I will bring you some!': null, 'Africa? That is far!': 'aufar' } }, 'auyes'] },
};
