// Autos, scooters and people that roam the streets around the player.
import { nodes } from './world.js';
import { makeRig, animateRig } from './vehicles.js';
import { spawn } from './assets.js';

const NEAR = 40, FAR = 260;

export function createTraffic(scene) {
  const agents = [];
  const add = (rig, speed, walker) => {
    scene.add(rig);
    agents.push({ rig, speed, walker, from: -1, to: -1, t: 0, width: 8 });
  };
  const kinds = ['auto', 'auto', 'auto', 'scooter', 'scooter', 'scooter', 'scooter', 'car', 'car', 'bicycle'];
  for (let i = 0; i < 36; i++) {
    const kind = kinds[i % kinds.length];
    add(makeRig(kind), kind === 'bicycle' ? 4 : 7 + (i % 5), false);
  }
  for (let i = 0; i < 4; i++) add(spawn('bus'), 7, false);
  for (let i = 0; i < 40; i++) add(spawn(i % 2 ? 'man' : 'woman'), 1.3 + (i % 3) * 0.2, true);

  let candidates = [];
  let refresh = 0;

  function respawn(a, px, pz) {
    if (!candidates.length) return false;
    const from = candidates[Math.floor(Math.random() * candidates.length)];
    const links = nodes[from].links;
    if (!links.length) return false;
    const l = links[Math.floor(Math.random() * links.length)];
    a.from = from;
    a.to = l.to;
    a.width = l.w;
    a.t = 0;
    return Math.hypot(nodes[from].x - px, nodes[from].z - pz) > NEAR;
  }

  return function update(player, time, dt) {
    const { x: px, z: pz } = player.pos;
    refresh -= dt;
    if (refresh <= 0) {
      refresh = 2;
      candidates = [];
      nodes.forEach((n, i) => { const d = Math.hypot(n.x - px, n.z - pz); if (d < FAR * 0.85) candidates.push(i); });
    }
    for (const a of agents) {
      let n = nodes[a.from];
      if (!n || Math.hypot(a.rig.position.x - px, a.rig.position.z - pz) > FAR) {
        a.rig.visible = a.from >= 0 && false;
        if (!respawn(a, px, pz)) { a.from = -1; continue; }
        n = nodes[a.from];
      }
      let m = nodes[a.to];
      let len = Math.hypot(m.x - n.x, m.z - n.z) || 1;
      const dx = (m.x - n.x) / len, dz = (m.z - n.z) / len;
      // left-hand traffic; walkers keep to the edge
      const off = a.walker ? a.width / 2 + 0.6 : a.width / 4;
      const x = n.x + dx * a.t + dz * off, z = n.z + dz * a.t - dx * off;
      // stop for the player instead of driving through
      const ahead = (px - x) * dx + (pz - z) * dz;
      const blocked = !a.walker && ahead > 0 && ahead < 7 && Math.abs((px - x) * dz - (pz - z) * dx) < 2;
      if (!blocked) a.t += a.speed * dt;
      if (a.t >= len) {
        const links = m.links.filter((l) => l.to !== a.from);
        const l = links.length ? links[Math.floor(Math.random() * links.length)] : m.links[0];
        a.from = a.to;
        a.to = l.to;
        a.width = l.w;
        a.t -= len;
      }
      a.rig.visible = true;
      a.rig.position.set(x, 0, z);
      const heading = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(heading - a.rig.rotation.y), Math.cos(heading - a.rig.rotation.y));
      a.rig.rotation.y += diff * Math.min(1, dt * 6);
      animateRig(a.rig, blocked ? 0 : a.speed, time, dt);
    }
  };
}
