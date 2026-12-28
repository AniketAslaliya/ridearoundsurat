import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './style.css';
import { loadModels, glowUniform } from './assets.js';
import { loadCity, WATER, SOLID, ROAD } from './city.js';
import { createSky } from './sky.js';
import { createAtmosphere } from './atmosphere.js';
import { createMonsoon } from './monsoon.js';
import { MODES, makeRig, animateRig, drive, setLights } from './vehicles.js';
import { createTraffic } from './traffic.js';
import { createEffects } from './effects.js';
import { createGame } from './game.js';
import { announce, unlockVoice, hush, speakSurti } from './announce.js';
import { ARRIVALS } from './arrival.js';
import { startAudio, setMuted, updateAudio, horn, shout, chime, trainHorn, crashSound, sparkle } from './audio.js';
import { createDiamonds, wallet } from './diamonds.js';
import { createShop } from './shop.js';
import { createPassport } from './passport.js';
import { createActivities, readChallenge, ROUTES } from './activities.js';
import { createSkyKites, createKiteFight } from './kites.js';
import { createCutting } from './cutting.js';
import { startTracking, track } from './track.js';
import { createLeaderboard } from './leaderboard.js';
import { initOnboarding, greeting } from './onboarding.js';
import { initSupport } from './support.js';
import { startPresence, makeShareCard, share } from './social.js';
import { $, TIMES, state, markVisited, showPanel, renderPlaces, createMinimap, createInput } from './ui.js';

const canvas = $('c');
const touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.25 : 1.5));
renderer.shadowMap.enabled = !touch;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 30000);
const sky = createSky(renderer, scene);

// glow around lamps and lit windows after dark (desktop only)
let composer = null, useBloom = false;
if (!touch) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.82));
  composer.addPass(new OutputPass());
}
const render = () => (useBloom ? composer.render() : renderer.render(scene, camera));

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 74 : 62;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ------------------------------------------------------------- state
const RANGE = touch ? 520 : 850;
let city, traffic, effects, game, input, drawMinimap, askCoffee;
let cinematic = null, running = false, starting = false;
const player = { mode: 'walk', pos: new THREE.Vector3(), heading: 0, speed: 0, lean: 0, skid: false, rig: null };
let target = null, route = [], routeTimer = 0, nearby = null, boatDock = null, lastMode = 'scooter';
let toastTimer = 0, cooldown = 0, slow = 0, thrown = null, nearMissCool = 0, exhaustTimer = 0, nearChain = 0, nearChainTimer = 0;
let gems, shop, leaders, parked = null, boostTime = 0;
let passport, activities, skyKites, kiteFight, cutting, challenge = null;
let atmosphere = null, lampGlow = 0, monsoon = null;

const TIME_LABEL = {
  morning: '🌅 Savaar · morning in Surat',
  noon: '☀️ Bapor · noon in Surat',
  sunset: '🌇 Saanj · sunset over the Tapi',
  night: '🌙 Raat · Surat after dark',
};

function applyTime(name) {
  state.time = name;
  sky.set(name); // blends over a few seconds; frame() follows the glow
  atmosphere?.setTime(name);
  $('btn-time').textContent = TIME_LABEL[name].split(' ')[0];
  if (running) toast(TIME_LABEL[name]);
}

function toggleUttarayan() {
  if (!skyKites) return;
  const on = !skyKites.festival;
  skyKites.setFestival(on);
  $('uttarayan-banner').hidden = !on;
  $('btn-kite').classList.toggle('active', on);
  if (on) { applyTime('sunset'); if (input) { input.view.pitch = -0.04; input.view.dragged = 9; } toast('🪁 Uttarayan mode! Kai Po Che, Surat! Tap ⚔️ for a kite fight, 📸 for the shot'); }
  else toast('🪁 Uttarayan over — kites back to normal');
}
function toggleRain() {
  if (!monsoon) return;
  const on = !monsoon.on;
  monsoon.set(on);
  sky.setRain(on);
  city?.setWet(on);
  $('btn-rain').textContent = on ? '⛈️' : '🌧️';
  if (running) toast(on ? '🌧️ Chomasu! Monsoon over Surat — dheeme chalavjo' : '☀️ Varsad bandh — rain over, roads still shining');
}

function followGlow(dt) {
  const glow = sky.update(dt);
  if (Math.abs(glow - lampGlow) < 0.002) return;
  lampGlow = glow;
  glowUniform.value = glow;
  city?.setNight(glow * 1.1);
  useBloom = Boolean(composer) && glow > 0.3 && qualityTier === 0;
}

const arrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.28, 0.9, 4).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffc629, fog: false, transparent: true, opacity: 0.85 }),
);
arrow.visible = false;
scene.add(arrow);

// ----- first-ride hints: one small chip at a time, first 60 seconds only
const HINTS = [
  () => touch ? '🕹️ Drag the joystick to ride' : '⌨️ WASD / arrows to ride · Shift to boost',
  () => '🟡 Follow the yellow arrow to your mission',
  () => touch ? '📣 Tap the horn — Surat answers back' : '📣 Press H to honk — Surat answers back',
  () => '📍 Ride into a place to stamp it in your passport',
];
let hintStep = -1, hintTimer = 0, hintStart = null, horned = false;
function showHint(step) {
  hintStep = step; hintTimer = 0;
  $('hint').hidden = step < 0 || step >= HINTS.length;
  if (!$('hint').hidden) $('hint-text').textContent = HINTS[step]();
  if (step >= HINTS.length) { try { localStorage.setItem('surat-hints', 'done'); } catch { /* private */ } }
}
function startHints() {
  try { if (localStorage.getItem('surat-hints')) return; } catch { /* private */ }
  hintStart = { x: player.pos.x, z: player.pos.z };
  showHint(0);
}
function updateHints(dt) {
  if (hintStep < 0 || hintStep >= HINTS.length) return;
  hintTimer += dt;
  const moved = hintStart && Math.hypot(player.pos.x - hintStart.x, player.pos.z - hintStart.z) > 25;
  const done = [moved, hintTimer > 9, horned, state.visited.size > 0][hintStep];
  if (done || hintTimer > 14) showHint(hintStep + 1);
}

// ----- off-screen mission pointer: edge chip with arrow + distance
const edgeVec = new THREE.Vector3();
function updateEdge() {
  const el = $('edge');
  if (!target || !running || cinematic) { el.hidden = true; return; }
  edgeVec.set(target.pos.x, 3, target.pos.z).project(camera);
  const behind = edgeVec.z > 1;
  let x = edgeVec.x, y = edgeVec.y;
  if (behind) { x = -x; y = -1; }
  if (!behind && Math.abs(x) < 0.9 && Math.abs(y) < 0.85) { el.hidden = true; return; }
  el.hidden = false; // measure before clamping so the chip never leaves the screen
  const limX = Math.max(0.2, 1 - (el.offsetWidth / 2 + 6) / (innerWidth / 2));
  const limY = Math.max(0.2, 1 - (el.offsetHeight / 2 + 6) / (innerHeight / 2));
  const cx = Math.max(-limX, Math.min(limX, x)), cy = Math.max(-limY, Math.min(limY, y));
  el.style.left = `${(cx * 0.5 + 0.5) * 100}%`;
  el.style.top = `${(0.5 - cy * 0.5) * 100}%`;
  el.querySelector('i').style.transform = `rotate(${Math.atan2(-(y - cy) || -y, (x - cx) || x)}rad)`;
  const d = Math.hypot(target.pos.x - player.pos.x, target.pos.z - player.pos.z);
  el.querySelector('span').textContent = `${target.name} · ${d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`}`;
}

function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = 2.8;
}

// The city talking to itself, the way Surat does.
const SURTI_LINES = [
  'કેમ છો? Kem cho, rider!',
  'લોચો ખાધો? Have you eaten locho yet?',
  'ચા પીશો? Cutting chai at the next cart.',
  'કાયપો છે! Uttarayan is coming.',
  'હીરા બજાર — mind the diamond lanes.',
  'સુરતી જમણવાર — nobody leaves Surat hungry.',
  'તાપી કિનારે સાંજ — evenings belong to the river.',
  'કાપડ માર્કેટ — sarees at factory rate!',
  'ધીમે ધીમે — slowly slowly, the city is not running away.',
  'ઘારી ખાધી? Ghari season is the best season.',
];
let surtiTimer = 38, surtiIndex = 0;
function surtiChatter(dt) {
  if ((surtiTimer -= dt) > 0 || toastTimer > 0) return;
  surtiTimer = 55 + Math.random() * 40;
  toast(SURTI_LINES[surtiIndex % SURTI_LINES.length]);
  if (surtiIndex % 2 === 0) speakSurti(surtiIndex); // the city says it out loud, softly, now and then
  surtiIndex++;
}

function setMode(mode) {
  if (player.rig) scene.remove(player.rig);
  if (thrown) scene.remove(thrown.driver);
  thrown = null;
  player.mode = mode;
  player.speed = 0;
  player.lean = 0;
  player.skid = false;
  player.rig = makeRig(mode, true);
  player.rig.rotation.order = 'YXZ';
  player.rig.position.copy(player.pos);
  player.rig.rotation.y = player.heading;
  scene.add(player.rig);
  for (const b of $('switch').children) b.classList.toggle('on', b.dataset.mode === mode);
}

function chooseMode(mode) {
  if (!running || cinematic) return;
  if (player.mode === 'boat') return toast('Return the boat first (press E)');
  if (activities.racing) return toast('No changing rides in a challenge');
  setMode(mode);
}

// Get off and leave the vehicle where it is, or climb onto one nearby.
function mount() {
  if (cinematic || thrown || activities.racing) return;
  if (player.mode === 'boat') return toast('Press E to bring the boat back');
  if (player.mode !== 'walk') {
    if (Math.abs(player.speed) > 4) return toast('Slow down before getting off');
    if (parked) scene.remove(parked.rig);
    const rig = player.rig;
    const driver = rig.getObjectByName('driver');
    if (driver) rig.remove(driver);
    rig.rotation.z = 0;
    parked = { rig, mode: player.mode, x: player.pos.x, z: player.pos.z, heading: player.heading };
    player.rig = null; // keep the vehicle in the world
    for (const d of [1.6, -1.6, 0]) { // step off onto whichever side is clear
      const x = parked.x + Math.cos(player.heading) * d, z = parked.z - Math.sin(player.heading) * d;
      const c = city.cellAt(x, z);
      if (c === SOLID || c === WATER) continue;
      player.pos.set(x, 0, z);
      break;
    }
    setMode('walk');
    return toast('On foot. Press F next to any vehicle to ride it.');
  }
  const { x, z } = player.pos;
  if (parked && Math.hypot(parked.x - x, parked.z - z) < 4) {
    scene.remove(parked.rig);
    player.pos.set(parked.x, 0, parked.z);
    player.heading = parked.heading;
    const { mode } = parked;
    parked = null;
    return setMode(mode);
  }
  const other = city.obstaclesNear(x, z).find((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5);
  if (other) {
    other.hide();
    player.pos.set(other.x, 0, other.z);
    player.heading = other.rot;
    setMode(other.kind);
    return toast('Borrowed! Ride it like you stole... a very good deal.');
  }
  toast('No vehicle within reach. Press 1–5 to call one.');
}

function uTurn() {
  if (cinematic || thrown || player.mode === 'walk') return;
  player.heading += Math.PI;
  player.speed *= 0.25;
  input.view.yaw = 0;
}

// Stand in front of a place, looking at it.
function moveTo(place, mode = player.mode) {
  player.pos.set(place.pos.x, 0, place.pos.z);
  player.heading = Math.atan2(place.look.x - place.pos.x, place.look.z - place.pos.z);
  setMode(mode === 'boat' ? lastMode : mode);
  input.view.yaw = 0;
  input.view.pitch = 0.16;
  camera.position.set(place.pos.x - Math.sin(player.heading) * 12, 4, place.pos.z - Math.cos(player.heading) * 12);
}

function setTarget(place) {
  target = place;
  routeTimer = 0;
  if (!place) route = [];
}

const actions = {
  guide(p) {
    activities.stop();
    game.goTo(p, player);
    toast(`Follow the yellow arrow to ${p.name}`);
  },
  async jump(p) {
    activities.stop();
    $('fade').classList.add('on');
    await city.ready(p.pos.x, p.pos.z);
    moveTo(p);
    $('fade').classList.remove('on');
  },
};

function interact() {
  if (player.mode === 'boat') {
    player.pos.copy(boatDock.pos);
    setMode(lastMode);
    return toast('Back on the bank');
  }
  if (!nearby || activities.racing) return;
  chime();
  track('visit', nearby.name);
  markVisited(nearby);
  renderPlaces(city, actions);
  leaders.submit();
  if (nearby.shop || nearby.dish) {
    if (Math.abs(player.speed) > 6) return toast('Slow down to go inside');
    player.speed = 0;
    $('hud').hidden = true;
    return shop.enter(nearby);
  }
  if (nearby.dock) {
    boatDock = nearby;
    lastMode = player.mode;
    player.pos.copy(nearby.water);
    setMode('boat');
    showPanel(nearby.name, nearby.gu, `${nearby.info} Press E to come back.`);
  } else {
    showPanel(nearby.name, nearby.gu, nearby.info);
  }
  if (state.visited.size >= city.places.length) toast('🎉 Full Surat passport! તમે તો પાક્કા સુરતી!');
}

// ------------------------------------------------------------- crashes
function crash(speed, dirX, dirZ) {
  cooldown = 0.45;
  const point = { x: player.pos.x + dirX * MODES[player.mode].radius, z: player.pos.z + dirZ * MODES[player.mode].radius };
  effects.crash(point, speed);
  crashSound(speed);
  navigator.vibrate?.(Math.min(200, Math.round(speed * 8)));
  const points = game.hit(speed);
  activities.hit(speed);
  if (speed < 6) return;
  for (const id of ['flash', 'boom']) {
    $(id).classList.remove('go');
    void $(id).offsetWidth; // restart the animation
  }
  $('boom').innerHTML = `${speed > 17 ? 'ધડામ! BOOM!' : speed > 11 ? 'CRASH!' : 'Oops!'}<small>${Math.round(speed * 3.6)} km/h · +${points}</small>`;
  $('flash').classList.add('go');
  $('boom').classList.add('go');
  if (speed > 11) slow = 0.7;
  // two-wheeler riders tumble off (and always get back up)
  const driver = player.rig.getObjectByName('driver');
  if (speed > 13 && driver && !thrown && (player.mode === 'scooter' || player.mode === 'bicycle')) {
    scene.attach(driver);
    thrown = { driver, time: 2.4, v: new THREE.Vector3(dirX * speed * 0.35, 5.5, dirZ * speed * 0.35) };
    player.speed = 0;
  }
}

function collide() {
  if (cooldown > 0 || player.mode === 'walk' || player.mode === 'boat') return;
  const speed = Math.abs(player.speed);
  if (speed < 2.5) return;
  const way = Math.sign(player.speed);
  const dx = Math.sin(player.heading) * way, dz = Math.cos(player.heading) * way;
  const radius = MODES[player.mode].radius;
  const x = player.pos.x + dx * radius, z = player.pos.z + dz * radius;
  const car = traffic.hitTest(x, z, radius * 0.6);
  if (!car && speed > 11 && nearMissCool <= 0 && traffic.hitTest(player.pos.x, player.pos.z, radius + 1.1)) {
    nearMissCool = 4; nearChain = nearChainTimer > 0 ? nearChain + 1 : 1; nearChainTimer = 7;
    const pts = 25 * Math.min(nearChain, 4); game.bonus(pts); sparkle(nearChain > 1);
    toast(nearChain > 1 ? `😱 Near miss x${nearChain}! +${pts} — Surat no stuntman!` : '😱 Near miss! +25 — sambhal ke, bhai!');
  }
  if (car) {
    traffic.knock(car, dx, dz, speed);
    player.speed *= car.kind === 'bus' || car.kind === 'car' ? -0.2 : 0.35;
    return crash(speed + 2, dx, dz);
  }
  for (const o of city.obstaclesNear(x, z)) {
    if (Math.hypot(o.x - x, o.z - z) > o.r + radius * 0.5) continue;
    effects.wreck(o, dx, dz, speed);
    player.speed *= o.kind === 'car' ? -0.2 : 0.5;
    return crash(speed, dx, dz);
  }
}

// ------------------------------------------------------------- journey
async function start() {
  if (starting) return;
  starting = true;
  startAudio();
  unlockVoice();
  track('start', `${state.arrival} · ${state.mode} · ${state.vibe}`);
  const a = ARRIVALS[state.arrival];
  const place = city.places.find((p) => p.id === a.place);
  $('fade').classList.add('on');
  await city.ready(place.pos.x, place.pos.z);
  $('start').hidden = true;
  applyTime(state.time);
  running = true;
  $('cinema').hidden = false;
  cinematic = a.make(scene, city, camera);
  cinematic.t = 0;
  if (cinematic.sound === 'rail') trainHorn();
  chime();
  announce(state.arrival);
  $('fade').classList.remove('on');
}

function endArrival() {
  if (!cinematic) return;
  const a = ARRIVALS[state.arrival];
  cinematic.update(cinematic.duration, 0.016);
  cinematic = null;
  $('cinema').hidden = true;
  $('hud').hidden = false;
  const place = city.places.find((p) => p.id === a.place);
  moveTo(place, state.mode);
  game.start(state.vibe);
  if (challenge) { // came in through a friend's link
    $('announce').hidden = true; // keep the countdown readable
    activities.race(challenge.route, challenge);
    challenge = null;
    return chime();
  }
  showPanel(place.name, place.gu, `${greeting()} ${place.info} Your first mission is on its way.`);
  setTimeout(() => ($('card').hidden = true), 9000);
  startHints();
  chime();
}

async function shareRide() {
  render(); // the drawing buffer is only readable right after a render
  const card = makeShareCard(renderer.domElement, [
    state.name || 'A rider', `${game.score.toLocaleString('en-IN')} points`, `${wallet.found} diamonds`, `${state.visited.size}/${city.places.length} spots`, `${game.crashes} crashes`,
  ]);
  const result = await share(card, `I rode Surat 🛵 ${game.score.toLocaleString('en-IN')} points · ${state.visited.size}/${city.places.length} spots stamped · ${wallet.stamps.length} dishes tasted · ${game.crashes} crashes. Can you ride across Surat without crashing?`);
  if (result === 'downloaded+copied') toast('📸 Photo saved + caption copied — paste it anywhere!');
  else if (result === 'downloaded') toast('Photo saved. Post it and tag your Surti friends!');
}

// put a stuck rider back on the nearest road
function recover() {
  if (player.mode === 'boat') return interact();
  for (let d = 2; d < 200; d += 2) {
    for (let k = 0; k < 24; k++) {
      const x = player.pos.x + Math.cos((k / 24) * 6.283) * d, z = player.pos.z + Math.sin((k / 24) * 6.283) * d;
      if (city.cellAt(x, z) !== ROAD) continue;
      player.pos.set(x, 0, z);
      setMode(player.mode);
      game.damage = 0;
      return;
    }
  }
}

const keyActions = {
  KeyE: () => interact(),
  KeyH: () => { horned = true; horn(player.mode); traffic?.reactToHorn(player.pos.x, player.pos.z, (kind) => (kind === 'shout' ? shout() : horn(kind, 0.45))); },
  KeyM: () => ($('places').hidden = !$('places').hidden),
  KeyP: () => !cinematic && shareRide(),
  KeyN: () => !cinematic && skipMission(),
  KeyJ: () => !cinematic && openPlay(),
  KeyR: () => !cinematic && recover(),
  KeyT: () => applyTime(TIMES[(TIMES.indexOf(state.time) + 1) % TIMES.length]),
  KeyG: () => toggleRain(),
  KeyK: () => toggleUttarayan(),
  Escape: () => {
    if (!$('cutter').hidden) return cutting.close();
    kiteFight.leave();
    shop.leave();
    for (const id of ['card', 'places', 'support', 'connect', 'leaders', 'chat', 'play-menu', 'passport', 'result']) $(id).hidden = true;
  },
  Enter: () => cinematic && endArrival(),
  KeyF: () => mount(),
  KeyU: () => uTurn(),
  KeyL: () => !cinematic && leaders.show(),
  Digit1: () => chooseMode('walk'),
  Digit2: () => chooseMode('bicycle'),
  Digit3: () => chooseMode('scooter'),
  Digit4: () => chooseMode('auto'),
  Digit5: () => chooseMode('car'),
};

// ------------------------------------------------------------- things to do
function skipMission() {
  if (activities.busy) return activities.stop('Cancelled');
  game.skip(player);
}

function openPlay() {
  $('skykites-state').textContent = skyKites.group.visible ? 'On · tap to clear the sky' : 'Off · tap for Uttarayan';
  $('play-menu').hidden = false;
}

function flyKite() {
  if (activities.racing) activities.stop();
  $('play-menu').hidden = true;
  $('hud').hidden = true;
  kiteFight.enter();
}

// ------------------------------------------------------------- frame
// Performance tiers for weak phones: 0 full, 1 balanced, 2 saver.
// Frame cost moves the tier with hysteresis; each tier scales pixel
// ratio, shadow map, bloom and particle counts together.
let qualityTimer = 0, frameCost = 16, tierHold = 0;
const maxRatio = Math.min(devicePixelRatio, touch ? 1.25 : 1.5);
let qualityTier = touch && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) ? 1 : 0;
function applyTier() {
  renderer.setPixelRatio([maxRatio, Math.min(maxRatio, 1), 0.75][qualityTier]);
  resize();
  sky.setQuality(qualityTier);
  atmosphere?.setQuality(qualityTier);
  monsoon?.setQuality(qualityTier);
  if (qualityTier > 0) useBloom = false;
}
function adaptQuality(dt) {
  frameCost = frameCost * 0.95 + dt * 1000 * 0.05;
  tierHold -= dt;
  if ((qualityTimer -= dt) > 0) return;
  qualityTimer = 0.5;
  if (tierHold > 0) return;
  if (frameCost > 30 && qualityTier < 2) { qualityTier++; tierHold = 6; applyTier(); }
  else if (frameCost < 12.5 && qualityTier > 0) { qualityTier--; tierHold = 10; applyTier(); }
}

const clock = new THREE.Timer();
const camGoal = new THREE.Vector3();
const camLook = new THREE.Vector3();
let time = 0, hudTimer = 0;

function followCamera(dt, drivingInput) {
  const view = input.view, spec = MODES[player.mode];
  view.dragged -= dt;
  if (view.dragged < 0 && Math.abs(player.speed) > 1 && (player.mode !== 'walk' || drivingInput.y > 0)) {
    view.yaw = player.mode === 'walk' ? 0 : view.yaw * Math.exp(-2.5 * dt);
  }
  const behind = player.mode === 'walk' ? view.yaw : player.heading + view.yaw;
  const dist = (spec.cam * view.zoom + Math.abs(player.speed) * 0.08) * (camera.aspect < 0.8 ? 1.45 : camera.aspect < 1.1 ? 1.2 : 1); // portrait phones need to see more street
  const focus = thrown ? thrown.driver.position : player.pos;
  camGoal.set(
    focus.x - Math.sin(behind) * Math.cos(view.pitch) * dist,
    1.7 + Math.sin(view.pitch) * dist,
    focus.z - Math.cos(behind) * Math.cos(view.pitch) * dist,
  );
  // rise above walls rather than pass through them
  for (let i = 2; i <= 8; i++) {
    const k = i / 8;
    if (city.cellAt(focus.x + (camGoal.x - focus.x) * k, focus.z + (camGoal.z - focus.z) * k) === SOLID && camGoal.y < 16) {
      camGoal.y = Math.min(20, camGoal.y + (1 - k) * 16 + 5);
      break;
    }
  }
  camera.position.lerp(camGoal, 1 - Math.exp(-8 * dt));
  // gaze leads into the turn and ahead at speed, so corners read early
  const lead = Math.min(6, Math.abs(player.speed) * 0.22);
  const lx = focus.x + Math.sin(player.heading) * lead - Math.cos(player.heading) * (player.lean || 0) * 2.2;
  const lz = focus.z + Math.cos(player.heading) * lead + Math.sin(player.heading) * (player.lean || 0) * 2.2;
  camLook.x += (lx - camLook.x) * Math.min(1, dt * 10);
  camLook.z += (lz - camLook.z) * Math.min(1, dt * 10);
  camera.lookAt(camLook.x, 1.7, camLook.z);
  const fov = (camera.aspect < 0.8 ? 74 : 62) + Math.min(16, Math.max(0, Math.abs(player.speed) - 12) * 0.7);
  if (Math.abs(camera.fov - fov) > 0.1) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
}

function updateHud(dt) {
  if ((toastTimer -= dt) < 0) $('toast').hidden = true;
  nearby = null;
  let closest = null, cd = Infinity;
  for (const p of city.places) {
    const d = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z);
    if (d < cd) { cd = d; closest = p; }
    if (d < p.radius && player.mode !== 'boat') nearby = p;
  }
  const prompt = $('prompt');
  prompt.hidden = !(nearby || player.mode === 'boat');
  if (!prompt.hidden) {
    const what = player.mode === 'boat' ? 'return the boat' : nearby.dock ? 'take a boat' : nearby.dish ? `eat at ${nearby.name}` : nearby.shop ? `go into ${nearby.name}` : `see ${nearby.name}`;
    prompt.textContent = `${touch ? 'Tap' : 'Press E'} to ${what}`;
  }
  if (target && (routeTimer -= dt) <= 0) {
    routeTimer = 2;
    route = city.router.path(city.router.nearest(player.pos.x, player.pos.z), target.node);
    route.push({ x: target.pos.x, z: target.pos.z });
  }
  if ((hudTimer -= dt) > 0) return;
  hudTimer = 0.25;
  // real street name under the wheels, else the neighbourhood
  let road = '', rd = 18;
  for (const tile of city.loaded.values()) {
    if (Math.abs(tile.x - player.pos.x) > 400 || Math.abs(tile.z - player.pos.z) > 400) continue;
    for (const r of tile.roads) {
      if (r.name < 0) continue;
      for (let i = 1; i < r.pts.length; i++) {
        const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i];
        const dx = bx - ax, dz = bz - az;
        const t = Math.max(0, Math.min(1, ((player.pos.x - ax) * dx + (player.pos.z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(player.pos.x - ax - dx * t, player.pos.z - az - dz * t);
        if (d < rd) { rd = d; road = city.names[r.name]; }
      }
    }
  }
  let area = 'Surat', ad = 2200;
  for (const [name, x, z] of city.areas) {
    const d = Math.hypot(x - player.pos.x, z - player.pos.z);
    if (d < ad) { ad = d; area = name; }
  }
  const atPlace = cd < 70;
  $('where').textContent = atPlace ? closest.name : road || (city.cellAt(player.pos.x, player.pos.z) === WATER ? 'On the Tapi' : area);
  $('where-gu').textContent = atPlace ? closest.gu : area === 'Surat' ? 'સુરત' : area;
  $('speed').textContent = Math.round(Math.abs(player.speed) * 3.6);
  $('speedo').style.setProperty('--sp', Math.min(1, Math.abs(player.speed) / 33).toFixed(3));
  document.body.classList.toggle('riding-fast', Math.abs(player.speed) > 14);
  drawMinimap(player, route, target, gems.near);
}

function ride(dt, realDt) {
  const i = thrown || activities.frozen ? { x: 0, y: 0, boost: false, brake: true } : input.read();
  cooldown -= realDt; nearMissCool -= realDt; nearChainTimer -= realDt; if (nearChainTimer <= 0) nearChain = 0;
  const before = Math.sign(player.speed || 1);
  boostTime = Math.max(0, boostTime - realDt);
  player.power = (boostTime > 0 ? 1.3 : 1) * (wallet.owned.includes('engine') ? 1.15 : 1);
  const wall = drive(city, player, i, input.view.yaw, dt);
  if (wall > 4 && cooldown <= 0 && player.mode !== 'walk') crash(wall, Math.sin(player.heading) * before, Math.cos(player.heading) * before);
  collide();
  player.rig.position.copy(player.pos);
  player.rig.rotation.y = player.heading;
  player.rig.rotation.z = player.mode === 'scooter' || player.mode === 'bicycle' ? -player.lean * 0.45 : -player.lean * 0.03;
  if (player.mode === 'boat') player.rig.position.y = Math.sin(time * 2) * 0.08;
  animateRig(player.rig, player.speed, time, dt);

  if (thrown) {
    const d = thrown.driver;
    thrown.time -= dt;
    thrown.v.y -= 16 * dt;
    d.position.addScaledVector(thrown.v, dt);
    if (d.position.y > 0.3) { d.rotation.x += 9 * dt; d.rotation.z += 5 * dt; }
    else { d.position.y = 0.3; thrown.v.multiplyScalar(0.8); d.rotation.set(-1.55, d.rotation.y, 0); }
    if (thrown.time <= 0) { setMode(player.mode); toast('Back on the road. Chalo!'); }
  }
  if ((player.mode === 'scooter' || player.mode === 'auto') && Math.abs(player.speed) > 3 && (exhaustTimer -= realDt) <= 0) {
    exhaustTimer = 0.16; effects.exhaust(player.pos.x - Math.sin(player.heading) * 0.9, 0.35, player.pos.z - Math.cos(player.heading) * 0.9, false);
  }
  setLights(player.rig, lampGlow, i.brake && Math.abs(player.speed) > 0.5);
  if (game.damage > 55 && Math.random() < dt * 14) effects.exhaust(player.pos.x, 0.9, player.pos.z, true);
  if (player.skid && Math.random() < dt * 30) effects.exhaust(player.pos.x - Math.sin(player.heading), 0.2, player.pos.z - Math.cos(player.heading), false);

  followCamera(realDt, i);
  const textile = city.places.find((p) => p.id === 'textile');
  const market = textile ? Math.max(0, 1 - Math.hypot(player.pos.x - textile.pos.x, player.pos.z - textile.pos.z) / 220) : 0;
  updateAudio(player.mode, player.speed, realDt, { skid: player.skid, night: state.time === 'night', rain: monsoon?.on ? 1 : 0, market });
  traffic.update(player, time, dt, (kind) => (kind === 'shout' ? shout() : horn(kind, 0.5)));
  game.update(player, dt);
  activities.update(realDt, time);
  skyKites.update(player.pos, time);
  city.signalTick(time);
  const got = gems.update(player, time, realDt, wallet.owned.includes('magnet'));
  if (got) {
    sparkle(got > 1);
    if (got > 1) toast(`💎 A rare stone! +${got}`);
  }
  updateHud(realDt);
  askCoffee(realDt);
  surtiChatter(realDt);

  updateHints(realDt);
  updateEdge();
  arrow.visible = route.length > 1;
  if (arrow.visible) {
    let k = 0, best = Infinity;
    route.forEach((n, j) => { const d = Math.hypot(n.x - player.pos.x, n.z - player.pos.z); if (d < best) { best = d; k = j; } });
    const nxt = route[Math.min(route.length - 1, k + 1)];
    arrow.position.set(player.pos.x, 3.6 + Math.sin(time * 4) * 0.15, player.pos.z);
    arrow.rotation.y = Math.atan2(nxt.x - player.pos.x, nxt.z - player.pos.z);
  }
}

function frame() {
  clock.update();
  const realDt = Math.min(0.05, clock.getDelta());
  slow = Math.max(0, slow - realDt);
  const dt = realDt * (slow > 0 ? 0.35 : 1); // slow motion on a big hit
  time += dt;
  let focus = player.pos;
  if (cinematic) {
    cinematic.t += realDt;
    focus = cinematic.update(cinematic.t, realDt);
    const caption = cinematic.captions.filter(([at]) => at <= cinematic.t).at(-1)[1];
    if ($('caption').textContent !== caption) $('caption').textContent = caption;
    updateAudio(cinematic.sound, 14, realDt);
    if (cinematic.t >= cinematic.duration) endArrival();
  } else if (running && kiteFight.open) {
    kiteFight.update(input, time, realDt);
    return updateAudio('walk', 0, realDt);
  } else if (running && shop.open) {
    shop.update(input, time, realDt, camera.aspect);
    updateAudio('walk', 0, realDt);
    return renderer.render(shop.scene, shop.camera);
  } else if (running) {
    ride(dt, realDt);
    effects.shakeCamera(camera, realDt, time);
  } else {
    // slow orbit over the old city behind the questions
    const c = city.places.find((p) => p.id === 'castle').look;
    camera.position.set(c.x + Math.sin(time * 0.04 + 2) * 230, 105, c.z + Math.cos(time * 0.04 + 2) * 230);
    camera.lookAt(c.x + 60, 0, c.z);
    focus = c;
  }
  effects.update(dt);
  followGlow(realDt);
  atmosphere?.update(focus, time, dt, lampGlow);
  monsoon?.update(focus, realDt);
  adaptQuality(realDt);
  city.update(focus.x, focus.z, RANGE);
  scene.fog.far = RANGE + Math.max(0, camera.position.y - 20) * 4;
  scene.fog.near = scene.fog.far * 0.2;
  sky.follow(focus, camera);
  city.ripples.offset.set((time * 0.012) % 1, (time * 0.007) % 1);
  render();
}

// ------------------------------------------------------------- boot
async function boot() {
  startTracking();
  addEventListener('error', (e) => track('error', e.message));
  const TIPS = [
    '🛵 Tip: honk in traffic — Surat honks back',
    '🍽️ Tip: eat at food spots to stamp your Surti passport',
    '🌧️ Tip: tap 🌧️ for monsoon — dheeme chalavjo!',
    '🪁 Tip: Uttarayan kites live in the 🎮 play menu',
    '💎 Tip: diamonds hide around the city — ride through to grab them',
    '🌇 Tip: tap the time button for sunset over the Tapi',
    '📸 Tip: the camera button makes a share card of your ride',
  ];
  let tipAt = 0;
  const tipTimer = setInterval(() => { const el = $('load-tip'); if (el) el.textContent = TIPS[++tipAt % TIPS.length]; }, 2600);
  const progress = (t, f) => {
    const s = $('load-status'); if (s) s.textContent = t;
    if (f != null) $('load-fill').style.width = `${Math.round(f * 100)}%`;
  };
  applyTime(state.time);
  progress('Loading scooters, autos and kites…', 0.04);
  await loadModels((f) => progress(`Loading scooters, autos and kites… ${Math.round(f * 100)}%`, 0.04 + f * 0.56));
  progress('Laying out the streets of Surat…', 0.68);
  city = await loadCity(scene, { radius: RANGE });
  atmosphere = createAtmosphere(scene, city, { touch });
  monsoon = createMonsoon(scene, { touch });
  applyTier(); // weak phones start balanced, not full
  applyTime(state.time);
  traffic = createTraffic(scene, city, { count: touch ? 16 : 30 });
  effects = createEffects(scene);
  game = createGame(city, { onTarget: setTarget, onToast: toast, onChime: chime });
  drawMinimap = createMinimap(city);
  gems = createDiamonds(scene, city);
  leaders = createLeaderboard();
  shop = createShop({
    onBuy(item, kind) {
      chime();
      if (game.damage > 25) { game.damage = 0; toast('☕ Chai break! Scooter pan fresh, tame pan fresh'); }
      if (!item.boost) return;
      boostTime = item.boost;
      passport.stamp(item, kind);
      track('eat', item.name);
    },
    onCut: () => cutting.start(),
    onPlay(won) {
      if (won) sparkle(won > 2);
      else crashSound(3);
    },
    onLeave() {
      $('hud').hidden = false;
      setMode(player.mode); // puts on anything just bought
    },
  });
  passport = createPassport({ toast, guide: actions.guide });
  activities = createActivities({ scene, city, player, game, toast, setTarget, teleport: moveTo, setMode, chime });
  skyKites = createSkyKites(scene);
  kiteFight = createKiteFight({ onLeave: () => ($('hud').hidden = false) });
  cutting = createCutting({ onDone: () => shop.refresh() });
  input = createInput(canvas, { key: (code) => running && (!(shop.open || kiteFight.open) || code === 'Escape') && keyActions[code]?.() });
  renderPlaces(city, actions);
  askCoffee = initSupport();

  for (const [mode, m] of Object.entries(MODES)) {
    if (mode === 'boat') continue;
    const b = document.createElement('button');
    b.textContent = m.icon;
    b.title = m.label;
    b.dataset.mode = mode;
    b.onclick = () => { chooseMode(mode); b.blur(); };
    $('switch').append(b);
  }
  const click = (id, fn) => ($(id).onclick = (e) => { e.currentTarget.blur(); fn(); });
  click('skip', endArrival);
  click('prompt', interact);
  click('card-close', () => ($('card').hidden = true));
  click('btn-places', keyActions.KeyM);
  click('btn-time', keyActions.KeyT);
  click('btn-rain', toggleRain);
  click('btn-kite', toggleUttarayan);
  click('banner-fight', flyKite);
  click('btn-share', shareRide);
  click('btn-horn', keyActions.KeyH);
  click('mission-skip', skipMission);
  click('hint-skip', () => showHint(HINTS.length));
  click('btn-play', openPlay);
  click('play-passport', () => { $('play-menu').hidden = true; passport.show(city); });
  click('play-deliver', () => { $('play-menu').hidden = true; activities.deliver(); });
  click('play-kite', flyKite);
  click('play-cut', () => { $('play-menu').hidden = true; actions.guide(city.places.find((p) => p.id === 'polisher')); });
  click('play-skykites', () => { toggleUttarayan(); openPlay(); });
  ROUTES.forEach((route, i) => {
    const b = document.createElement('button');
    b.textContent = route.name;
    b.onclick = () => { $('play-menu').hidden = true; b.blur(); activities.race(i); };
    $('routes').append(b);
  });
  click('btn-reset', recover);
  click('btn-board', () => leaders.show());
  click('btn-mount', mount);
  click('btn-uturn', uTurn);
  click('shop-leave', () => shop.leave());
  click('btn-sound', () => {
    state.muted = !state.muted;
    setMuted(state.muted);
    if (state.muted) hush();
    $('btn-sound').textContent = state.muted ? '🔇' : '🔊';
  });

  progress('Surat taiyaar chhe — ready!', 1);
  clearInterval(tipTimer);
  initOnboarding(city, { onTime: applyTime, onStart: start });
  challenge = readChallenge();
  if (challenge) {
    const b = $('accept');
    b.textContent = `⚔️ Beat ${challenge.by}: ${ROUTES[challenge.route].name} in ${challenge.time}s`;
    b.hidden = false;
    b.onclick = () => { state.mode = challenge.mode; start(); };
    $('enter').addEventListener('click', () => (challenge = null));
    $('again').addEventListener('click', () => (challenge = null), true);
  }
  startPresence(({ online, visits }) => {
    for (const el of document.querySelectorAll('.online')) {
      el.textContent = `🟢 ${online} riding now · ${visits.toLocaleString('en-IN')} visits`;
      el.hidden = false;
    }
  });
  renderer.setAnimationLoop(frame);

  if (import.meta.env.DEV) {
    window.surat = { city, player, toggleRain, get monsoon() { return monsoon; }, activities, kiteFight, shop, wallet, gems, state, game, scene, camera, start, endArrival, actions, renderer, traffic, get cinematic() { return cinematic; } };
  }
}

boot().catch((e) => {
  console.error(e);
  $('intro-loading').hidden = false;
  const s = $('load-status'); if (s) s.textContent = `Could not load: ${e.message} — check your connection and refresh.`;
});
