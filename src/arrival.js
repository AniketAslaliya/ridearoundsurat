// Opening cinematics: land at the airport, roll into the station, or ride in by bus.
import * as THREE from 'three';
import { spawn } from './assets.js';
import { animateRig } from './vehicles.js';
import { findPath, nearestNode } from './world.js';

const ease = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const UP = new THREE.Vector3(0, 1, 0);

function plane(scene, world, camera) {
  const { a, b } = world.runway;
  const dir = b.clone().sub(a).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const craft = spawn('plane');
  craft.rotation.order = 'YXZ';
  craft.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(craft);
  const at = (d, h = 0, s = 0) => a.clone().addScaledVector(dir, d).addScaledVector(side, s).addScaledVector(UP, h);
  const T = 10, ROLL = 7;
  return {
    duration: T + ROLL,
    sound: 'jet',
    captions: [[0, 'Cabin crew, prepare for landing'], [5, 'Below you: the Tapi, and the city of diamonds'], [10, 'Touchdown at Surat'], [14.5, 'કેમ છો? Welcome to Surat']],
    update(t, dt) {
      let pos, pitch = 0;
      if (t < T) {
        const k = t / T;
        pos = at(-1100 + 1220 * k, 190 * (1 - k) ** 1.5);
        pitch = -0.05 * clamp01((t - 7) / 2.5);
      } else {
        const k = clamp01((t - T) / ROLL);
        pos = at(120 + 420 * (2 * k - k * k));
        pitch = -0.05 * (1 - clamp01(k * 4));
      }
      craft.position.copy(pos);
      craft.rotation.x = pitch;
      animateRig(craft, t < T ? 0 : (1 - (t - T) / ROLL) * 40, t, dt);
      if (t < 6.5) camera.position.copy(pos).addScaledVector(side, 34 - t * 3).addScaledVector(dir, -38 + t * 4).add(new THREE.Vector3(0, 12, 0));
      else if (t < 12.5) camera.position.copy(at(40, 4 + (t - 6.5) * 0.5, 30));
      else camera.position.copy(pos).addScaledVector(side, 26).addScaledVector(dir, 34 - (t - 12.5) * 6).add(new THREE.Vector3(0, 9, 0));
      camera.lookAt(pos.x, pos.y + 4, pos.z);
      return pos;
    },
  };
}

function train(scene, world, camera) {
  const { centre, dir, side } = world.station;
  const rot = Math.atan2(dir.x, dir.z);
  const cars = [spawn('loco')];
  for (let i = 0; i < 5; i++) cars.push(spawn('coach'));
  const offsets = cars.map((_, i) => (i ? 12.6 + (i - 1) * 13.6 : 0));
  cars.forEach((c) => { c.rotation.y = rot; scene.add(c); });
  // the loco model faces +Z, so it leads when driving along `dir`
  const at = (d, s = 0, h = 0) => centre.clone().addScaledVector(dir, d).addScaledVector(side, s).addScaledVector(UP, h);
  const T = 13;
  return {
    duration: T + 2.5,
    sound: 'rail',
    captions: [[0, 'Passengers, next station: Surat'], [5, 'Slowing past the textile godowns'], [10.5, 'Surat Junction. Mind the gap'], [13, 'કેમ છો? Welcome to Surat']],
    update(t) {
      const head = 40 - 380 * (1 - clamp01(t / T)) ** 2;
      cars.forEach((c, i) => c.position.copy(at(head - offsets[i])));
      if (t < 5.5) camera.position.copy(at(head + 26 - t * 2, -20 + t, 13 - t));
      else camera.position.copy(at(46, -11, 4.6));
      const look = at(head - 10, 0, 2.6);
      camera.lookAt(look);
      return at(head);
    },
  };
}

function bus(scene, world, camera) {
  const stop = world.places.find((p) => p.id === 'bus');
  const from = nearestNode(stop.pos.x + 450, stop.pos.z - 250);
  const path = findPath(from, stop.node);
  const pts = (path.length > 1 ? path : [stop.pos, stop.pos]).map((n) => new THREE.Vector3(n.x, 0, n.z));
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = lengths.at(-1) || 1;
  const along = (d) => {
    let i = 1;
    while (i < pts.length - 1 && lengths[i] < d) i++;
    return pts[i - 1].clone().lerp(pts[i], clamp01((d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)));
  };
  const coach = spawn('bus');
  scene.add(coach);
  const T = 13, travel = Math.min(total, 260), start = total - travel;
  let camDir = null;
  return {
    duration: T + 2,
    sound: 'engine',
    captions: [[0, 'ST bus, window seat'], [5, 'Smell that? Somebody is steaming locho'], [11, 'Surat Central Bus Station'], [13, 'કેમ છો? Welcome to Surat']],
    update(t, dt) {
      const k = clamp01(t / T);
      const d = start + travel * (0.4 * k + 0.6 * smooth(k));
      const pos = along(d);
      const ahead = along(Math.min(total, d + 7)), behind = along(Math.max(0, d - 7));
      const heading = ahead.sub(behind).normalize();
      coach.position.copy(pos);
      coach.rotation.y = Math.atan2(heading.x, heading.z);
      animateRig(coach, (travel / T) * (1 - k * k), t, dt);
      camDir = camDir ? camDir.lerp(heading, Math.min(1, dt * 1.5)).normalize() : heading.clone();
      const swing = t < 6 ? 0.5 : 0.5 + (t - 6) * 0.2;
      const off = camDir.clone().applyAxisAngle(UP, Math.PI - swing).multiplyScalar(20);
      camera.position.copy(pos).add(off).add(new THREE.Vector3(0, 9, 0));
      camera.lookAt(pos.x, 2, pos.z);
      return pos;
    },
  };
}

export const ARRIVALS = {
  plane: { make: plane, place: 'airport', label: 'By plane', gu: 'વિમાન', icon: '✈️' },
  train: { make: train, place: 'station', label: 'By train', gu: 'ટ્રેન', icon: '🚆' },
  bus: { make: bus, place: 'bus', label: 'By bus', gu: 'બસ', icon: '🚌' },
};
