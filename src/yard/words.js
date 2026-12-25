// Everything the yard says. A caption is at most two short sentences: the player does something, the picture shows it, then the words name it.
import { BUILDS } from '../sim/parts.js';
export const TITLE = { m4: 'Your first rocket', m5: 'To the edge of space', m6: 'Two rockets in one', m7: 'The glass lantern', m8: 'The real Lantern', m11: 'Round the Moon', m12: 'Down to the Moon', own: 'Your own rocket' };
export const TASK = { m4: 'Ingrid’s camera, up to 1,600 m', m5: 'Through the golden hoop', m6: 'Fly higher than Ingrid', m7: 'Carry glass up to 2,400 m', m8: 'It has to stay up there', m11: 'Four pictures for June', m12: 'Land where nothing blows', own: 'Stack whatever you like' };
export const NAME = { nose: 'Nose cone', chutepack: 'Parachute', tank_s: 'Small tank', tank_l: 'Large tank', engine_l: 'Liquid engine', engine_3: 'Triple engine', engine_v: 'Wide engine', solid: 'Solid motor', booster: 'Boosters', decoupler: 'Decoupler', fins: 'Fins', fairing_base: 'Shell ring', fairing: 'Shells', glasssat: 'Lantern', capsule: 'Capsule', service: 'Service module', lander: 'Moon lander', probe: 'Ion probe' };
export const HELLO = {
  m4: 'Your first rocket, with <b>Ingrid’s camera</b> in the nose! Tap the <b>solid motor</b> on the train.',
  m5: 'This time with a <b>throttle</b>, so you can stop where you want. Tap the <b>liquid engine</b>.',
  m6: 'Ingrid never throws anything away. <b>You will!</b> Two rockets in one: start with an <b>engine</b>.',
  m7: 'Maya’s practice lantern is made of <b>window glass</b>. So be gentle! Start with an <b>engine</b>.',
  m8: 'The <b>real Lantern!</b> It must never fall down again, so this one gets big. Start with the <b>triple engine</b>.',
  m11: 'The biggest rocket I ever built. <b>You</b> sit on top, with June’s camera. Start with the triple engine.',
  m12: 'Your mum will be watching the Moon tonight. Start with the triple engine: the <b>lander</b> is heavy!',
  own: 'No plan today. Tap whatever you like, then let the wind machine have a go at it.',
};
export const DID = {
  nose: 'A point parts the air.', chutepack: 'Ingrid wants her camera back in one piece!', tank_s: 'Orange is fuel, blue is oxygen.', tank_l: 'A lot to drink, and a lot to lift.', engine_l: 'An engine with a throttle!', engine_3: 'Three bells for a heavy rocket.', engine_v: 'A wide bell, made for empty space.', solid: 'Big push, no off-switch.', booster: 'Two helpers for the heavy start.', decoupler: 'This ring lets go when the stage below is empty.', fins: 'Feathers for an arrow: the nose stays in front.', fairing_base: 'The shells will stand on this ring.', fairing: 'Now no wind gets in there.', glasssat: 'Careful, that is window glass!', capsule: 'Its blunt end is a shield against fire.', service: 'Engine, fuel and sun panels for the trip.', lander: 'Gold foil and four folded legs.', probe: 'A whisper of an engine, and very patient.',
};
export const NEXT = {
  nose: 'Now a pointed <b>nose</b> on top.', chutepack: 'Now the <b>parachute</b>, for the way down.', tank_s: 'Now a <b>small tank</b> for the engine to drink from.', tank_l: 'Now the <b>large tank</b>: it will be thirsty.', engine_l: 'Now an <b>engine</b>: something has to push.', engine_3: 'Now the <b>triple engine</b>: this one gets heavy.', engine_v: 'Now the engine with the <b>wide bell</b>.', solid: 'Now the <b>solid motor</b>: something has to push.', booster: 'Now hang the two <b>boosters</b> beside it.', decoupler: 'Now the <b>decoupler</b>, so the empty stage can fall away.', fins: 'Now the <b>fins</b>, right at the bottom.', fairing_base: 'Now the <b>shell ring</b>.', fairing: 'Now close the <b>shells</b> over it.', glasssat: 'Now the <b>glass lantern</b>.', capsule: 'Now the <b>capsule</b>, at the very top.', service: 'Now the <b>service module</b>.', lander: 'Now the <b>Moon lander</b>.',
};
export const AGAIN = { engine_l: 'Now a second <b>engine</b>, for the stage on top.', tank_s: 'Now one more <b>small tank</b>.', decoupler: 'Now the second <b>decoupler</b>.' };
// The surprise of a mission, one of the Moments. As long as it has not been tried, the words must not give it away.
export const HUSH = { stage: { did: { decoupler: 'A strong ring, full of springs. You will soon see why!' }, next: { decoupler: 'Now the <b>decoupler</b>: it holds the two rockets together.' } }, bell: { did: { engine_v: 'What a <b>huge</b> bell!' } } }, TRY = { m6: 'stage', m8: 'bell', m12: 'flop' };
export const TRIPS = [[BUILDS.m4.need, '1,600 m'], [BUILDS.m8.need, 'orbit'], [BUILDS.m12.need, 'Moon']], GOAL = { m4: '1,600 m', m5: 'space', m6: '4,000 m', m7: '2,400 m', m8: 'orbit', m11: 'Moon', m12: 'Moon' };   // speeds, and what the trip's own mark is called
export const STAGE = ['#ff7a5c', '#ffc93c', '#6fcf6a', '#a99bff', '#62b8ff', '#ff9ad0'];

// The signs on the rocket, when they are tapped.
export const SIGN = {
  push: X => X.push ? `The fire pushes with <b>${kN(X.push)} kN</b>. That holds up ${num(X.push / 9.81)} kg.` : 'No push yet. It takes an engine, and something for it to burn.',
  weight: X => X.push > X.weight ? `It weighs <i>${num(X.m)} kg</i>. The orange arrow is longer, so it will lift off.` : `It weighs <i>${num(X.m)} kg</i>. As long as the grey arrow is longer, it stays where it is.`,
  ball: X => X.bal.stable ? 'Hold it <b>here</b> and it balances. The heavy end is in front, as on an arrow.' : 'Hold it <b>here</b> and it balances. But the air grabs it farther up: the tail wants to go first!',
  ring: X => X.has('fins') ? 'Here the <i>air</i> grabs it. The fins pull this ring down to the tail, and there it belongs.' : 'Here the <i>air</i> grabs it. Without fins that is up at the nose, and the rocket turns round.',
  speed: X => X.stages.length > 1 ? 'Each stage adds <b>its strip</b> of speed. Then it falls away, and the rest is lighter.' : 'So fast can it get. A second stage would add <b>a strip of its own</b>.',
};
export const num = x => Math.round(x).toLocaleString('en-GB');
export const kN = f => f >= 9950 ? Math.round(f / 1000) : +(f / 1000).toFixed(1);

// Look inside: what to try, and then why it is so.
export const INSIDE = {
  tank_s: ['Orange is <b>fuel</b>, blue is <i>oxygen</i>. Pull the tank from side to side!', 'Up there is no air, and fire needs some. So a rocket brings its own <i>oxygen</i>.'],
  tank_l: ['The same drink, only much more of it. Pull it from side to side!', 'The <b>rings</b> on the wall break the waves. Sloshing fuel could push a rocket off its course!'],
  engine_l: ['Orange fuel and blue oxygen meet in there. Hold the button and <b>light it</b>!', 'The fire has only one way out: <b>down</b>. So it pushes the engine up.'],
  engine_3: ['Three bells, three fires. Hold the button and look at the bells!', 'They <b>swivel</b>, and the fire pushes the engine aside. That is how a big rocket steers.'],
  engine_v: ['Hold the button, climb, and keep an eye on the <b>flame</b> in that huge bell.', 'Near the ground the air squeezes the flame. In space nothing does, so it fills the <b>wide bell</b>.'],
  solid: ['Fuel and oxygen, baked into one block with a hole in it. <b>Light it!</b>', 'It burns from the hole <b>outward</b>: a lot of wall on fire, a lot of push. And no off-switch!'],
  booster: ['One of these on each side, for the heavy start. <b>Light it!</b>', 'Both have to let go at the same moment. With <b>one alone</b> the rocket would fly in a circle!'],
  decoupler: ['This ring holds two rockets together. Until somebody presses the <b>button</b>!', 'Click! The bolts let go, and <b>springs</b> push the two halves apart.'],
  fins: ['Inside a fin? <b>More fin!</b> Its work is outside, where it catches the air.', 'They can turn a little. Right at the tail, that swings the <b>whole rocket</b> round.'],
  nose: ['The air slides past a point. Hold the button and take the <b>point</b> off!', 'On a flat top the air piles up, like snow on a shovel. That is nearly <b>four times</b> the drag!'],
  fairing: ['Two shells keep the wind away from the lantern. <b>Open them!</b>', 'They only open where there is no wind. Then they fall away: empty shells are just <b>weight</b>.'],
  fairing_base: ['The shells stand on this ring, and so does the lantern. <b>Open them!</b>', 'Like a flower! But only where there is <b>no wind</b>, or it would tear them off.'],
  moon: ['The Moon: many stars, and <b>no air</b>. You are falling, so pull the cord!', 'Flop! Nothing fills it, and you fall <b>faster and faster</b>. Now try it at home.', 'Here the <b>air</b> fills it like a sail. On the Moon only an <b>engine</b> can slow you down.'],
  chutepack: ['A whole parachute, pressed as flat as a pancake. <b>Pull the cord!</b>', 'It opens small first, then wide. All at once, the <b>jerk</b> would tear it to pieces.'],
  glasssat: ['Two sun panels, folded up like a letter. <b>Unfold them!</b>', 'Sunlight on the panels makes electricity. And yes, the rest is really <b>glass</b>!'],
  capsule: ['It flies with its <b>flat</b> end first. That looks wrong. Let it fall!', 'The air piles up in front of the shield, and the fire stays away from the wall. A point would <b>melt</b>!'],
  service: ['Engine, fuel, water, air: everything for a long trip. And two sun panels. <b>Unfold them!</b>', 'It takes the capsule all the way to the Moon, and <b>home</b> again.'],
  lander: ['Four long legs, folded up small. <b>Wake it up!</b>', 'Its walls are as thin as <b>foil</b>. It never flies through air, so foil will do.'],
  probe: ['The smallest push in the whole yard. <b>Switch it on!</b>', 'It pushes no harder than a <b>breath</b>. But it can go on for years.'],
};

// The surprises of the missions (moments.js)
export const MOMENT = {
  dry: ['A new engine! Let us hear it…', 'Click… nothing. An engine gets <b>thirsty</b>! Put a <b>small tank</b> on top of it.'], wet: ['And now?', 'There we are: something to <b>burn</b>!'],
  creep: 'The arrows are almost the same: it would only <b>creep</b> up. Hang the two <b>boosters</b> beside it!', hup: 'Now the <b>orange</b> arrow wins by far! Give it to the <b>wind machine</b>, or launch it.',
  stage: 'Halfway up, the lower tank is <b>empty</b>. Carry it along, or not?', stageWay: { carry: 'Carry it along', drop: 'Let it go' },
  stageGo: { carry: 'One full tank, and <b>everything</b> comes along…', drop: 'One full tank, and only the <b>upper</b> half flies on…' },
  stageWon: { carry: n => `The whole tank gone, only <b>${n} m/s</b> won. A lot of the push went into <u>empty metal</u>!`, drop: n => `<b>${n} m/s</b> won! Look at the grey arrow: far less to carry.` },
  stageNext: { carry: 'And now without the empty half. Tap the <b>ring</b>!', drop: 'And if it keeps the empty half? Try that, <b>too</b>!' },
  stageSay: w => `The same tank of fuel: <b>${w.drop} m/s</b> instead of ${w.carry}. That is what the ring is for!`,
  breeze: ['Careful, that is glass!', 'Hear it tinkle? That was only a <b>breeze</b>! Close the <b>shells</b> over it, quickly.'],
  bell: 'What is such a <b>huge</b> bell good for? Take a look inside!',
  flop: 'A <b>parachute</b> needs no fuel at all. Could it land you on the Moon?',
};

// The wind machine
export const WIND = {
  guess: 'The wind will come from the left. Put your flag where the <b>nose</b> will go!', way: { in: 'Into the wind', away: 'Away from it', round: 'Round and round' },
  ok: 'The air drags the <b>fins</b> to the back, like the feathers of an arrow. So the nose points into the wind.',
  again: 'It swings back all by itself: the air drags the <b>fins</b> to the back.',
  told: { m5: 'Nose to the wind, tail to the back. The <b>fins</b> have done their work.', m6: 'Longer than before, and still it finds the wind. The <b>fins</b> sit far from the middle, so they pull hard.', m7: 'Those fat shells catch a lot of wind up front. But the <b>fins</b> win!', m8: 'A long rocket turns slowly, but it turns the right way. Well done, <b>fins</b>!', m11: 'Even this giant puts its nose into the wind. The <b>fins</b> do not care how big it is.', m12: 'All that weight, and four thin <b>fins</b> show it the way.' },
  bare: 'Round it goes! Nothing holds the tail back. It needs <b>fins</b> at the bottom.',
  finstop: 'Round it goes! The air grabbed the fins, and they were at the <b>wrong end</b>.',
  tail: 'Round it goes! The weight must sit <b>in front</b> of the fins, like the tip of an arrow.',
  steered: 'Round it goes! In flight the swivelling engine would hold it. Fins do that without any fuel.',
};
export const LIFT = {
  ok: (X, big) => X.twr > 2 ? 'The orange arrow wins by far. This one will jump off the pad!' : big ? `The fire could hold up <b>${num(Math.floor(X.push / 98.1) * 10)} kg</b>, and it weighs only <i>${num(X.m)}</i>. It will climb!` : 'The <b>orange</b> arrow is longer than the grey one. It will climb!',
  heavy: 'It roars and shakes and stays where it is: the grey arrow is longer. <b>Too heavy!</b>',
  slow: 'It lifts, but only just. While it creeps up, it burns fuel for nothing.',
};
