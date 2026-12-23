// The questions of the rocket flights, by mission, in the order they matter, and the quiet moments at which one opens by itself (only once).
// Each page is a file of its own in pages/ (README.md tells how they are made).
const page = (id, title, file) => ({ id, title, load: () => import(`./pages/${file}.js`) });
const push = page('m4.push', 'What does a rocket push against?', 'push'), coast = page('m4.coast', 'Burnt out, and still climbing?', 'coast'), fins = page('m4.fins', 'What are the fins for?', 'fins');
const maxq = page('m5.maxq', 'Why slow down on the way up?', 'maxq'), stage = page('m6.stage', 'Why throw half of the rocket away?', 'stage'), shell = page('m7.shell', 'Why does the satellite wear a shell?', 'shell');
const cannon = page('m8.cannon', 'Why don’t satellites fall down?', 'cannon'), top = page('m8.top', 'Why push again at the top?', 'top'), stop = page('m9.stop', 'How do you stop where there is no air?', 'stop'), catchUp = page('m9.catch', 'Speed up to catch up?', 'catch');
const burn = page('m10.burn', 'How do you come down from orbit?', 'burn'), shield = page('m10.shield', 'Why fly with the flat side first?', 'shield'), lead = page('m11.lead', 'How do you hit a Moon that moves?', 'lead'), brake = page('m11.brake', 'Why brake at the Moon?', 'brake');
const flame = page('m12.flame', 'How do you land on a flame?', 'flame'), chute = page('m12.chute', 'Why no parachute on the Moon?', 'chute'), spiral = page('m13.spiral', 'Can a tiny push move a ship?', 'spiral');

export const ALL = { m4: [push, coast, fins], m5: [maxq, coast], m6: [stage, maxq], m7: [shell, stage], m8: [cannon, top], m9: [stop, catchUp], m10: [burn, shield], m11: [lead, brake], m12: [flame, chute], m13: [spiral] };
export const WHEN = { m4: { pad: 0, burnout: 1 }, m5: { pad: 0 }, m6: { pad: 0 }, m7: { pad: 0 }, m8: { pad: 0, top: 1 }, m9: { glide: 0 }, m10: { start: 0, air: 1 }, m11: { parked: 0, moon: 1 }, m12: { moon: 1, final: 0 }, m13: { whisper: 0 } };
