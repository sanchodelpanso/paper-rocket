// Everything that is spoken in the story, by speaker (people.js). The words are spoken as they stand here (tools/voice.mjs → assets/voice/<id>.mp3), and the same words stand on the screen.
// After changing or adding a line: node tools/voice.mjs (speaks only what is new), then npm run offline before a release.
// Rules: nobody speaks who has no face; at most two or three short sentences, words a child of eleven knows, never a key or a button by name (the caption adds those).
import { UI } from './es/index.js';
import { TALES } from './trips/index.js';
import { PEOPLE } from './people.js';
import { VOICES } from './voices.js';
import { VOICES as VOCES } from './voices.es.js';
import { ES } from './es.js';
import { LANG } from './lang.js';
const SAID = {
  beto: {
    // The opening film
    planet: 'Hello, Tomi, Beto here! This is our planet. Small enough to fly all the way around it.',
    begins: 'And down there, in Argentina, our story begins. With a sheet of paper.',
    // The paper plane (garage/lessons/paper.js)
    there: 'There it is! Your paper plane, Tomi.',
    why: 'Look at it. No engine, no feathers, just paper. So why doesn’t it fall?',
    stop: 'Let’s try something. Stop it in the air!',
    falls: 'No speed… and down it goes.',
    flies: 'But falling makes it fast. And when it is fast, it flies!',
    air: 'Now look at the air. Over the top it hurries, and air in a hurry presses less.',
    below: 'The slower air below presses more. So up goes the paper!',
    bernoulli: 'That is Bernoulli’s law. It is almost three hundred years old, and it is at work on every wing in the sky.',
    home: 'Now fly it home, Tomi. Through the rings, and in at the door!',
    slow: 'Too slow! Let go, and dive.',
    gust: 'Careful, the grass! The wind gives you one more push.',
    all: 'Every single ring! You were born to fly.',
    well: 'And in at the door. Well flown!',
    landed: 'And look who is waiting here.',
    real: 'A real plane! She weighs as much as eighty thousand of yours. But the air plays by the same rules.',
    // The propeller (garage/lessons/propeller.js)
    blade: 'I gave your paper plane a propeller. Look: every blade is a little wing. It just flies in circles!',
    knife: 'But these blades are flat. They cut the air like a knife, and nothing pulls. Twist them!',
    tug: 'Now they throw the air back, and that pulls the plane forward!',
    steep: 'Too steep! Now they only stir the air.',
    snap: 'There goes the thread!',
    climb: 'And look: it climbs, and it never had to fall first!',
    empty: 'The rubber band is empty. A real plane needs something stronger. Something with fire!',
    // The engine (garage/lessons/engine.js)
    heart: 'Seven pots in a star. Each one hides a piston. Let’s look into the top one!',
    suck: 'Take hold of the piston, and pull it down.',
    squeeze: 'Suck! In came the air, with a little petrol. Now push it up, and squeeze it hard!',
    light: 'Can you feel it push back? Hold it there. And now, light it!',
    bang: 'Bang! The fire throws the piston down. That is the push that turns the propeller.',
    smoke: 'Now push it up once more, and blow out the smoke.',
    four: 'Suck, squeeze, bang, blow. That is all an engine ever does!',
    one: 'Now keep it running. Every time the ring closes: spark!',
    wake: 'Hear that thump? Six more pots are still asleep. Wake them up, one after another!',
    star: 'All seven are awake! Did you see? The spark always skips one pot. That works only with an odd number.',
    faster: 'And now faster! Every spark gives her more speed. How long can you hold on?',
    magneto: 'Nobody can spark that fast by hand. So here comes the magneto. From now on, she does it by herself!',
    asleep: 'Oh! She fell asleep. The starter wakes her up again.',
    // From one lesson to the next (garage/hub.js)
    tunnel: 'So let’s begin with her wings. How can thin air carry something that heavy?',
    steer: 'The wings can carry her. But who tells her where to go? Let’s look at the tail.',
    prop: 'Your paper plane had to fall to get fast. We don’t want to fall! So who pushes this one?',
    piston: 'So let’s look at her heart. How can fire turn a propeller?',
    m1: 'Now you know all her secrets, Tomi. And I have a job for you! This box must go to Alma, on the ice of Antarctica. Climb in!',
    // Mission 1, over the radio. In Spanish: es.js
    once: 'First, once around our field, Tomi. Ready?',
    fly1: 'You fly! Now through the hoops.',
    back1: 'Beautiful! Now bring her home.',
    land1: 'Your first landing! Now you are ready.',
    box1: 'This box is for Alma, on the ice. Fly south!',
    up1: 'Always south, Tomi, along the coast!',
    valdes: 'The Valdés Peninsula! Whales come here to rest in winter.',
    andes: 'Patagonia! On your right, the Andes.',
    fuego: 'Tierra del Fuego, the end of America. Mind the hills!',
    drake: 'The Drake Passage, the stormiest sea on Earth!',
    proud: 'You landed on the ice! I needed twenty years to dare.',
    bergs: 'Icebergs! Nearly all of the ice hides under the water.',
    homeward: 'I can see you, Tomi! Come on down.',
    book: 'Now you are a real pilot. Here is your book: press hard!',
    // Around the World (game/mission2.js)
    rwup: 'Now the old lady wants to go round the Earth, too! I gave her a second tank.',
    rweast: 'Always east, toward the morning sun! Catch the kites on the way.',
    rwriver: 'Feel the push? A river of wind! Big airliners ride it, too.',
    rwcape: 'Cape Town! Here it is five hours later than at home.',
    rwdusk: 'Sunset already! You are flying to meet the night.',
    rwlamps: 'Now to the lamps on the sea. Fly low along them!',
    rwhalf: 'Halfway! Dig straight down from our garage, and you come out here.',
    rwdate: 'You have crossed the date line. A moment ago it was tomorrow!',
    rwdawn: 'Sunrise! The whole night took you only a few minutes.',
    rwgasp: 'Hear her gasp? Up here a third of the air is missing.',
    rwswell: 'Watch the balloon! Less air presses on it, so it swells and swells…',
    rwround: 'Always east, and here is home again! That only works on a ball.',
    // Match Day
    match: 'All of Buenos Aires is on its feet today! Stay low over the beach.',
    dusk: 'It is getting dark. Let the banner go over our field, and land.',
    yours: 'Come, Tomi, I want to show you something. It has no propeller!',
  },
  alma: {
    ahoy: 'Red plane! This is Alma, on the ice. I see you!',
    flat: 'We rolled the snow flat for you. Land between the flags!',
    around: 'My box is still on board! Come round again.',
    down: 'Welcome to Antarctica, Tomi! What is in the box?',
    mate: 'Mate tea, caramel, and letters from home! We waited so long.',
    cold: 'Your book, please! Press hard, the ink is frozen.',
    banner: 'And this is for you: a banner for the big match!',
    bye: 'Your tank is full. Say hello to the summer!',
  },
  emi: {
    mum: 'Tomi? It’s Mum! You flew to Antarctica, all alone?',
    onice: 'On the ice! I told the whole street. And the baker, twice.',
    freeze: 'Cold? Next time you wear the scarf I knitted!',
    balcony: 'One day you will fly so high that I can wave to you from my balcony in Barcelona!',
  },
  nico: {
    nico: 'Tomi? This is Nico, from La Boca! You have the banner from the ice?',
    huge: 'As long as two buses? Fantastic!',
    today: 'Today is the big match! Fly it round the stadium, for everyone to read!',
    rope: 'See the two poles? Fly right between them, and catch the rope!',
    got: 'You have got it! Now round the stadium, always to the right.',
    stand1: 'The first stand is on its feet! Three more.',
    stand2: 'The whole long curve is singing! Two more!',
    stand3: 'Only the steep one is left. That is why we call it the chocolate box!',
    all4: 'All four are singing! Now out over the sea, and back to the pitch.',
    tube: 'And now the paper! Wait for the count, and let it rain.',
    goal: 'What a rain! And goal! They are showing you on the big screens!',
    thanks: 'Your stamp, pilot! The whole of La Boca signs it.',
  },
};
// The journey with the jet: every flight has its own file (trips/<id>.js), with its lines and its calls.
for (const t of TALES) for (const who in t.SAID) { const own = SAID[who] ||= {}; for (const id in t.SAID[who]) { if (id in own) throw new Error(`Two lines of ${who} are called "${id}"`); own[id] = t.SAID[who][id]; } }
for (const [i, a] of Object.keys(SAID).entries()) for (const b of Object.keys(SAID).slice(i + 1)) for (const id in SAID[a]) if (id in SAID[b]) throw new Error(`Two lines are called "${id}": ${a}’s and ${b}’s`);
export const LINES = Object.assign({}, ...Object.values(SAID));
// The words of a line in the language of now, its recording ([seconds, mark]) and the file: Spanish where there is Spanish (es.js, voices.es.js).
const es = id => LANG.now === 'es' && ES[id] !== undefined;
// Tomi's mum speaks Spanish whatever the language is (`speaks` in people.js); the caption then says it in English, as in a film.
const inEs = id => es(id) || (PEOPLE[WHO[id]]?.speaks === 'es' && !!VOCES[id]);
export const words = id => es(id) ? ES[id] : LINES[id], spoken = id => inEs(id) ? VOCES[id] : VOICES[id], fileOf = id => `assets/voice/${inEs(id) ? 'es/' : ''}${id}.mp3`;
// How long a line lasts (seconds): as spoken, or as read. · The line that has just these words, if there is one: captions of lessons and of the yard whose words stand here are spoken by themselves (garage/lesson.js).
export const lasts = id => spoken(id)?.[0] || 0.6 + (words(id) || '').split(/\s+/).length * 0.34;
const plain = t => String(t || '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\s+/g, ' ').trim(), BY = new Map(Object.entries(LINES).map(([id, t]) => [plain(t), id]));
// A line that is shown as a note, too, finds its Spanish like all other words on the screen (lang.js).
for (const id in ES) if (LINES[id]) UI[LINES[id].replace(/\s+/g, ' ').trim()] ??= ES[id];
for (const id in ES) if (LINES[id] && !BY.has(plain(ES[id]))) BY.set(plain(ES[id]), id);   // and its Spanish words find the line, or the caption would show the face of the lesson's host instead of the speaker's
export const lineOf = html => BY.get(plain(html)) || null;
export const WHO = Object.fromEntries(Object.entries(SAID).flatMap(([who, all]) => Object.keys(all).map(id => [id, who])));
// How a word is written for the voice, where it would read it wrong.
export const SPOKEN = Object.assign({ 'Valdés': 'Valdez' }, ...TALES.map(t => t.SPOKEN || {}));
