// Before the first flight of the jet: June's call, the globe in the garage (garage/lessons/globe.js), the jet engine (garage/lessons/jet.js) and out through the doors. Beto speaks, in the garage.
export const SAID = {
  beto: {
    // From one to the next (garage/hub.js: the line of a lesson has the lesson's name)
    globe: 'San Francisco! That is very, very far, Tomi. Come, I will show you on my globe.',
    jet: 'So now you know how high. But how does an engine work without a propeller? Come, we crawl right in!',
    jtgo: 'She breathes, she burns, and she is ready. The box for June is on board. Climb in, Tomi!',
    // The globe
    glold: 'Our little planet! And this thread shows how far one tank takes the old lady. Pull her up!',
    glgasp: 'Hear her cough? Up there she gets too little air. San Francisco is too far for her.',
    glsip: 'And the jet? Shall we see how the two of them breathe up here? First the old lady: one sip!',
    glstraw: 'So few! She sips her air through a pipe, one little gulp at a time. And up here each gulp is nearly empty.',
    glgulp: 'And now the jet. She flies so fast, with her mouth wide open! The air rushes in by itself.',
    glmore: 'The same thin air, and still so much of it. That is why we climb on with the jet, and not with the old lady!',
    gljet: 'So here comes the jet! How high must she fly to get there? Try it!',
    glout: 'Too high! No air, no fire. Let her fall a little, and it lights again.',
    glthere: 'The thread is there! All the way to San Francisco, on one single tank.',
    glwhy: 'But why does she get so far up there? Look at the air! Every ball is in her way.',
    glthin: 'Few balls in her way, so she needs only a few drops. But the fire must breathe, too!',
    glgo: 'Now take her there! Over the storms, but never higher than the fire can breathe.',
    glwet: 'Splash! The tank was empty. Once more, and a little higher!',
    glend: 'San Francisco! You see, we don’t need a bigger tank. We only need thinner air.',
    // The jet engine, from the inside
    jtcover: 'No pistons. No propeller. And still stronger than ten of our old engines. Pull the cover off!',
    jtin: 'Now we make ourselves very, very small. We are the air! Kick that big fan, and it sucks us in.',
    jtsq: 'Now squeeze! Hold on tight, until we are in the golden gate. Then let go.',
    jtburp: 'Too long! We pushed back, and out we flew. Let go a little sooner, in the gate.',
    jtbang: 'Still fourteen, but in such a little room! And hot already. And now: a spark!',
    jtnut: 'See that? The wheel whirls, but the fan stands still. Who sucks in the next gulp? Put the nut on!',
    jtpump: 'Now every bang turns the fan. Squeeze, let go! Squeeze, let go! Faster and faster, into the green!',
    jtself: 'Hands off, and listen! She breathes by herself. The fire turns the wheel, the wheel turns the fan, the fan feeds the fire.',
    jtpush: 'We all shoot out to the right. And what does she do? Pull the orange handle to the left, and ring the bell!',
    jtwhy: 'We go that way, she goes this way. Like a balloon that you let go! That push is all a jet does.',
    jtup: 'And now up, to where our old lady had to give up! Squeeze along, and count how many of us still come in.',
    jtcough: 'She coughs! We are too few. Squeeze, Tomi, squeeze! Keep the fire alive!',
    jtout: 'No air, no fire. But look down there: so much air! We only have to fall. Quickly.',
    jtdive: 'The wind turns the fan for us! When fan and height are green: squeeze, and let go!',
    jtlit: 'She burns! Up with her, Tomi, right through the ring!',
    jtend: 'Up high there is little in her way, but the fire must breathe. You know her from the inside now, Tomi!',
  },
  june: {
    jnhello: 'Hello! Is this Tomi? My name is June. I have a little café in San Francisco.',
    jnmap: 'Yes, right by the big red bridge! You can’t miss it.',
    jnsip: 'Alma sent me one sip of your mate. One sip! Now my whole street wants it.',
    jnask: 'Can you bring me a box? But hurry, they are already queueing at my door!',
  },
};
export const CALLS = {
  june: { who: 'june', script: ['jnhello', { say: { 'Yes, that’s me!': 'jnsip', 'San Francisco, in America?': 'jnmap' } }, { once: 'jnsip' }, 'jnask'] },
};
