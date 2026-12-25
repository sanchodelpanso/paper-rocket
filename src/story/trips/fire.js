// The Lantern, first part: from the jet that runs out of air (m3) to a lantern of window glass that falls down again (m7). docs/plan/15 The Lantern.md
// Maya wants to hear everybody who is out there. Beto and Ingrid build the rockets. The lines of the lessons are the captions of garage/lessons/solid.js and liquid.js, word for word: those are spoken by themselves.
import { AIR } from '../../sim/size.js';
export const SAID = {
  maya: {
    mycall: 'Tomi? Maya here, in Gander. Last night a storm ate all my voices. For one whole hour I heard nobody, out there over the sea.',
    mysafe: 'Yes, they all came home. But I never want to sit in such a silence again.',
    mymast: 'I wish it helped! But the Earth is round, and behind the curve no mast can hear you.',
    mylamp: 'For two years we have been building a lantern, all of glass. High above the Earth it could hear every ship and every plane. But who carries it up there?',
    // Before and during the flight with the window glass
    mybox: 'The real Lantern is nearly ready, Tomi. But first, please practise! In this box is its sister, made of window glass.',
    mybreak: 'Then we sweep it up, and nobody is sad. That is what practice is for.',
    myear: 'Yes, it can hear. But only for as long as it stays up there.',
    mylisten: 'Carry it through the thick air, and let it go at the top. I will put my headphones on.',
    myhear: 'Quiet, everybody… Yes! I hear a ship near Iceland. And the night plane to Paris. And a fisherman, singing!',
    mygone: 'And now… nothing. It has fallen down again. Oh, Tomi. How do we make it stay?',
  },
  beto: {
    btwhere: 'Two and a half kilometres up, that is where it has to go. Nobody I know has ever been there. Shall we see how high she can jump?',
    btair: 'That, my boy, is a very good question.',
    // Jet Leap, over the radio
    lpgates: 'Four paper gates, each one higher than the last. Go through them all!',
    lpthin: 'Only a third of the air is left. And the Lantern must go three times higher!',
    lpdive: 'Now nose down, and gather speed. Then we jump!',
    lpout: 'Click. The fire is out! Let go, and listen to the silence.',
    lplit: 'She breathes again! Up there the fire dies, long before space.',
    lphome: 'Come home, Tomi. We need a fire that needs no air at all.',
    // The garage
    solid: 'A rocket from the top of the world! But how can a fire burn without any air? Ask Ingrid. She has brought a candle.',
    sogo: 'So that is her secret: she brings her own oxygen! Ingrid’s camera is in the nose. Off to the launch pad, Tomi!',
    liquid: 'Ingrid’s rocket has one bad habit: nobody can stop it. And our Lantern is made of glass. We need a fire with a tap!',
    lqgo: 'Open, shut, and open again. That is a fire for glass! Now bring her to the edge of space, and not one bit too far.',
    seal: 'A rocket pilot! I never thought that I would press this stamp for anybody. Give me your book!',
    // The liquid engine
    lq1: 'This engine drinks two liquids. Pull the red lever and let the fuel in.',
    lq2: 'Now the blue one: oxygen, so cold that it has turned into a liquid.',
    lq3: 'Fuel and oxygen, all mixed. And still no fire. What is missing?',
    lq4: 'Golden drops fly out: fuel that found no oxygen. Find the mix that pushes hardest.',
    lq5: 'Now every drop of fuel finds its oxygen, so nothing is wasted. That gives the hardest push.',
    lq6: 'It is 3,000 degrees in there. Steel melts at 1,500, and still the wall is fine. How?',
    lq7: 'It is the cold fuel! In little channels it soaks up the heat and carries it away. Only then does it burn.',
    lq8: 'Now something no solid rocket can do. Shut the blue lever.',
    lq9: 'Off, and on again, as often as you like. A solid rocket burns until it is empty.',
    lq10: 'It falls like a stone. Relight it!',
    // Max Q
    h5hoop: 'See the golden hoop on your chart? It hangs at the edge of space. Put her through it, Tomi: not too low, and not too high!',
    h5rattle: 'Hear her rattle? The faster she flies, the harder the air pushes back. Gently!',
    h5coast: 'The fire is off, and still she climbs! Like a stone that you have thrown.',
    h5black: 'Look at the sky! Black, in the middle of the day. There is hardly any air left to make it blue.',
    h5through: 'Right through the hoop! You can put her wherever you want. Only, the Lantern has to go higher still.',
    h5near: 'The edge of space! You can put her wherever you want. Only, the Lantern has to go higher still.',
    // Staging, and the window glass
    b6why: 'Her fire pushes just as hard as yours. But half of it goes into an empty tank!',
    b7shut: 'Keep the shells shut! Down here the air would hit that glass like a wall.',
  },
  ingrid: {
    incall: 'Tomi, it is Ingrid! Maya has told me everything. Your fire goes out without air? Then take the air with you!',
    inyes: 'We do it every winter! They shoot little rockets right into the northern lights, and I take the pictures.',
    incake: 'Ha! No bottles. You bake it into the fuel, like raisins into a cake.',
    insuit: 'I am on my way to you, with a rocket in my suitcase. Without the powder, don’t worry!',
    // The solid rocket: she stands beside the table
    so1: 'Every fire needs air. See for yourself: pull the glass down over the candle.',
    so2: 'Too little oxygen left, and out it goes. No oxygen, no fire.',
    so3: 'That is what happened to your jet. So how can a rocket burn up there?',
    so4: 'It packs its own! This grey stick is rocket fuel. Put the glass over it too.',
    so5: 'It doesn’t even notice the glass!',
    so6: 'Look closer! Amber is fuel, icy blue is oxygen, baked into one block. This fire brings its own!',
    so7: 'Every amber grain has its own oxygen beside it. So it burns in a glass, in water, and in empty space.',
    so8: 'Shut at one end, a narrow way out at the other. That is a whole rocket motor. Light it!',
    so9: 'No use! Fuel and oxygen are already mixed, so there is nothing to shut. It burns until it is empty.',
    so10: 'More burning edge, more push. So the shape of the hole is your throttle, set before you light it.',
    so11: 'Out on the grass! The boiled egg on top must turn round exactly between the two hoops of lamps.',
    // Ignition
    g4camera: 'My camera sits in the nose, Tomi. It wants to see the place where your jet gave up. Mind the thunderclouds!',
    g4past: 'Here your jet went out. And my little rocket? It doesn’t even notice!',
    g4wind: 'Now the wind wants to steal my camera! I have spread a blanket beside the pad. Watch the cross, and choose your moment.',
    g4blanket: 'Right on my blanket! And the film is whole. Come, let’s see what it saw!',
    g4down: 'Down in one piece, and the film is whole. I only had to run a little. Come, let’s see what it saw!',
    // Staging: the race
    g6dare: 'Two stages? You want to throw away a perfectly good engine, in the middle of the flight? In Norway nobody throws anything away!',
    g6steel: 'Weight, weight! That is the best Norwegian steel.',
    g6race: 'So let’s race! Two equal rockets, side by side. You throw half of yours away, and I keep all of mine.',
    g6side: 'Side by side, Tomi! You see? I am just as fast as you are.',
    g6ahead: 'Ha! While you were busy throwing things away, I have overtaken you!',
    g6wait: 'Hey! Where are you going? Wait for me!',
    g6lost: 'Four thousand metres! And I am still down here, with all my good steel. You win, Tomi. An empty tank is only weight.',
  },
};
export const CALLS = {
  lantern: { who: 'maya', script: ['mycall', { say: { 'Is everybody all right?': 'mysafe', 'Build a taller mast!': 'mymast' } }, 'mylamp'] },
  higher: { who: 'beto', live: true, script: ['btwhere', { say: { 'Let’s find out!': null, 'Is there any air up there?': 'btair' } }] },
  suitcase: { who: 'ingrid', script: ['incall', { say: { 'Is that possible?': 'inyes', 'In bottles?': 'incake' } }, 'insuit'] },
  race: { who: 'ingrid', live: true, script: ['g6dare', { say: { 'It’s only empty weight!': 'g6steel', 'Do you want to race?': null } }, 'g6race'] },
  glass: { who: 'maya', script: ['mybox', { say: { 'What if it breaks?': 'mybreak', 'Does it work, too?': 'myear' } }, 'mylisten'] },
};
export const BEFORE = { m3: ['lantern', 'higher'], solid: ['suitcase'], m6: ['race'], m7: ['glass'] };
// What is said during a flight (Flight.tale in game/flight.js): each line once, in a quiet moment.
const up = f => f.k.vUp > 1 && !f.k.s.clamp;
export const TALE = {
  m4: [
    { id: 'g4camera', gap: 1.4, when: f => f.k.s.clamp },
    { id: 'g4past', when: f => up(f) && f.k.alt > 655 * AIR },
    { id: 'g4wind', gap: 0.4, when: f => f.k.vUp < -1 && f.k.s.starts > 0 && !f.k.s.chute && f.k.alt > 420 },
  ],
  m5: [
    { id: 'h5hoop', gap: 1.4, when: f => f.k.s.clamp },
    { id: 'h5rattle', when: f => up(f) && f.k.s.on && f.k.q > f.k.s.qMax * 0.5 },
    { id: 'h5coast', when: f => up(f) && !f.k.s.on && f.k.s.starts > 0 && f.aimed?.ok && f.k.alt < 960 * AIR },
    { id: 'h5black', gap: 1.6, when: f => f.k.alt > 940 * AIR },
  ],
  m6: [
    { id: 'g6side', when: f => up(f) && f.T > 2.5 && f.T < 14 && f.k.low.length < f.k.s.parts.length },
    { id: 'g6ahead', gap: 0.5, when: f => f.m.staged && f.m.gap < -13 },
    { id: 'g6wait', gap: 0.2, when: f => f.m.staged && f.m.gap > 15 },
    { id: 'b6why', gap: 0.8, when: f => f.m.staged && f.m.gap > 150 },
  ],
  m7: [
    { id: 'b7shut', when: f => up(f) && f.m.staged && f.k.alt > 440 * AIR && f.k.alt < 700 * AIR && f.k.has('fairing') },
    { id: 'myhear', gap: 0.5, when: f => !!f.m.freeT },
  ],
};
export const SPOKEN = { '3,000': 'three thousand', '1,500': 'fifteen hundred' };
