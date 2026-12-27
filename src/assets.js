// Loads the Blender-made models and hands out copies of them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const glowUniform = { value: 0.1 };

export const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 });
export const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
glowMat.onBeforeCompile = (shader) => {
  shader.uniforms.uGlow = glowUniform;
  shader.fragmentShader = 'uniform float uGlow;\n' + shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * uGlow;',
  );
};

const roots = new Map();
const flatCache = new Map();

export async function loadModels(onProgress) {
  const gltf = await new GLTFLoader().loadAsync('models/surat.glb', (e) => e.total && onProgress?.(e.loaded / e.total));
  for (const node of [...gltf.scene.children]) {
    node.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.name === 'glow' ? glowMat : bodyMat;
      o.castShadow = o.receiveShadow = true;
    });
    roots.set(node.name, node);
  }
}

export function spawn(name) {
  const src = roots.get(name);
  if (!src) throw new Error(`Unknown model ${name}`);
  return src.clone(true);
}

export function parts(object, pattern) {
  const found = [];
  object.traverse((o) => { if (pattern.test(o.name) && !o.isMesh) found.push(o); else if (o.isMesh && pattern.test(o.name) && !pattern.test(o.parent.name)) found.push(o); });
  return found;
}

// Model merged into at most two geometries (body, glow) for instancing.
export function flatten(name) {
  if (flatCache.has(name)) return flatCache.get(name);
  const root = roots.get(name);
  root.updateMatrixWorld(true);
  const lists = new Map([[bodyMat, []], [glowMat, []]]);
  root.traverse((o) => {
    if (o.isMesh) lists.get(o.material).push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  const out = [];
  for (const [material, geos] of lists) if (geos.length) out.push({ geometry: mergeGeometries(geos), material });
  flatCache.set(name, out);
  return out;
}

export function footprint(name) {
  return new THREE.Box3().setFromObject(roots.get(name));
}
