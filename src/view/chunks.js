// three.js's own shader chunks, copied before anything patches them. The game world bends its vertices (bend.js) and
// lights every pixel by its local sun (planetLight.js); both patch THREE.ShaderChunk for every material. Scenes that
// are not on the planet (ships in space, the Moon, the engine in its window) use plainMaterial() to get the untouched chunks back.
import * as THREE from 'three';

export const PLAIN = { project_vertex: THREE.ShaderChunk.project_vertex, lights_pars_begin: THREE.ShaderChunk.lights_pars_begin, lights_fragment_begin: THREE.ShaderChunk.lights_fragment_begin };

const swap = (src, name) => src.replace(`#include <${name}>`, PLAIN[name]);

// Make a material ignore the planet: no curvature, plain three.js lights. `extra(shader)` can patch it further.
export function plainMaterial(mat, extra) {
  mat.onBeforeCompile = shader => {
    shader.vertexShader = swap(shader.vertexShader, 'project_vertex');
    shader.fragmentShader = swap(swap(shader.fragmentShader, 'lights_pars_begin'), 'lights_fragment_begin');
    extra?.(shader);
  };
  const key = 'plain' + (extra ? extra.key || extra.toString().length : '');
  mat.customProgramCacheKey = () => key;
  return mat;
}
