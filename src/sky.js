// Physically based sky, sun, haze and reflections for each time of day.
// Switching time blends smoothly over a few seconds instead of snapping,
// so pressing T feels like the day actually turning over Surat.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const PRESETS = {
  morning: { elev: 14, azim: 100, turbidity: 6, rayleigh: 2.2, sun: 0xffd9ae, power: 2.6, hemi: 0.85, fog: 0xd9cfc2, exposure: 0.62, glow: 0.05 },
  noon: { elev: 58, azim: 150, turbidity: 4, rayleigh: 1.2, sun: 0xfff4e4, power: 2.9, hemi: 0.95, fog: 0xc6d3da, exposure: 0.5, glow: 0 },
  sunset: { elev: 4, azim: 262, turbidity: 8, rayleigh: 3, sun: 0xff8a48, power: 2.4, hemi: 0.6, fog: 0xc79584, exposure: 0.62, glow: 0.55 },
  night: { elev: 35, azim: 220, turbidity: 2, rayleigh: 0.35, sun: 0xaec4ff, power: 1.7, hemi: 1.45, fog: 0x33406b, exposure: 1.3, glow: 1.25 },
};
const NUMBERS = ['elev', 'azim', 'turbidity', 'rayleigh', 'power', 'hemi', 'exposure', 'glow'];
const BLEND_SECONDS = 2.6;

export function createSky(renderer, scene) {
  const sky = new Sky();
  sky.scale.setScalar(20000);
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(0xdde8ff, 0xa08a6a, 1);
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
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const offset = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const sunCol = new THREE.Color(), fogCol = new THREE.Color(), bgCol = new THREE.Color();
  let env = null;

  // the values currently on screen, and where a blend is heading
  const live = { ...PRESETS.morning };
  let from = null, to = null, blend = 1, targetName = 'morning';
  let rainOn = false, rainK = 0; // monsoon grey, eased in and out
  const rainFog = new THREE.Color(0x7e8b96), rainSun = new THREE.Color(0xb9c6cf);

  function apply(p, name) {
    // shortest way round the compass so the sun does not spin the long way
    dir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - p.elev), THREE.MathUtils.degToRad(p.azim));
    offset.copy(dir).multiplyScalar(300);
    const u = sky.material.uniforms;
    u.rayleigh.value = p.rayleigh;
    u.mieCoefficient.value = 0.0025 * p.turbidity;
    u.mieDirectionalG.value = 0.8;
    u.sunPosition.value.copy(dir);
    sun.color.copy(sunCol).lerp(rainSun, rainK * 0.7);
    sun.intensity = p.power * (1 - rainK * 0.55);
    hemi.intensity = p.hemi * (1 - rainK * 0.15);
    scene.fog.color.copy(fogCol).lerp(rainFog, rainK * (name === 'night' ? 0.35 : 0.75));
    scene.background.copy(bgCol).lerp(rainFog, rainK * (name === 'night' ? 0.3 : 0.7));
    renderer.toneMappingExposure = p.exposure * (1 - rainK * 0.12);
    u.turbidity.value = p.turbidity + rainK * 14; // clouded-over sky
    // stars fade in with the lamp glow instead of popping on at "night"
    starMat.opacity = THREE.MathUtils.clamp((p.glow - 0.55) / 0.7, 0, 1);
    stars.visible = starMat.opacity > 0.01;
    sky.visible = name !== 'night' || blend < 1;
  }

  function captureEnv(name) {
    const night = name === 'night';
    envScene.background = night ? new THREE.Color(0x3d4c7d) : null;
    if (!night) envScene.add(sky);
    env?.dispose();
    env = pmrem.fromScene(envScene, 0, 0.1, 30000);
    scene.add(sky);
    scene.environment = env.texture;
    scene.environmentIntensity = night ? 0.95 : 0.45;
  }

  function settle(name) {
    Object.assign(live, PRESETS[name]);
    sunCol.set(PRESETS[name].sun);
    fogCol.set(PRESETS[name].fog);
    bgCol.set(name === 'night' ? 0x232f52 : PRESETS[name].fog);
    apply(live, name);
    captureEnv(name);
    return live.glow;
  }

  return {
    // Jump straight to a preset (boot, onboarding preview is a blend too).
    set(name, instant = false) {
      targetName = name;
      if (instant || !env) { from = to = null; blend = 1; return settle(name); }
      from = { ...live, sun: sunCol.getHex(), fog: fogCol.getHex(), bg: bgCol.getHex() };
      // unwrap azimuth so the blend takes the short arc
      const target = { ...PRESETS[name] };
      while (target.azim - from.azim > 180) target.azim -= 360;
      while (target.azim - from.azim < -180) target.azim += 360;
      to = target;
      blend = 0;
      return live.glow;
    },
    setRain(on) { rainOn = on; },
    // performance tiers: smaller shadow map on weaker devices
    setQuality(tier) {
      const size = [2048, 1024, 512][tier] || 2048;
      if (sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose(); sun.shadow.map = null;
    },
    // Advance a blend; returns the lamp/window glow for this frame.
    update(dt) {
      const rainTarget = rainOn ? 1 : 0;
      if (Math.abs(rainK - rainTarget) > 0.001 && (!to || blend >= 1)) {
        rainK += (rainTarget - rainK) * Math.min(1, dt * 1.4);
        apply(live, targetName);
        return live.glow;
      }
      rainK += (rainTarget - rainK) * Math.min(1, dt * 1.4);
      if (!to || blend >= 1) return live.glow;
      blend = Math.min(1, blend + dt / BLEND_SECONDS);
      const k = blend * blend * (3 - 2 * blend); // smoothstep
      for (const key of NUMBERS) live[key] = from[key] + (to[key] - from[key]) * k;
      sunCol.set(from.sun).lerp(new THREE.Color(to.sun), k);
      fogCol.set(from.fog).lerp(new THREE.Color(to.fog), k);
      bgCol.set(from.bg).lerp(new THREE.Color(targetName === 'night' ? 0x232f52 : to.fog), k);
      apply(live, targetName);
      if (blend >= 1) { const name = targetName; from = to = null; settle(name); }
      return live.glow;
    },
    follow(focus, camera) {
      sun.position.copy(focus).add(offset);
      sun.target.position.copy(focus);
      stars.position.copy(camera.position);
      sky.position.copy(camera.position);
    },
  };
}
