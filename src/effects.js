// Crash effects: sparks, smoke, dust, flying debris, camera shake and tumbling wrecks.
import * as THREE from 'three';
import { spawn } from './assets.js';

function puff(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createEffects(scene) {
  const smokeMap = puff('rgba(255,255,255,.85)', 'rgba(255,255,255,0)');
  const sparkMap = puff('rgba(255,250,210,1)', 'rgba(255,140,20,0)');
  const sprites = [];
  const sprite = (map, additive) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.visible = false;
    scene.add(s);
    const p = { s, v: new THREE.Vector3(), life: 0, max: 1, grow: 0, gravity: 0, opacity: 1, size: 1 };
    sprites.push(p);
    return p;
  };
  const sparks = Array.from({ length: 90 }, () => sprite(sparkMap, true));
  const smoke = Array.from({ length: 70 }, () => sprite(smokeMap, false));
  const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
  const debris = Array.from({ length: 50 }, () => {
    const mesh = new THREE.Mesh(debrisGeo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }));
    mesh.visible = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return { mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 };
  });
  const wrecks = [];
  let shake = 0, s = 0, m = 0, d = 0;

  const rand = (n) => (Math.random() - 0.5) * n;
  function emit(pool, index, x, y, z, vx, vy, vz, life, size, grow, gravity, color, opacity = 1) {
    const p = pool[index % pool.length];
    p.s.position.set(x, y, z);
    p.v.set(vx, vy, vz);
    p.life = p.max = life;
    p.size = size;
    p.grow = grow;
    p.gravity = gravity;
    p.opacity = opacity;
    p.s.material.color.set(color);
    p.s.visible = true;
  }

  return {
    crash(point, speed) {
      const k = Math.min(1, speed / 25);
      shake = Math.max(shake, 0.25 + k);
      for (let i = 0; i < 12 + k * 40; i++) {
        emit(sparks, s++, point.x, 0.8, point.z, rand(12 + speed * 0.5), Math.random() * 8, rand(12 + speed * 0.5), 0.3 + Math.random() * 0.5, 0.25, 0, 22, 0xffffff);
      }
      for (let i = 0; i < 6 + k * 16; i++) {
        emit(smoke, m++, point.x + rand(1.5), 0.5 + Math.random(), point.z + rand(1.5), rand(5), 0.6 + Math.random() * 2, rand(5), 0.8 + Math.random() * 1.2, 1, 3.5, -0.5, 0xb6a68c, 0.75);
      }
      const colours = [0xc9372c, 0xf4be2c, 0x1f9e9a, 0x9a9a9e, 0x17171c, 0xffffff];
      for (let i = 0; i < 4 + k * 22; i++) {
        const p = debris[d++ % debris.length];
        p.mesh.position.set(point.x, 0.9, point.z);
        p.mesh.scale.set(0.05 + Math.random() * 0.22, 0.03 + Math.random() * 0.08, 0.05 + Math.random() * 0.25);
        p.mesh.material.color.set(colours[(Math.random() * colours.length) | 0]);
        p.v.set(rand(8 + speed * 0.4), 2 + Math.random() * (3 + speed * 0.2), rand(8 + speed * 0.4));
        p.spin.set(rand(20), rand(20), rand(20));
        p.life = 3 + Math.random() * 2;
        p.mesh.visible = true;
      }
    },
    // thick smoke from a damaged engine, dust from skidding tyres
    exhaust(x, y, z, dark) {
      emit(smoke, m++, x + rand(0.4), y, z + rand(0.4), rand(0.6), 1.2, rand(0.6), 1.3, 0.4, 1.8, -0.2, dark ? 0x333333 : 0xcfc6b4, dark ? 0.6 : 0.35);
    },
    // a parked vehicle that has just been hit flies off and settles
    wreck(obstacle, dirX, dirZ, speed) {
      const rig = spawn(obstacle.kind);
      rig.position.set(obstacle.x, 0, obstacle.z);
      rig.rotation.y = obstacle.rot;
      scene.add(rig);
      obstacle.hide();
      wrecks.push({ rig, v: new THREE.Vector3(dirX * speed * 0.6, 1 + speed * 0.18, dirZ * speed * 0.6), spin: new THREE.Vector3(rand(8), rand(9), rand(8)), life: 7 });
      if (wrecks.length > 8) scene.remove(wrecks.shift().rig);
    },
    shakeCamera(camera, dt, time) {
      if (shake <= 0.01) return;
      camera.position.x += Math.sin(time * 71) * shake * 0.45;
      camera.position.y += Math.sin(time * 93) * shake * 0.35;
      camera.rotation.z += Math.sin(time * 57) * shake * 0.035;
      shake *= Math.exp(-4.5 * dt);
    },
    update(dt) {
      for (const p of sprites) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.v.y -= p.gravity * dt;
        p.s.position.addScaledVector(p.v, dt);
        p.size += p.grow * dt;
        p.s.scale.setScalar(p.size);
        p.s.material.opacity = Math.max(0, p.life / p.max) * p.opacity;
        if (p.life <= 0) p.s.visible = false;
      }
      for (const p of debris) {
        if (p.life <= 0) continue;
        p.life -= dt;
        p.v.y -= 18 * dt;
        p.mesh.position.addScaledVector(p.v, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        if (p.mesh.position.y < 0.06) {
          p.mesh.position.y = 0.06;
          p.v.set(p.v.x * 0.5, Math.abs(p.v.y) * 0.35, p.v.z * 0.5);
          p.spin.multiplyScalar(0.5);
        }
        if (p.life <= 0) p.mesh.visible = false;
      }
      for (let i = wrecks.length - 1; i >= 0; i--) {
        const w = wrecks[i];
        w.life -= dt;
        w.v.y -= 18 * dt;
        w.rig.position.addScaledVector(w.v, dt);
        w.rig.rotation.x += w.spin.x * dt;
        w.rig.rotation.y += w.spin.y * dt;
        w.rig.rotation.z += w.spin.z * dt;
        if (w.rig.position.y < 0) {
          w.rig.position.y = 0;
          w.v.set(w.v.x * 0.5, Math.abs(w.v.y) * 0.3, w.v.z * 0.5);
          w.spin.multiplyScalar(0.45);
        }
        if (w.life <= 0) { scene.remove(w.rig); wrecks.splice(i, 1); }
      }
    },
  };
}
