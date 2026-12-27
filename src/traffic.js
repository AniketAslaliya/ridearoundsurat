// Autos, scooters, buses and people on the real streets around the rider.
import * as THREE from 'three';
import { makeRig, animateRig } from './vehicles.js';
import { spawn, bodyMat } from './assets.js';

// Paint variety: vertex colours multiplied by a tint, so the street is
// not thirty copies of the same scooter. Autos stay green-and-yellow-ish,
// buses keep their livery, people get clothing tints.
const TINTS = {
  scooter: [0xffffff, 0xffd9d9, 0xd9e6ff, 0xfff3c4, 0xd8f3dc, 0xf3e8ff, 0xffe5d4],
  car: [0xffffff, 0xe8e8ec, 0xffd9d9, 0xd9e6ff, 0xfff3c4, 0xd8f3dc],
  auto: [0xffffff, 0xf2ffe8, 0xfffbe8],
  bicycle: [0xffffff, 0xffd9d9, 0xd9e6ff, 0xd8f3dc],
  walker: [0xffffff, 0xffe8f0, 0xe8f4ff, 0xfff6d9, 0xe6ffe9, 0xf3e8ff],
};
function tintRig(rig, kind, i) {
  const palette = TINTS[kind];
  if (!palette) return;
  const mat = bodyMat.clone();
  mat.color.set(palette[i % palette.length]);
  rig.traverse((o) => { if (o.isMesh && o.material === bodyMat) o.material = mat; });
}

const NEAR = 45, FAR = 240;
const RADIUS = { bus: 3.2, car: 1.7, auto: 1.3, scooter: 0.9, bicycle: 0.8, walker: 0.5 };

export function createTraffic(scene, city, { count }) {
  const agents = [];
  const add = (kind, rig, speed) => {
    rig.visible = false;
    scene.add(rig);
    agents.push({ kind, rig, speed, walker: kind === 'walker', r: RADIUS[kind], from: null, to: null, t: 0, w: 8,
      knocked: 0, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), dodge: 0, side: 1, honked: 0 });
  };
  const kinds = ['scooter', 'scooter', 'auto', 'scooter', 'car', 'auto', 'scooter', 'bicycle', 'car', 'auto'];
  for (let i = 0; i < count; i++) {
    const kind = i % 16 === 15 ? 'bus' : kinds[i % kinds.length];
    const rig = kind === 'bus' ? spawn('bus') : makeRig(kind);
    tintRig(rig, kind, i * 3 + 1);
    add(kind, rig, kind === 'bicycle' ? 4 : kind === 'bus' ? 7 : 7 + (i % 6));
  }
  for (let i = 0; i < count; i++) {
    const rig = spawn(i % 2 ? 'man' : 'woman');
    tintRig(rig, 'walker', i * 5 + 2);
    add('walker', rig, 1.1 + (i % 4) * 0.2);
  }

  let candidates = [], refresh = 0;

  function respawn(a, px, pz) {
    for (let tries = 0; tries < 6; tries++) {
      const key = candidates[(Math.random() * candidates.length) | 0];
      const n = city.nodes.get(key);
      if (!n || !n.links.length || Math.hypot(n.x - px, n.z - pz) < NEAR) continue;
      const l = n.links[(Math.random() * n.links.length) | 0];
      if (a.kind === 'bus' && l.w < 8.5) continue;
      Object.assign(a, { from: key, to: l.to, w: l.w, oneway: l.oneway, lane: Math.random() < 0.5 ? -1 : 1, t: 0, knocked: 0, dodge: 0 });
      a.rig.rotation.set(0, Math.atan2(city.nodes.get(l.to)?.x - n.x || 0, city.nodes.get(l.to)?.z - n.z || 1), 0);
      return true;
    }
    a.from = null;
    a.rig.visible = false;
    return false;
  }

  function update(player, time, dt, onHonk) {
    const { x: px, z: pz } = player.pos;
    if ((refresh -= dt) <= 0) {
      refresh = 1.5;
      candidates = [];
      for (const [key, n] of city.nodes) if (Math.abs(n.x - px) < FAR * 0.7 && Math.abs(n.z - pz) < FAR * 0.7) candidates.push(key);
    }
    for (const a of agents) {
      const p = a.rig.position;
      if (a.knocked > 0) { // tumbling after a crash
        a.knocked -= dt;
        a.velocity.y -= 18 * dt;
        p.addScaledVector(a.velocity, dt);
        a.rig.rotation.x += a.spin.x * dt;
        a.rig.rotation.y += a.spin.y * dt;
        a.rig.rotation.z += a.spin.z * dt;
        if (p.y < 0) {
          p.y = 0;
          a.velocity.multiplyScalar(0.55);
          a.velocity.y = Math.abs(a.velocity.y) * 0.5;
          a.spin.multiplyScalar(0.6);
        }
        if (a.knocked <= 0) respawn(a, px, pz);
        continue;
      }
      let n = a.from && city.nodes.get(a.from), m = a.to && city.nodes.get(a.to);
      if (!n || !m || Math.hypot(p.x - px, p.z - pz) > FAR) {
        if (!candidates.length || !respawn(a, px, pz)) { a.rig.visible = false; continue; }
        n = city.nodes.get(a.from);
        m = city.nodes.get(a.to);
        if (!m) continue;
      }
      const len = Math.hypot(m.x - n.x, m.z - n.z) || 1;
      const dx = (m.x - n.x) / len, dz = (m.z - n.z) / len;
      // left-hand traffic; a one-way road has two lanes going the same way
      const lane = a.walker ? a.w / 2 + 1.1 : a.oneway ? (a.lane * a.w) / 4 : a.w / 4;
      const off = lane + a.dodge * a.side;
      const x = n.x + dx * a.t + dz * off, z = n.z + dz * a.t - dx * off;
      const near = Math.hypot(px - x, pz - z);
      let blocked = false;
      if (a.walker) { // people jump out of the way; they are never run over
        const danger = near < 4 && Math.abs(player.speed) > 2;
        if (danger && a.dodge < 0.1) {
          a.side = (px - x) * dz - (pz - z) * dx > 0 ? -1 : 1;
          onHonk?.('shout');
        }
        a.dodge += ((danger ? 2.6 : 0) - a.dodge) * Math.min(1, dt * (danger ? 9 : 1.5));
      } else {
        const ahead = (px - x) * dx + (pz - z) * dz;
        blocked = ahead > 0 && ahead < 8 && Math.abs((px - x) * dz - (pz - z) * dx) < 1.8;
        if (blocked && time - a.honked > 3 && Math.random() < dt) { a.honked = time; onHonk?.(a.kind); }
      }
      let waiting = false; // at a red light, or behind whoever is
      if (!a.walker) {
        waiting = city.redLight(x, z, dx, dz) || agents.some((o) => {
          if (o === a || o.walker || !o.rig.visible || o.knocked > 0) return false;
          const ox = o.rig.position.x - x, oz = o.rig.position.z - z;
          const front = ox * dx + oz * dz;
          return front > 0.3 && front < a.r + o.r + 1.5 && Math.abs(ox * dz - oz * dx) < 1.2
            && Math.sin(o.rig.rotation.y) * dx + Math.cos(o.rig.rotation.y) * dz > 0.7;
        });
      }
      if (!blocked && !waiting) a.t += a.speed * dt;
      if (a.t >= len) {
        const ahead = m.links.filter((l) => l.to !== a.from);
        const l = ahead.length ? ahead[(Math.random() * ahead.length) | 0] : m.links[0];
        if (!l) { a.from = null; continue; }
        a.from = a.to;
        a.to = l.to;
        a.w = l.w;
        a.oneway = l.oneway;
        a.t -= len;
      }
      a.rig.visible = true;
      p.set(x, a.walker && a.dodge > 0.3 && a.dodge < 2.3 ? Math.sin((a.dodge / 2.6) * Math.PI) * 0.6 : 0, z);
      const heading = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(heading - a.rig.rotation.y), Math.cos(heading - a.rig.rotation.y));
      a.rig.rotation.y += diff * Math.min(1, dt * 6);
      a.rig.rotation.x = a.rig.rotation.z = 0;
      animateRig(a.rig, blocked || waiting ? 0 : a.speed, time, dt);
    }
  }

  function hitTest(x, z, radius) {
    for (const a of agents) {
      if (a.walker || a.knocked > 0 || !a.rig.visible) continue;
      if (Math.hypot(a.rig.position.x - x, a.rig.position.z - z) < a.r + radius) return a;
    }
    return null;
  }

  function knock(a, dirX, dirZ, speed) {
    const heavy = a.kind === 'bus' ? 0.15 : a.kind === 'car' ? 0.5 : 1;
    a.knocked = 3.5;
    a.velocity.set(dirX * speed * 0.7 * heavy, 1 + speed * 0.2 * heavy, dirZ * speed * 0.7 * heavy);
    a.spin.set((Math.random() - 0.5) * 6 * heavy, (Math.random() - 0.5) * 8 * heavy, (Math.random() - 0.5) * 6 * heavy);
  }

  // Honk and the street answers: nearby riders peep back, walkers hop aside.
  function reactToHorn(x, z, onHonk) {
    let answered = 0;
    for (const a of agents) {
      if (!a.rig.visible || a.knocked > 0) continue;
      const d = Math.hypot(a.rig.position.x - x, a.rig.position.z - z);
      if (d > 20) continue;
      if (a.walker) {
        if (d < 9 && a.dodge < 0.1) { a.side = Math.random() < 0.5 ? -1 : 1; a.dodge = 1.4; }
      } else if (answered < 2 && Math.random() < 0.75) {
        answered++;
        setTimeout(() => onHonk?.(a.kind), 180 + answered * 260 + Math.random() * 200);
      }
    }
  }

  return { update, hitTest, knock, reactToHorn };
}
