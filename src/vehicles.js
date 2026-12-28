// Vehicle handling, and animation of wheels and walking people.
import { spawn } from './assets.js';
import { WATER, SOLID } from './city.js';
import { dress } from './shop.js';
import * as THREE from 'three';

export const MODES = {
  walk: { label: 'On foot', gu: 'પગપાળા', icon: '🚶', max: 3.5, accel: 20, turn: 10, cam: 6.5, radius: 0.4 },
  bicycle: { label: 'Cycle', gu: 'સાયકલ', icon: '🚲', max: 9, accel: 4, turn: 2.4, cam: 7.5, radius: 0.7, seat: [0, 0.28, 0.2] },
  scooter: { label: 'Scooter', gu: 'એક્ટિવા', icon: '🛵', max: 23, accel: 9, turn: 2.3, cam: 8, radius: 0.7, seat: [0, 0.14, 0.18] },
  auto: { label: 'Auto', gu: 'રિક્ષા', icon: '🛺', max: 18, accel: 6, turn: 1.9, cam: 9, radius: 1.1, seat: [0, 0.05, -0.25] },
  car: { label: 'Car', gu: 'કાર', icon: '🚗', max: 33, accel: 11, turn: 1.7, cam: 10, radius: 1.5 },
  boat: { label: 'Boat', gu: 'હોડી', icon: '⛵', max: 13, accel: 4, turn: 1.1, cam: 17, radius: 2, water: true },
};


// GJ 05 number plate, Mumbai-Auto style detail on every motor rig
let plateTex;
function addPlate(rig, mode) {
  if (!['auto','scooter','car'].includes(mode)) return;
  if (!plateTex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72;
    const x = c.getContext('2d');
    x.fillStyle = '#f7f7f0'; x.fillRect(0,0,256,72);
    x.fillStyle = '#173f9e'; x.fillRect(0,0,52,72);
    x.fillStyle = '#fff'; x.font = 'bold 20px sans-serif'; x.textAlign='center'; x.fillText('IND',26,44);
    x.fillStyle = '#111'; x.font = '900 40px sans-serif'; x.fillText('GJ 05 · 0001',158,50);
    x.strokeStyle = '#111'; x.lineWidth = 6; x.strokeRect(3,3,250,66);
    plateTex = new THREE.CanvasTexture(c);
  }
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(mode==='car'?0.62:0.44, mode==='car'?0.18:0.13),
    new THREE.MeshBasicMaterial({ map: plateTex }));
  plate.position.set(0, mode==='car'?0.55:0.62, mode==='car'?-1.72:-0.92);
  plate.rotation.y = Math.PI;
  plate.name = 'gj05-plate';
  rig.add(plate);
}

// headlight cone + tail glow, lit after dark (opacity driven by lamp glow)
export function setLights(rig, glow, braking = false) {
  if (!rig) return;
  // cached at build time: no per-frame traverse
  for (const o of rig.userData.lights || []) {
    o.material.opacity = o.name === 'headlight' ? 0.20 * glow
      : o.name === 'lightpool' ? 0.30 * glow
      : Math.min(1, (braking ? 1 : 0.55) * Math.max(glow, braking ? 0.9 : 0));
  }
}
function addLights(rig, mode) {
  if (!['auto','scooter','car','bicycle'].includes(mode)) return;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(mode==='car'?1.5:0.9, 7, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cone.name='headlight'; cone.rotation.x = -Math.PI/2 - 0.06; cone.position.set(0, 0.55, mode==='car'?5.2:4.2); rig.add(cone);
  const tail = new THREE.Mesh(new THREE.PlaneGeometry(mode==='car'?0.9:0.34, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0 }));
  tail.name='taillight'; tail.position.set(0, mode==='car'?0.72:0.68, mode==='car'?-1.74:-0.94); tail.rotation.y=Math.PI; rig.add(tail);
  // warm pool of light on the road ahead, readable even when cone is subtle
  const pool = new THREE.Mesh(new THREE.CircleGeometry(mode==='car'?1.9:1.25, 24),
    new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.name='lightpool'; pool.rotation.x=-Math.PI/2; pool.scale.set(1, 2.1, 1);
  pool.position.set(0, 0.04, mode==='car'?6.4:5.2); rig.add(pool);
  rig.userData.lights = [cone, tail, pool];
}

export function makeRig(mode, mine = false) {
  if (mode === 'walk') {
    const walker = spawn('rider');
    if (mine) dress(walker);
    return walker;
  }
  const rig = spawn(mode);
  addPlate(rig, mode);
  addLights(rig, mode);
  const { seat } = MODES[mode];
  if (seat) {
    const driver = spawn('rider');
    driver.position.set(...seat);
    for (const c of driver.children) {
      if (/_leg/.test(c.name)) { c.rotation.x = -1.35; bend(c, /_knee/, 1.35); }
      if (/_arm/.test(c.name)) { c.rotation.x = -0.75; bend(c, /_elbow/, -0.55); }
    }
    driver.name = 'driver';
    if (mine) dress(driver);
    rig.add(driver);
  }
  return rig;
}

// knees and elbows hang inside the leg and arm they belong to
function bend(limb, joint, angle) {
  const part = limb.children.find((c) => joint.test(c.name));
  if (part) part.rotation.x = angle;
}

export function animateRig(rig, speed, time, dt) {
  const moving = Math.abs(speed) > 0.3;
  const beat = time * (4 + Math.abs(speed));
  for (const c of rig.children) {
    if (/_wheel_/.test(c.name)) c.rotation.x += (speed * dt) / 0.35;
    else if (/_(leg|arm)[LR]/.test(c.name)) {
      const leg = c.name.includes('_leg');
      const side = c.name.includes('L') === leg ? 1 : -1;
      c.rotation.x = moving ? Math.sin(beat) * (leg ? 0.6 : 0.45) * side : 0;
      if (leg) bend(c, /_knee/, moving ? Math.max(0, Math.cos(beat) * side) * 0.9 + 0.05 : 0);
      else bend(c, /_elbow/, moving ? -0.25 - Math.min(0.9, Math.abs(speed) * 0.12) : -0.08);
    }
  }
}

const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

// Returns the speed of a hit against a wall or the river bank, or 0.
export function drive(city, player, input, camYaw, dt) {
  const spec = MODES[player.mode];
  const passable = (x, z) => {
    const c = city.cellAt(x, z);
    if (spec.water) return c === WATER;
    return c !== WATER && c !== SOLID && (player.mode === 'walk' || !city.onDivider(x, z));
  };
  const fits = (x, z) => {
    const fx = Math.sin(player.heading) * spec.radius, fz = Math.cos(player.heading) * spec.radius;
    return passable(x + fx, z + fz) && passable(x - fx, z - fz) && passable(x, z);
  };

  if (player.mode === 'walk') {
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (mag > 0.05) {
      const want = camYaw + Math.atan2(-input.x, input.y);
      const diff = Math.atan2(Math.sin(want - player.heading), Math.cos(want - player.heading));
      player.heading += diff * Math.min(1, spec.turn * dt);
    }
    player.speed = approach(player.speed, mag * spec.max * (input.boost ? 2.2 : 1), spec.accel * dt);
  } else {
    const max = spec.max * (input.boost ? 1.4 : 1) * (player.power || 1);
    const target = input.y > 0 ? input.y * max : input.y < 0 ? input.y * spec.max * 0.25 : 0;
    const reversing = player.speed && Math.sign(input.y) !== Math.sign(player.speed);
    const rate = input.brake ? spec.accel * 3 : input.y === 0 ? spec.accel * 0.5 : reversing ? spec.accel * 2.5 : spec.accel;
    player.speed = approach(player.speed, input.brake ? 0 : target, rate * dt);
    const grip = Math.min(1, Math.abs(player.speed) / 4) * Math.sign(player.speed || 1);
    const highSpeed = 1 / (1 + Math.max(0, Math.abs(player.speed) - 12) * 0.035);
    // steering eases in and out instead of snapping, like a real handlebar
    player.steer = (player.steer || 0) + (input.x - (player.steer || 0)) * Math.min(1, dt * 9);
    player.heading -= player.steer * spec.turn * grip * highSpeed * (input.brake ? 1.35 : 1) * dt;
    const leanGoal = -player.steer * Math.min(1, Math.abs(player.speed) / 16);
    player.lean += (leanGoal - player.lean) * Math.min(1, dt * 7);
    player.skid = Math.abs(player.speed) > 8 && (input.brake || (Math.abs(input.x) > 0.5 && Math.abs(player.speed) > 18));
  }

  const dx = Math.sin(player.heading) * player.speed * dt, dz = Math.cos(player.heading) * player.speed * dt;
  const { x, z } = player.pos;
  if (!fits(x, z) || fits(x + dx, z + dz)) { // a wedged vehicle may always drive out
    player.pos.x += dx;
    player.pos.z += dz;
    return 0;
  }
  const speed = Math.abs(player.speed);
  // a glancing touch slides along the wall; a square hit bounces back
  if (fits(x + dx, z) && Math.abs(dx) > Math.abs(dz) * 1.2) { player.pos.x += dx; player.speed *= 0.9; return speed * 0.3; }
  if (fits(x, z + dz) && Math.abs(dz) > Math.abs(dx) * 1.2) { player.pos.z += dz; player.speed *= 0.9; return speed * 0.3; }
  player.speed *= -0.25;
  return speed;
}
