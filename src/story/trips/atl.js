// Roads in the Sky: New York → London (game/trips/atl.js). Beto at the start, Maya in Gander on the radio, Arthur at the strip.
export const SAID = {
  beto: {
    atup: 'Now the big sea, Tomi! But Maya listens, all night long.',
  },
  maya: {
    athello: 'Good evening, little jet! Maya here. I give every plane a road of lights.',
    atriver: 'See the blue river? That is wind! Fly in it, and it carries you.',
    atturn: 'The river of wind is moving over. Go with it!',
    atback: 'And now it swings back! Follow the blue ribbons.',
    atslow: 'A slow plane ahead! Go over it, or round it.',
    atnear: 'Too close! Two hundred people are asleep in there.',
    atout: 'You have lost the river! Look for the blue ribbons.',
    atwest: 'Flying to America, planes need an hour more against this wind.',
    atbye: 'London can see you now. Good night, little jet!',
  },
  arthur: {
    atdown: 'Do I hear my tea coming? Arthur here! The kettle is on.',
    athi: 'Mate, all the way from Argentina! And one drinks it through a straw?',
    attea: 'Good heavens, it bites! And now it sings.',
    atstamp: 'London’s stamp for your book. The big clock strikes just for you!',
    atmum: 'A lady showed me your photo this morning: “My Tomi!” Your mum is here, in London!',
    atplane: 'Take my little plane, and show her what you can do!',
    atyes: 'Splendid! Not a word to her. She only has to look up!',
    atlater: 'As you like. My little plane waits for you, any day.',
  },
};
// Not on the phone: Arthur stands beside the plane (`live`). What Tomi answers first is remembered as `toMum`, and says which flight comes next (main.js).
export const CALLS = { atbcn: { who: 'arthur', live: true, script: ['atmum', 'atplane', { say: { 'Yes! Let’s surprise Mum!': 'atyes', 'Later. First to the north!': 'atlater' }, set: 'toMum' }] } };
export const SPOKEN = { 'Mate, all': 'Mah-teh, all', 'your mate': 'your mah-teh', 'box of mate': 'box of mah-teh', 'Mate tea': 'Mah-teh tea', 'Tromsø': 'Trom-suh' };   // the tea, not the friend
