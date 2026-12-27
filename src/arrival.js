// Opening cinematics: land at the airport, roll into the station, or ride in by bus.
import * as THREE from 'three';
import { spawn } from './assets.js';
import { animateRig } from './vehicles.js';

const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const UP = new THREE.Vector3(0, 1, 0);

function plane(scene, city, camera) {
  const { a, b } = city.runway;
  const dir = b.clone().sub(a).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const craft = spawn('plane');
  craft.rotation.order = 'YXZ';
  craft.rotation.y = Math.atan2(dir.x, dir.z);
  scene.add(craft);
  const at = (d, h = 0, s = 0) => a.clone().addScaledVector(dir, d).addScaledVector(side, s).addScaledVector(UP, h);
  const T = 11, ROLL = 7;
  return {
    duration: T + ROLL,
    start: at(-500),
    object: craft,
    sound: 'jet',
    captions: [[0, 'Cabin crew, prepare for landing'], [5, 'Below you: Dumas Road, and the city of diamonds'], [11, 'Touchdown at Surat'], [15.5, 'કેમ છો? Welcome to Surat']],
    update(t, dt) {
      let pos, pitch = 0;
      if (t < T) {
        const k = t / T;
        pos = at(-1400 + 1600 * k, 210 * (1 - k) ** 1.5);
        pitch = -0.05 * clamp01((t - 8) / 2.5);
      } else {
        const k = clamp01((t - T) / ROLL);
        pos = at(200 + 560 * (2 * k - k * k));
        pitch = -0.05 * (1 - clamp01(k * 4));
      }
      craft.position.copy(pos);
      craft.rotation.x = pitch;
      animateRig(craft, t < T ? 0 : (1 - (t - T) / ROLL) * 40, t, dt);
      if (t < 7.5) camera.position.copy(pos).addScaledVector(side, 36 - t * 2.5).addScaledVector(dir, -40 + t * 3).add(new THREE.Vector3(0, 13, 0));
      else if (t < 13.5) camera.position.copy(at(110, 4 + (t - 7.5) * 0.5, 34));
      else camera.position.copy(pos).addScaledVector(side, 28).addScaledVector(dir, 36 - (t - 13.5) * 6).add(new THREE.Vector3(0, 9, 0));
      camera.lookAt(pos.x, pos.y + 4, pos.z);
      return pos;
    },
  };
}

function train(scene, city, camera) {
  const { centre, dir, side } = city.station;
  const rot = Math.atan2(dir.x, dir.z);
  const cars = [spawn('loco')];
  for (let i = 0; i < 6; i++) cars.push(spawn('coach'));
  const offsets = cars.map((_, i) => (i ? 12.6 + (i - 1) * 13.6 : 0));
  cars.forEach((c) => { c.rotation.y = rot; scene.add(c); });
  const at = (d, s = 0, h = 0) => centre.clone().addScaledVector(dir, d).addScaledVector(side, s).addScaledVector(UP, h);
  const T = 13;
  return {
    duration: T + 2.5,
    start: centre,
    objects: cars,
    sound: 'rail',
    captions: [[0, 'Passengers, next station: Surat'], [5, 'Slowing past the textile godowns'], [10.5, 'Surat Junction. Mind the gap'], [13, 'કેમ છો? Welcome to Surat']],
    update(t) {
      const head = 40 - 380 * (1 - clamp01(t / T)) ** 2;
      cars.forEach((c, i) => c.position.copy(at(head - offsets[i])));
      if (t < 6) camera.position.copy(at(head + 30 - t * 2, -24 + t, 18 - t));
      else camera.position.copy(at(46, -11, 4.6));
      camera.lookAt(at(head - 10, 0, 2.6));
      return at(head);
    },
  };
}

function bus(scene, city, camera) {
  const stop = city.places.find((p) => p.id === 'bus');
  const from = city.router.nearest(stop.pos.x + 650, stop.pos.z - 300);
  const path = city.router.path(from, stop.node);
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
  const T = 13, travel = Math.min(total, 280), begin = total - travel;
  let camDir = null;
  return {
    duration: T + 2,
    start: along(begin),
    object: coach,
    sound: 'engine',
    captions: [[0, 'ST bus, window seat'], [5, 'Smell that? Somebody is steaming locho'], [11, 'Surat Central Bus Station'], [13, 'કેમ છો? Welcome to Surat']],
    update(t, dt) {
      const k = clamp01(t / T);
      const d = begin + travel * (0.4 * k + 0.6 * smooth(k));
      const pos = along(d);
      const heading = along(Math.min(total, d + 9)).sub(along(Math.max(0, d - 9))).normalize();
      coach.position.copy(pos);
      coach.rotation.y = Math.atan2(heading.x, heading.z);
      animateRig(coach, (travel / T) * (1 - k * k), t, dt);
      camDir = camDir ? camDir.lerp(heading, Math.min(1, dt * 1.5)).normalize() : heading.clone();
      const off = camDir.clone().applyAxisAngle(UP, Math.PI - (t < 6 ? 0.25 : 0.25 + (t - 6) * 0.08)).multiplyScalar(17);
      camera.position.copy(pos).add(off).add(new THREE.Vector3(0, 10, 0));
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
