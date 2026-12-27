// Monsoon over Surat: rain streaks wrapping around the rider, grey light
// (via sky.setRain) and wet shining roads (via city.setWet). One Points
// cloud, cheap enough for phones.
import * as THREE from 'three';

function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(200,220,240,0)');
  grad.addColorStop(0.5, 'rgba(200,220,240,.85)');
  grad.addColorStop(1, 'rgba(200,220,240,0)');
  g.fillStyle = grad;
  g.fillRect(6, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export function createMonsoon(scene, { touch = false } = {}) {
  const COUNT = touch ? 950 : 1700;
  const RADIUS = 55, HEIGHT = 42;
  const pos = new Float32Array(COUNT * 3);
  const speed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos[i * 3] = (Math.random() - 0.5) * RADIUS * 2;
    pos[i * 3 + 1] = Math.random() * HEIGHT;
    pos[i * 3 + 2] = (Math.random() - 0.5) * RADIUS * 2;
    speed[i] = 26 + Math.random() * 14;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: streakTexture(), size: 2.3, transparent: true, opacity: 0,
    depthWrite: false, color: 0xcfe0f2,
  });
  const rain = new THREE.Points(geo, mat);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  let on = false, amount = 0;
  return {
    get on() { return on; },
    set(value) { on = value; },
    setQuality(tier) { geo.setDrawRange(0, Math.floor(COUNT * ([1, 0.65, 0.4][tier] ?? 1))); },
    update(focus, dt) {
      amount += ((on ? 1 : 0) - amount) * Math.min(1, dt * 1.6);
      rain.visible = amount > 0.02;
      if (!rain.visible) return amount;
      mat.opacity = amount * 0.8;
      rain.position.set(focus.x, 0, focus.z);
      const wind = 4.5; // monsoon rain never falls straight in Surat
      for (let i = 0; i < COUNT; i++) {
        let y = pos[i * 3 + 1] - speed[i] * dt;
        let x = pos[i * 3] + wind * dt;
        if (y < 0) { y = HEIGHT; x = (Math.random() - 0.5) * RADIUS * 2; pos[i * 3 + 2] = (Math.random() - 0.5) * RADIUS * 2; }
        if (x > RADIUS) x -= RADIUS * 2;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
      }
      geo.attributes.position.needsUpdate = true;
      return amount;
    },
  };
}
