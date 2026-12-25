// The Long Way Home (game/trips/home.js). Beto on the radio, Mum on the phone in the night.
export const SAID = {
  beto: {
    hosyd: 'Good morning, Sydney! Always east, with the wind behind you. One more sea, and you have flown once round the Earth!',
    honz: 'New Zealand! The last land for a long, long time.',
    hodate: 'You have crossed the date line. It is yesterday again!',
    holost: 'Here my map ends, Tomi. But people found this island long ago, without any map!',
    hobirds: 'Look for birds! In the evening they fly home. Fly where they fly.',
    hofalse: 'Careful! The shadow of a cloud looks just like an island.',
    hofooled: 'Only a shadow! Never mind. Ask the birds again.',
    hofound: 'A cloud that stands still! And under it: Rapa Nui!',
    hogiants: 'Nine hundred giants of stone live here. And tonight, one pilot.',
    hostamp: 'And a stamp from the loneliest island in the world!',
    homorning: 'Up with you, Tomi! Now you can see the sun rise over the Andes.',
    hoandes: 'The Andes! And behind them, home!',
    hohome: 'Once around the whole Earth! And the ship is waiting for the coffee.',
    houp: 'North, south, east and west. Now only one way is left, Tomi. Up!',
  },
  emi: {
    honight: 'Tomi! It is nearly morning here. Where do you sleep tonight?',
    hogiant: 'Then he will watch over you. Say good night to him from me!',
    howing: 'Then take the thick blanket, my pilot!',
    hosky: 'Look up. Some of those stars shine on my balcony, too. Good night, Tomi!',
  },
};
export const CALLS = { night: { who: 'emi', script: ['honight', { say: { 'Beside a stone giant!': 'hogiant', 'Under my wing, Mum.': 'howing' } }, 'hosky'] } };
export const SPOKEN = { 'Rapa Nui': 'Rahpa Noo-ee' };
