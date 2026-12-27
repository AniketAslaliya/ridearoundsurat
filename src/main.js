import * as THREE from 'three';
import './style.css';
import { loadModels, glowUniform } from './assets.js';
import { buildWorld, nearestNode, findPath, cellAt, nodes, WATER, SOLID } from './world.js';
import { MODES, makeRig, animateRig, drive } from './vehicles.js';
import { createTraffic } from './traffic.js';
import { ARRIVALS } from './arrival.js';
import { startAudio, setMuted, updateAudio, horn, chime, trainHorn } from './audio.js';
import { $, TIMES, state, initStartScreen, markVisited, showPanel, renderPlaces, initMinimap, drawMinimap, createInput } from './ui.js';

const canvas = $('c');
const touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.25 : 1.75));
renderer.shadowMap.enabled = !touch;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 4000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x776655, 1.2);
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 500 });
sun.shadow.bias = -0.0008;
scene.add(hemi, sun, sun.target);
scene.fog = new THREE.Fog(0xffffff, 150, 850);
scene.background = new THREE.Color();

const SKY = {
  morning: { sky: 0xf6cfae, sun: 0xffd9a8, power: 1.9, hemi: 1.25, glow: 0.12, dir: [200, 120, 80] },
  noon: { sky: 0x9ed4ee, sun: 0xfff6e6, power: 2.3, hemi: 1.45, glow: 0.05, dir: [60, 230, 90] },
  sunset: { sky: 0xe8857a, sun: 0xff8f52, power: 1.8, hemi: 1.0, glow: 0.45, dir: [-220, 70, 60] },
  night: { sky: 0x141638, sun: 0x8ea2ff, power: 0.45, hemi: 0.45, glow: 1.25, dir: [-90, 180, -100] },
};
let sunOffset = new THREE.Vector3();
function applyTime(name) {
  const s = SKY[name];
  scene.background.set(s.sky);
  scene.fog.color.set(s.sky);
  sun.color.set(s.sun);
  sun.intensity = s.power;
  hemi.intensity = s.hemi;
  hemi.color.set(name === 'night' ? 0x8090d0 : 0xffffff);
  glowUniform.value = s.glow;
  sunOffset.set(...s.dir);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 75 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
applyTime(state.time);

// ------------------------------------------------------------- state
let world, traffic, input, cinematic = null, running = false;
const player = { mode: 'walk', pos: new THREE.Vector3(), heading: 0, speed: 0, lean: 0, rig: null };
let target = null, route = [], routeTimer = 0, nearby = null, boatDock = null, lastMode = 'scooter';
let toastTimer = 0;

const arrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.5, 1.5, 4).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffc629 }),
);
arrow.visible = false;
scene.add(arrow);

function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = 2.8;
}

function setMode(mode) {
  if (player.rig) scene.remove(player.rig);
  player.mode = mode;
  player.speed = 0;
  player.lean = 0;
  player.rig = makeRig(mode);
  player.rig.rotation.order = 'YXZ';
  scene.add(player.rig);
  player.rig.position.copy(player.pos);
  player.rig.rotation.y = player.heading;
  for (const b of $('switch').children) b.classList.toggle('on', b.dataset.mode === mode);
}

function chooseMode(mode) {
  if (!running || cinematic) return;
  if (player.mode === 'boat') return toast('Return the boat first (press E)');
  setMode(mode);
}

// Stand in front of a place, looking at it.
function moveTo(place, mode = player.mode) {
  const look = place.look;
  player.pos.set(place.pos.x, 0, place.pos.z);
  player.heading = Math.atan2(look.x - place.pos.x, look.z - place.pos.z);
  setMode(mode === 'boat' ? lastMode : mode);
  input.view.yaw = 0;
  input.view.pitch = 0.2;
  camera.position.set(place.pos.x - Math.sin(player.heading) * 14, 6, place.pos.z - Math.cos(player.heading) * 14);
}

const actions = {
  guide(p) { target = p; routeTimer = 0; toast(`Follow the yellow arrow to ${p.name}`); },
  jump(p) { target = null; route = []; moveTo(p); },
};

function interact() {
  if (player.mode === 'boat') {
    player.pos.copy(boatDock.pos);
    setMode(lastMode);
    return toast('Back on the bank');
  }
  if (!nearby) return;
  chime();
  markVisited(nearby);
  renderPlaces(world, actions);
  if (nearby.dock) {
    boatDock = nearby;
    lastMode = player.mode;
    player.pos.copy(nearby.water);
    setMode('boat');
    showPanel(nearby.name, nearby.gu, `${nearby.info} Press E to come back.`);
  } else {
    showPanel(nearby.food ? `${nearby.food}!` : nearby.name, nearby.gu, nearby.info);
  }
  if (state.visited.size === world.places.length) toast('🎉 Full Surat passport! તમે તો પાક્કા સુરતી!');
}

function endArrival() {
  const a = ARRIVALS[state.arrival];
  cinematic.update(cinematic.duration, 0.016);
  cinematic = null;
  $('cinema').hidden = true;
  $('hud').hidden = false;
  const place = world.places.find((p) => p.id === a.place);
  moveTo(place, state.mode);
  showPanel(place.name, place.gu, `${place.info} Pick a spot from Places, or just ride.`);
  chime();
}

function start() {
  startAudio();
  $('start').hidden = true;
  $('hud').hidden = true;
  $('cinema').hidden = false;
  running = true;
  cinematic = ARRIVALS[state.arrival].make(scene, world, camera);
  cinematic.t = 0;
  if (cinematic.sound === 'rail') trainHorn();
}

const keyActions = {
  KeyE: () => interact(),
  KeyH: () => horn(player.mode),
  KeyM: () => ($('places').hidden = !$('places').hidden),
  KeyT: () => { state.time = TIMES[(TIMES.indexOf(state.time) + 1) % TIMES.length]; applyTime(state.time); },
  Escape: () => { $('card').hidden = $('places').hidden = true; },
  Enter: () => cinematic && endArrival(),
  Digit1: () => chooseMode('walk'),
  Digit2: () => chooseMode('bicycle'),
  Digit3: () => chooseMode('scooter'),
  Digit4: () => chooseMode('auto'),
  Digit5: () => chooseMode('car'),
};

// ------------------------------------------------------------- frame
const clock = new THREE.Timer();
const camGoal = new THREE.Vector3(), lookAt = new THREE.Vector3();
let time = 0, hudTimer = 0;

function followCamera(dt, drivingInput) {
  const view = input.view, spec = MODES[player.mode];
  // swing back behind the vehicle once the player stops dragging
  view.dragged -= dt;
  if (view.dragged < 0 && Math.abs(player.speed) > 1 && (player.mode !== 'walk' || drivingInput.y > 0)) {
    view.yaw *= Math.exp(-2.5 * dt);
    if (player.mode === 'walk') view.yaw = 0;
  }
  const behind = player.mode === 'walk' ? view.yaw : player.heading + view.yaw;
  const dist = spec.cam * view.zoom;
  camGoal.set(
    player.pos.x - Math.sin(behind) * Math.cos(view.pitch) * dist,
    1.6 + Math.sin(view.pitch) * dist,
    player.pos.z - Math.cos(behind) * Math.cos(view.pitch) * dist,
  );
  // keep the camera out of buildings
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    const x = player.pos.x + (camGoal.x - player.pos.x) * k, z = player.pos.z + (camGoal.z - player.pos.z) * k;
    if (cellAt(x, z) === SOLID && camGoal.y < 14) { camGoal.y += (1 - k) * 14 + 4; break; }
  }
  camera.position.lerp(camGoal, 1 - Math.exp(-9 * dt));
  lookAt.set(player.pos.x, 1.8, player.pos.z);
  camera.lookAt(lookAt);
}

function updateHud(dt) {
  if ((toastTimer -= dt) < 0) $('toast').hidden = true;
  nearby = null;
  let closest = null, cd = Infinity;
  for (const p of world.places) {
    const d = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z);
    if (d < cd) { cd = d; closest = p; }
    if (d < p.radius && player.mode !== 'boat') nearby = p;
  }
  const prompt = $('prompt');
  prompt.hidden = !(nearby || player.mode === 'boat');
  if (!prompt.hidden) {
    const what = player.mode === 'boat' ? 'return the boat' : nearby.dock ? 'take a boat' : nearby.food ? `eat ${nearby.food.toLowerCase()}` : `see ${nearby.name}`;
    prompt.textContent = `${touch ? 'Tap' : 'Press E'} to ${what}`;
  }
  if (target && Math.hypot(target.pos.x - player.pos.x, target.pos.z - player.pos.z) < target.radius) {
    toast(`You reached ${target.name}`);
    target = null;
    route = [];
  }
  if (target && (routeTimer -= dt) <= 0) {
    routeTimer = 1.5;
    route = findPath(nearestNode(player.pos.x, player.pos.z), target.node);
  }
  if ((hudTimer -= dt) > 0) return;
  hudTimer = 0.1;
  let road = '';
  let rd = 30;
  for (const r of world.roads) {
    if (!r.n) continue;
    for (const [x, z] of r.p) {
      const d = Math.abs(x - player.pos.x) + Math.abs(z - player.pos.z);
      if (d < rd) { rd = d; road = r.n; }
    }
  }
  $('where').textContent = cd < 60 ? closest.name : road || (cellAt(player.pos.x, player.pos.z) === WATER ? 'On the Tapi' : 'Surat');
  $('where-gu').textContent = cd < 60 ? closest.gu : 'સુરત';
  $('speed').textContent = `${Math.round(Math.abs(player.speed) * 3.6)} km/h`;
  drawMinimap(world, player, route, target);
}

function frame() {
  clock.update();
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;
  let focus = player.pos;
  if (cinematic) {
    cinematic.t += dt;
    focus = cinematic.update(cinematic.t, dt);
    const caption = cinematic.captions.filter(([at]) => at <= cinematic.t).at(-1)[1];
    if ($('caption').textContent !== caption) $('caption').textContent = caption;
    updateAudio(cinematic.sound, 14, dt);
    if (cinematic.t >= cinematic.duration) endArrival();
  } else if (running) {
    const i = input.read();
    drive(player, i, input.view.yaw, dt);
    player.rig.position.copy(player.pos);
    player.rig.rotation.y = player.heading;
    player.rig.rotation.z = player.mode === 'scooter' || player.mode === 'bicycle' ? -player.lean * 0.3 : 0;
    if (player.mode === 'boat') player.rig.position.y = Math.sin(time * 2) * 0.08;
    animateRig(player.rig, player.speed, time, dt);
    followCamera(dt, i);
    updateAudio(player.mode, player.speed, dt);
    traffic(player, time, dt);
    updateHud(dt);
    arrow.visible = route.length > 1;
    if (arrow.visible) {
      let k = 0, best = Infinity;
      route.forEach((n, j) => { const d = Math.hypot(n.x - player.pos.x, n.z - player.pos.z); if (d < best) { best = d; k = j; } });
      const next = route[Math.min(route.length - 1, k + 2)];
      arrow.position.set(player.pos.x, 4.2 + Math.sin(time * 4) * 0.2, player.pos.z);
      arrow.rotation.y = Math.atan2(next.x - player.pos.x, next.z - player.pos.z);
    }
  } else {
    // slow flight over the old city behind the start screen
    const c = world.places.find((p) => p.id === 'castle').pos;
    camera.position.set(c.x + Math.sin(time * 0.05) * 240, 95, c.z + Math.cos(time * 0.05) * 240);
    camera.lookAt(c.x, 0, c.z);
    focus = c;
  }

  const range = 700 + Math.max(0, camera.position.y) * 2;
  for (const chunk of world.chunks) chunk.group.visible = Math.hypot(chunk.x - camera.position.x, chunk.z - camera.position.z) < range;
  scene.fog.far = 750 + camera.position.y * 4;
  sun.position.copy(focus).add(sunOffset);
  sun.target.position.copy(focus);
  world.waterTex.offset.x = (time * 0.01) % 1;
  renderer.render(scene, camera);
}

// ------------------------------------------------------------- boot
async function boot() {
  const progress = (t) => ($('loading').textContent = t);
  progress('Loading models…');
  await loadModels((f) => progress(`Loading models… ${Math.round(f * 100)}%`));
  progress('Laying out the streets of Surat…');
  await new Promise((r) => setTimeout(r, 30));
  world = await buildWorld(scene);
  traffic = createTraffic(scene);
  initMinimap(world);
  input = createInput(canvas, { key: (code) => running && keyActions[code]?.() });
  renderPlaces(world, actions);

  for (const [mode, m] of Object.entries(MODES)) {
    if (mode === 'boat') continue;
    const b = document.createElement('button');
    b.textContent = m.icon;
    b.title = m.label;
    b.dataset.mode = mode;
    b.onclick = () => { chooseMode(mode); b.blur(); };
    $('switch').append(b);
  }
  $('skip').onclick = () => cinematic && endArrival();
  $('prompt').onclick = () => interact();
  $('card-close').onclick = () => ($('card').hidden = true);
  $('btn-places').onclick = (e) => { $('places').hidden = !$('places').hidden; e.currentTarget.blur(); };
  $('btn-time').onclick = (e) => { keyActions.KeyT(); e.currentTarget.blur(); };
  $('btn-horn').onclick = (e) => { horn(player.mode); e.currentTarget.blur(); };
  $('btn-sound').onclick = (e) => {
    state.muted = !state.muted;
    setMuted(state.muted);
    e.currentTarget.textContent = state.muted ? '🔇' : '🔊';
    e.currentTarget.blur();
  };

  initStartScreen(start, applyTime);
  $('loading').hidden = true;
  $('go').disabled = false;
  renderer.setAnimationLoop(frame);

  if (import.meta.env.DEV) {
    window.surat = { findPath, world, player, state, scene, camera, start, endArrival, actions, renderer, get cinematic() { return cinematic; } };
  }
}

boot().catch((e) => {
  console.error(e);
  $('loading').textContent = `Could not load: ${e.message}`;
});
