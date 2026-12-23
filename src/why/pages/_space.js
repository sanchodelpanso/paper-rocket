// What the pages in space share: plain light, a small Moon of one's own, round plates with numbers.
import * as THREE from 'three';
import { matte, mesh } from '../../garage/things.js';
import { clamp, smooth } from '../../sim/planet.js';
import { RM, moonHeight, moonTone } from '../../sim/moon.js';
import { plainMaterial } from '../../view/chunks.js';

// In the classic look every material is bent and lit as if it stood on the Earth. Near the Moon that puts it in the dark, so the things of a page there
// get three's own light back. Materials that bring their own shader (a Ship, Cotton) are left alone.
export const plain = o => { o.traverse(m => { for (const a of [m.material].flat()) if (a && (a.isMeshStandardMaterial || a.isMeshLambertMaterial || a.isMeshBasicMaterial) && !Object.hasOwn(a, 'onBeforeCompile')) plainMaterial(a); }); return o; };

// The game's own Moon (its craters and dark plains) as a ball of radius r, for pictures in which the real one stands somewhere else. Axes as in sim/moon.js:
// x toward the Earth, y north. steep: how much the relief is exaggerated.
export function toyMoon(r, { detail = 30, steep = 3.4 } = {}) {
  const q = new THREE.IcosahedronGeometry(1, detail).attributes.position, seen = new Map(), P = [], C = [], I = [], dark = new THREE.Color('#83819a'), pale = new THREE.Color('#f3ecdd'), c = new THREE.Color(), n = x => Math.round(x * 4000) + 5000;
  for (let i = 0; i < q.count; i++) { const d = [q.getX(i), q.getY(i), q.getZ(i)], key = (n(d[0]) * 1e4 + n(d[1])) * 1e4 + n(d[2]); let j = seen.get(key); if (j === undefined) { seen.set(key, j = P.length / 3); const h = r * (1 + moonHeight(d, 1) / RM * steep); P.push(d[0] * h, d[1] * h, d[2] * h); c.lerpColors(dark, pale, smooth(0.4, 0.68, moonTone(d, 10))); C.push(c.r, c.g, c.b); } I.push(j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return mesh(g, matte('#ffffff', { vertexColors: true }), null, false);
}

// A round plate with a few letters on it, facing +z, of radius 1. Call userData.end() at the end.
export function plate(text, { rim = '#d93a2b', back = '#fff8e6', ink = '#2b3440' } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, 128, 128); g.fillStyle = ink; g.font = "600 76px Fredoka, 'Arial Rounded MT Bold', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 69);
  const m = new THREE.CanvasTexture(c), o = new THREE.Group(); m.colorSpace = THREE.SRGBColorSpace; mesh(new THREE.CylinderGeometry(1, 1, 0.2, 30).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: rim }), o, false); mesh(new THREE.CircleGeometry(0.83, 30), new THREE.MeshBasicMaterial({ map: m }), o, false).position.z = 0.12; o.userData.end = () => m.dispose(); return o;
}
export const touch = matchMedia('(pointer: coarse)').matches;
// On a phone on its side the answer's card would lie over the middle of the picture: there it goes to the right, and the picture stands beside it. Call it every frame.
export const flat = () => innerWidth > innerHeight && innerHeight < 520;
export function besideCard(L) {
  const on = flat() && L.stepId === 'answer', mid = L.cap.parentElement, low = mid.parentElement; if (on !== !!L.aside) { L.aside = on; low.style.gridTemplateColumns = on ? 'minmax(0, 1fr) min(41vw, 350px)' : ''; mid.style.gridArea = on ? '1 / 2 / 3' : ''; if (!on) { mid.style.marginBottom = ''; L.asideH = -1; } L.left.style.gridArea = on ? '2 / 1' : ''; L.right.style.gridArea = on ? '2 / 2' : ''; L.cap.style.padding = on ? '9px 14px 10px' : ''; mid.style.alignSelf = on ? 'start' : ''; L.right.style.alignSelf = on ? 'end' : ''; L.lay = 0; }
  if (on) { const h = Math.round(L.right.offsetHeight); if (h !== L.asideH) { L.asideH = h; mid.style.marginBottom = h ? `${h + 9}px` : ''; }   /* the card reaches down to the button below it, however high the cards on the left are */ L.lay = 1; const r = mid.getBoundingClientRect(), b = [...L.left.children].some(c => c.offsetParent) ? L.left.getBoundingClientRect().height + 10 : 12; L.rig.inset(0, clamp(1 - (r.left - 6) / innerWidth, 0, 0.6), 52 / innerHeight, b / innerHeight); }
}
