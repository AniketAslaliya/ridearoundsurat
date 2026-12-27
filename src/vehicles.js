// Vehicle handling, and animation of wheels and walking people.
import { spawn } from './assets.js';
import { cellAt, WATER, SOLID } from './world.js';

export const MODES = {
  walk: { label: 'On foot', gu: 'પગપાળા', icon: '🚶', max: 7, accel: 30, turn: 10, cam: 8, radius: 0.5 },
  bicycle: { label: 'Cycle', gu: 'સાયકલ', icon: '🚲', max: 12, accel: 6, turn: 2.4, cam: 9, radius: 0.7, seat: [0, 0.28, 0.2] },
  scooter: { label: 'Scooter', gu: 'એક્ટિવા', icon: '🛵', max: 22, accel: 10, turn: 2.3, cam: 10, radius: 0.7, seat: [0, 0.14, 0.18] },
  auto: { label: 'Auto', gu: 'રિક્ષા', icon: '🛺', max: 18, accel: 7, turn: 1.9, cam: 11, radius: 1.1, seat: [0, 0.05, -0.25] },
  car: { label: 'Car', gu: 'કાર', icon: '🚗', max: 30, accel: 12, turn: 1.8, cam: 12, radius: 1.4 },
  boat: { label: 'Boat', gu: 'હોડી', icon: '⛵', max: 13, accel: 4, turn: 1.1, cam: 17, radius: 2, water: true },
};

export function makeRig(mode) {
  if (mode === 'walk') return spawn('rider');
  const rig = spawn(mode);
  const { seat } = MODES[mode];
  if (seat) {
    const driver = spawn('rider');
    driver.position.set(...seat);
    for (const c of driver.children) {
      if (/_leg/.test(c.name)) c.rotation.x = -1.35;
      if (/_arm/.test(c.name)) c.rotation.x = -0.9;
    }
    driver.name = 'driver';
    rig.add(driver);
  }
  return rig;
}

export function animateRig(rig, speed, time, dt) {
  for (const c of rig.children) {
    if (/_wheel_/.test(c.name)) c.rotation.x += (speed * dt) / 0.35;
    else if (/_(leg|arm)[LR]/.test(c.name)) {
      const side = c.name.includes('L') === c.name.includes('_leg') ? 1 : -1;
      c.rotation.x = Math.abs(speed) > 0.3 ? Math.sin(time * (4 + Math.abs(speed))) * 0.6 * side : 0;
    }
  }
}

function passable(mode, x, z) {
  const c = cellAt(x, z);
  return MODES[mode].water ? c === WATER : c !== WATER && c !== SOLID;
}

function fits(mode, x, z, heading) {
  const r = MODES[mode].radius, fx = Math.sin(heading) * r, fz = Math.cos(heading) * r;
  return passable(mode, x + fx, z + fz) && passable(mode, x - fx, z - fz) && passable(mode, x, z);
}

const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

export function drive(player, input, camYaw, dt) {
  const spec = MODES[player.mode];
  if (player.mode === 'walk') {
    // move relative to the camera
    const mag = Math.min(1, Math.hypot(input.x, input.y));
    if (mag > 0.05) {
      const want = camYaw + Math.atan2(-input.x, input.y);
      const diff = Math.atan2(Math.sin(want - player.heading), Math.cos(want - player.heading));
      player.heading += diff * Math.min(1, spec.turn * dt);
    }
    player.speed = approach(player.speed, mag * spec.max * (input.boost ? 2 : 1), spec.accel * dt);
  } else {
    const max = spec.max * (input.boost ? 1.45 : 1);
    const target = input.y > 0 ? input.y * max : input.y < 0 ? input.y * spec.max * 0.3 : 0;
    const rate = input.brake ? spec.accel * 4 : input.y === 0 ? spec.accel * 0.6 : Math.sign(input.y) !== Math.sign(player.speed) && player.speed ? spec.accel * 2.5 : spec.accel;
    player.speed = approach(player.speed, input.brake ? 0 : target, rate * dt);
    const grip = Math.min(1, Math.abs(player.speed) / 4) * Math.sign(player.speed || 1);
    player.heading -= input.x * spec.turn * grip * dt;
    player.lean = -input.x * Math.min(1, Math.abs(player.speed) / spec.max);
  }

  const dx = Math.sin(player.heading) * player.speed * dt, dz = Math.cos(player.heading) * player.speed * dt;
  const { x, z } = player.pos;
  const stuck = !fits(player.mode, x, z, player.heading); // always let a wedged vehicle out
  if (stuck || fits(player.mode, x + dx, z + dz, player.heading)) { player.pos.x += dx; player.pos.z += dz; }
  else if (fits(player.mode, x + dx, z, player.heading)) { player.pos.x += dx; player.speed *= 0.96; }
  else if (fits(player.mode, x, z + dz, player.heading)) { player.pos.z += dz; player.speed *= 0.96; }
  else player.speed *= -0.2;
}
