// Shaders without a stop. The first time a material is drawn, its shader has to be compiled, and three.js waits for that: 60 to 600 ms in which the whole game stood still (a flame that lights,
// the ship's first picture in space …). The graphics chip's driver can do it on the side (KHR_parallel_shader_compile), so here such a thing is left out of the picture until its shader is ready, mostly
// for a few pictures. Where it would be missed, the picture before stays in front meanwhile (view/melt.js), or `rehearse` draws it ahead of time where nobody sees it.
//
// How: three asks a program for its uniforms before it touches anything else. A program that is not ready yet throws LATER there, and the draw call that asked is dropped (`renderBufferDirect`).
// That only happens while the gate is open (`gate.through`): pictures over the whole screen, which nothing could stand in for, still wait.
const LATER = { later: true };

export const gate = {
  on: false, left: 0, was: 0,        // left: draws dropped in this picture so far · was: in the last one
  waiting: new Set(), most: Infinity,   // programs that were asked for · how many may be opened in a picture: each costs a small stop of its own (the first question about a program has to wait for the chip), so in play they come one by one
  // The first question is asked at the very start of a picture, when the chip has nothing else on its list: in the middle of one it took 50 ms instead of 1.
  open() { let n = 0; for (const p of this.waiting) { if (n >= this.most) break; if (p.program && !p.isReady()) continue; this.waiting.delete(p); if (p.program) { p.getUniforms(); n++; } } },
  names: new Map(),                  // material → how often it was late, for the tools
  through(fn) { const o = this.on; this.on = !this.off; try { return fn(); } finally { this.on = o; } },
  tick(most = Infinity) { this.was = this.left; this.left = 0; this.most = most; },   // after each picture
  get busy() { return this.was > 0 || this.jobs.length > 0; },
  // Things to be drawn ahead (see `rehearse`): fn is called before each picture until it returns true. They get in each other's way least one after the other.
  jobs: [], ahead(fn) { this.jobs.push({ fn, n: 0 }); },
  work() { const j = this.jobs[0]; if (!j) return; let done = this.off || ++j.n > 600; try { done ||= j.fn(); } catch (e) { console.error('could not be drawn ahead', e); done = true; } if (done) this.jobs.shift(); },
  off: /[?&]nogate\b/.test(globalThis.location?.search || ''),
};

export function installGate(renderer) {
  // three asks for the compiler's messages about every shader, and each question stops everything for 20 to 80 ms. Whether it worked is known without asking; only when it did not, the messages are fetched.
  renderer.debug.checkShaderErrors = false;
  const tell = p => { const gl = renderer.getContext(); if (gl.isContextLost() || gl.getProgramParameter(p.program, gl.LINK_STATUS)) return; console.error('a shader does not work:', p.name || p.type, gl.getProgramInfoLog(p.program), ...(gl.getAttachedShaders(p.program) || []).map(s => gl.getShaderInfoLog(s))); };
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (!gate.on) return draw(camera, scene, geometry, material, object, group);
    try { draw(camera, scene, geometry, material, object, group); } catch (e) { if (e !== LATER) throw e; gate.left++; gate.names.set(material, (gate.names.get(material) || 0) + 1); }
  };
  const watch = () => {
    const list = renderer.info.programs, push = list.push;
    list.push = p => {
      const uniforms = p.getUniforms, attributes = p.getAttributes, open = () => { p.getUniforms = uniforms; p.getAttributes = attributes; };
      p.getUniforms = () => { if (gate.on) { gate.waiting.add(p); throw LATER; } open(); const u = p.getUniforms(); tell(p); return u; };
      p.getAttributes = () => { open(); const a = p.getAttributes(); tell(p); return a; };
      return push.call(list, p);
    };
  };
  watch(); renderer.domElement.addEventListener('webglcontextrestored', () => queueMicrotask(watch));   // the renderer starts a new list then
}

// Draws things once where nobody sees them, so that their shaders (and what the chip prepares at the first real draw) are there when they are needed. `render`: draws the scene they are in, the way it will be
// done later, into the same kind of target. Hidden things are shown for it. Returns true when everything is ready; call it again in the next picture until then (`gate.ahead` does).
export function rehearse(objects, render) {
  const undo = [], show = o => { if (o.visible || o.isLight) return; undo.push([o, 'visible', false]); o.visible = true; };   // a light more or less would make other shaders
  for (const o of objects) { for (let p = o; p; p = p.parent) show(p); o.traverse(q => { show(q); if (q.frustumCulled) { undo.push([q, 'frustumCulled', true]); q.frustumCulled = false; } }); }
  const before = gate.left; try { gate.through(render); } finally { for (const [o, k, v] of undo.reverse()) o[k] = v; }
  const late = gate.left - before; gate.left = before; return !late;
}
