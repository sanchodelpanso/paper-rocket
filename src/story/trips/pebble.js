// The Lantern, last part: an engine that whispers (ion), a stone older than the Earth (m13), and one more evening at the garage (garage/lessons/last.js).
export const SAID = {
  alma: {
    al13call: 'Tomi, Juma’s coffee is hot, and my telescope is wide awake. I have found something!',
    al13stone: 'A tiny stone, no bigger than a football pitch. It runs round the Earth, high up, and nobody ever noticed. I call it Pebble.',
    al13shy: 'Not at all! It is only shy.',
    al13what: 'That is just what I want to know!',
    al13old: 'It is older than the Earth itself. Bring me one handful! Only, all we have left is one very small tank.',
    // The ion thruster: she explains it over the radio
    io1: 'This glass ball is full of xenon, a rare gas. Open the tap!',
    io2: 'The hot tip can throw electrons: tiny specks of minus. Aim for an atom: tap one!',
    io3: 'Ten pluses, and nowhere to go. This lever makes one grid plus and the other minus. Pull it!',
    io4: 'London to Paris in twelve seconds! But look: twice as fast took four times the pull.',
    io5: 'So fast! But how hard does it push? Hang something on the scale, and see what it can hold up.',
    io6: 'The beam is level! So this engine pushes just as hard as one sheet of paper weighs.',
    io7: 'One bang, and then nothing. Or a whisper that never stops. Now you know which one wins.',
    // The flight
    al13wait: 'There you are, high above the clouds! Pebble runs far, far up there. Now show me how patient you are, Tomi.',
    al13day: 'Do you see? No more night! So high up, the sun always finds a way past the Earth.',
    al13near: 'There it is! Nobody in the world has ever seen it from so near. Slowly now, it hardly pulls on you at all.',
    al13arm: 'One little touch, that is all I need. Go in as gently as a snowflake!',
    al13dust: 'You have got it! A handful of dust, older than the Earth. Come home, Tomi. We are all waiting for you!',
    al13stamp: 'Pebble’s own stamp. You are the first to have it, and for a while you will be the only one!',
    // The last evening
    lastdust: 'I looked at your dust all night long, Tomi. It is the same stuff as the mountains, and the sea, and you and me.',
  },
  beto: {
    ion: 'Only a small tank? Then we take an engine that hardly drinks at all. Look how small it is!',
    iogo: 'One sheet of paper, more it cannot lift. But it never gets tired! The probe is waiting for you up there, Tomi.',
    lastcome: 'Come out, Tomi, quickly! The sun is going down. And look who is here!',
    lastpaper: 'Your paper plane is on the Moon. So I have folded you a new one. Throw it, Tomi!',
    lastwhy: 'Do you still remember what I asked you, on the very first day? Why doesn’t it fall?',
    lastend: 'Now you know. And one day somebody will ask you, Tomi. Then you fold a sheet of paper, and let them find out.',
  },
  emi: {
    lastmum: 'My pilot! I came by plane. I had the seat at the window, and I did not close my eyes for one minute.',
  },
  juma: {
    lastjuma: 'I have brought hot coffee, Tomi! Do you see the steam? It goes up, like my storks.',
  },
  maya: {
    lastlight: 'Look up! That star, the one that moves. That is our Lantern.',
  },
};
export const CALLS = {
  pebble: { who: 'alma', script: ['al13call', 'al13stone', { say: { 'Is it dangerous?': 'al13shy', 'What is it made of?': 'al13what' } }, 'al13old'] },
};
export const BEFORE = { ion: ['pebble'] };
export const TALE = {
  m13: [
    { id: 'al13wait', gap: 1.4, when: () => true },
    { id: 'al13day', gap: 1.2, when: f => f.leg?.name === 'the long day' && !f.m.meet && f.m.light > 340 },
    { id: 'al13near', gap: 1, when: f => f.leg?.name === 'Pebble' },
    { id: 'al13arm', gap: 0.8, when: f => f.leg?.name === 'the sample' },
  ],
};
