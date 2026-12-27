// Physically based sky, sun, haze and reflections for each time of day.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const PRESETS = {
  morning: { elev: 14, azim: 100, turbidity: 6, rayleigh: 2.2, sun: 0xffd9ae, power: 2.6, hemi: 0.85, fog: 0xd9cfc2, exposure: 0.62, glow: 0.05 },
  noon: { elev: 58, azim: 150, turbidity: 4, rayleigh: 1.2, sun: 0xfff4e4, power: 2.9, hemi: 0.95, fog: 0xc6d3da, exposure: 0.5, glow: 0 },
  sunset: { elev: 4, azim: 262, turbidity: 8, rayleigh: 3, sun: 0xff8a48, power: 2.4, hemi: 0.6, fog: 0xc79584, exposure: 0.62, glow: 0.55 },
  night: { elev: 35, azim: 220, turbidity: 2, rayleigh: 0.2, sun: 0x93a8ff, power: 0.9, hemi: 0.75, fog: 0x1a2238, exposure: 0.95, glow: 1.25 },
};

export function createSky(renderer, scene) {
  const sky = new Sky();
  sky.scale.setScalar(20000);
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xdde8ff, 0x8a7a62, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 700 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, 120, 900);
  scene.background = new THREE.Color();

  const starGeo = new THREE.BufferGeometry();
  const pos = [];
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * 6.283, h = Math.random() * 1.4 + 0.1;
    pos.push(Math.cos(a) * Math.cos(h) * 3000, Math.sin(h) * 3000, Math.sin(a) * Math.cos(h) * 3000);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
  scene.add(stars);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const offset = new THREE.Vector3();
  let env = null, preset = PRESETS.morning;

  return {
    set(name) {
      preset = PRESETS[name];
      const night = name === 'night';
      const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - preset.elev), THREE.MathUtils.degToRad(preset.azim));
      offset.copy(dir).multiplyScalar(300);
      const u = sky.material.uniforms;
      u.rayleigh.value = preset.rayleigh;
      u.mieCoefficient.value = 0.0025 * preset.turbidity;
      u.mieDirectionalG.value = 0.8;
      u.sunPosition.value.copy(dir);
      sun.color.set(preset.sun);
      sun.intensity = preset.power;
      hemi.intensity = preset.hemi;
      scene.fog.color.set(preset.fog);
      scene.background.set(night ? 0x0d1224 : preset.fog);
      renderer.toneMappingExposure = preset.exposure;
      stars.visible = night;
      sky.visible = !night;
      // reflections: capture the sky (or the night glow) into an environment map
      envScene.background = night ? new THREE.Color(0x273052) : null;
      if (!night) envScene.add(sky);
      env?.dispose();
      env = pmrem.fromScene(envScene, 0, 0.1, 30000);
      scene.add(sky);
      scene.environment = env.texture;
      scene.environmentIntensity = night ? 0.5 : 0.45;
      return preset.glow;
    },
    follow(focus, camera) {
      sun.position.copy(focus).add(offset);
      sun.target.position.copy(focus);
      stars.position.copy(camera.position);
      sky.position.copy(camera.position);
    },
  };
}
