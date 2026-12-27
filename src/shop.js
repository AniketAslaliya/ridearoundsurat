// Walk-in shops: a small room with a shopkeeper, and things to buy with diamonds.
import * as THREE from 'three';
import { spawn } from './assets.js';
import { wallet } from './diamonds.js';
import { dishModel, neon, golfClub } from './food.js';
import { animateRig } from './vehicles.js';
import { $ } from './ui.js';

export const ITEMS = {
  food: [
    { id: 'snack', icon: '🍲', name: 'Plate of the house special', price: 3, text: 'Ride 30% faster for a minute', boost: 60 },
    { id: 'coco', icon: '🥤', name: 'Cold coco', price: 2, text: 'Ride 30% faster for 30 seconds', boost: 30 },
  ],
  locho: [
    { id: 'locho', icon: '🍛', name: 'Oil locho', price: 3, text: 'With sev and green chutney · speed boost', boost: 60 },
    { id: 'cheeselocho', icon: '🧀', name: 'Cheese butter locho', price: 5, text: 'The indulgent one · longer boost', boost: 100 },
  ],
  khaman: [{ id: 'khaman', icon: '🟨', name: 'A plate of khaman', price: 3, text: 'Soft and spongy · speed boost', boost: 60 }],
  coco: [{ id: 'coldcoco', icon: '🥤', name: 'Cold coco', price: 2, text: 'Thick and chilled · speed boost', boost: 45 }],
  ghari: [{ id: 'ghari', icon: '🍬', name: 'Box of ghari', price: 8, text: 'Heavy, sweet, and a long boost', boost: 150 }],
  ponk: [{ id: 'ponk', icon: '🌿', name: 'Ponk with sev', price: 4, text: 'The taste of a Surat winter · speed boost', boost: 75 }],
  alupuri: [{ id: 'alupuri', icon: '🥙', name: 'Alu puri', price: 3, text: 'Rander style · speed boost', boost: 60 }],
  bhajiya: [{ id: 'bhajiya', icon: '🧆', name: 'Tomato bhajiya', price: 3, text: 'Hot, by the sea · speed boost', boost: 60 }],
  thali: [{ id: 'thali', icon: '🍽', name: 'A full thali', price: 7, text: 'A proper meal · long boost', boost: 120 }],
  paratha: [{ id: 'paratha', icon: '🫓', name: 'Stuffed paratha', price: 4, text: 'With butter and curd · speed boost', boost: 80 }],
  coffee: [
    { id: 'coffee', icon: '☕', name: 'Coffee', price: 4, text: 'Ride 30% faster for 90 seconds', boost: 90 },
    { id: 'chai', icon: '🫖', name: 'Cutting chai', price: 2, text: 'Ride 30% faster for 40 seconds', boost: 40 },
  ],
  khavsa: [{ id: 'khavsa', icon: '🍜', name: 'A bowl of khavsa', price: 5, text: 'Speed boost', boost: 80 }],
  rasawala: [{ id: 'rasawala', icon: '🥣', name: 'Rasawala khaman', price: 4, text: 'Speed boost', boost: 70 }],
  dhokla: [{ id: 'dhokla', icon: '⬜', name: 'White dhokla', price: 3, text: 'Speed boost', boost: 60 }],
  frankie: [{ id: 'frankie', icon: '🌯', name: 'Frankie', price: 4, text: 'Speed boost', boost: 70 }],
  khamni: [{ id: 'khamni', icon: '🟡', name: 'Sev khamni', price: 3, text: 'Speed boost', boost: 60 }],
  nankhatai: [{ id: 'nankhatai', icon: '🍪', name: 'Box of nankhatai', price: 5, text: 'Speed boost', boost: 90 }],
  undhiyu: [{ id: 'undhiyu', icon: '🥘', name: 'Surti undhiyu', price: 7, text: 'Speed boost', boost: 130 }],
  egg: [{ id: 'egg', icon: '🍳', name: 'Egg ghotala', price: 4, text: 'Speed boost', boost: 80 }],
  angoori: [{ id: 'angoori', icon: '🧀', name: 'Cheese angoori', price: 8, text: 'Rich and cheesy · a long boost', boost: 140 }],
  pizza: [
    { id: 'pizza', icon: '🍕', name: 'Sourdough-style pizza', price: 7, text: 'Slow-fermented base · long boost', boost: 120 },
    { id: 'coffee', icon: '☕', name: 'Coffee', price: 4, text: 'Speed boost', boost: 90 },
  ],
  golf: [{ id: 'swing', icon: '⛳', name: 'Take a swing', price: 1, text: 'Stop the needle in the middle to win up to 4 diamonds', play: true }],
  trampoline: [{ id: 'jump', icon: '🤸', name: 'Big jump', price: 1, text: 'Time it in the middle to win up to 4 diamonds', play: true }],
  cafe: [
    { id: 'chai', icon: '☕', name: 'Cutting chai', price: 2, text: 'Ride 30% faster for 40 seconds', boost: 40 },
    { id: 'coffee', icon: '🥛', name: 'Cold coffee', price: 4, text: 'Ride 30% faster for 90 seconds', boost: 90 },
  ],
  jewellery: [
    { id: 'chain', icon: '📿', name: 'Gold chain', price: 25, text: 'Worn on every ride' },
    { id: 'crown', icon: '👑', name: 'Diamond crown', price: 120, text: 'For the king of Diamond City' },
  ],
  diamond: [
    { id: 'cut', icon: '💠', name: 'Cut a rough stone', price: 3, text: 'Cut 8 facets well and sell it for up to 12 diamonds', cut: true },
    { id: 'magnet', icon: '🧲', name: 'Jeweller’s magnet', price: 40, text: 'Pick up diamonds from 7 m away' },
    { id: 'engine', icon: '⚙️', name: 'Polished engine', price: 60, text: 'Top speed up 15%, forever' },
  ],
  cloth: [
    { id: 'turban', icon: '👳', name: 'Bandhani turban', price: 15, text: 'Worn on every ride' },
    { id: 'shades', icon: '🕶', name: 'Surti shades', price: 10, text: 'Worn on every ride' },
  ],
};

// Surat's own soda is on every food counter
for (const [kind, list] of Object.entries(ITEMS)) {
  if (list[0].boost && !['cafe', 'coffee', 'coco'].includes(kind)) list.push({ id: 'sosyo', icon: '🍾', name: 'Sosyo', price: 2, text: 'Born in Surat · a short boost', boost: 30 });
}

// Put bought accessories on a rider model.
export function dress(rider) {
  const torso = rider?.children.find((c) => c.name.endsWith('_torso'));
  if (!torso) return;
  const y = -torso.position.y;
  const add = (geo, color, px, py, pz, metal = 0) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: 0.35 }));
    mesh.position.set(px, py + y, pz);
    torso.add(mesh);
    return mesh;
  };
  const has = (id) => wallet.owned.includes(id);
  if (has('chain')) add(new THREE.TorusGeometry(0.085, 0.014, 6, 20), 0xffc629, 0, 1.46, 0.085, 0.9).rotation.x = -1.25;
  if (has('turban') && !has('crown')) add(new THREE.SphereGeometry(0.14, 14, 10).scale(1, 0.62, 1.05), 0xe5226b, 0, 1.815, 0);
  if (has('crown')) {
    add(new THREE.CylinderGeometry(0.12, 0.105, 0.09, 8, 1, true), 0xffc629, 0, 1.85, 0, 0.9);
    add(new THREE.OctahedronGeometry(0.04), 0x9fe8ff, 0, 1.92, 0.08, 0.6);
  }
  if (has('shades')) add(new THREE.BoxGeometry(0.16, 0.035, 0.015), 0x0b0b10, 0, 1.703, 0.122, 0.6);
}

const THEMES = {
  food: { wall: 0xf2c879, floor: 0x9c5b3c, counter: 0x1f9e9a, goods: [0xf4be2c, 0xe8792b, 0x2e8b57] },
  cafe: { wall: 0xd9c3a5, floor: 0x5b4334, counter: 0x3b2a22, goods: [0xffffff, 0x7a4e2d, 0xd9b77c] },
  jewellery: { wall: 0x6d1f3a, floor: 0x2a2130, counter: 0x1b1530, goods: [0xffc629, 0xffe39a, 0x9fe8ff] },
  diamond: { wall: 0xbfd3dc, floor: 0x4a5560, counter: 0x3b4750, goods: [0x9fe8ff, 0xffffff, 0xcff6ff] },
  cloth: { wall: 0xefe2cf, floor: 0x7a5a48, counter: 0x8a2f5a, goods: [0xe5226b, 0x2763b8, 0xf4be2c, 0x2e8b57] },
  golf: { wall: 0x0b1424, floor: 0x87755f, goods: [0xc9372c, 0xf4be2c, 0x2763b8] },
  trampoline: { wall: 0x2a2d4a, floor: 0x1b1d30, goods: [0xe5226b, 0x1fb5d8, 0xf4be2c] },
};

export function createShop({ onBuy, onLeave, onPlay, onCut }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);
  scene.background = new THREE.Color(0x2a1d33);
  const room = new THREE.Group();
  scene.add(room, new THREE.HemisphereLight(0xfff4e0, 0x55443a, 1.6));
  const lamp = new THREE.PointLight(0xffdca8, 30, 25);
  lamp.position.set(0, 3.6, 1);
  scene.add(lamp);

  let kind = null, walker = null, keeper = null, served = null, ball = null;
  let meter = null, action = 0, power = 0; // the timing game in play areas
  let club = null;
  const goes = new Map();
  const playing = () => kind === 'golf' || kind === 'trampoline';

  const block = (w, h, d, color, x, y, z, extra = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra }));
    m.position.set(x, y, z);
    room.add(m);
    return m;
  };

  function furnish(theme) {
    room.traverse((o) => { if (o.isMesh && o.userData.own !== false) o.geometry.dispose(); });
    room.clear();
    block(12, 0.2, 10, theme.floor, 0, -0.1, 0);
    scene.background.set(kind === 'golf' ? theme.wall : 0x2a1d33);
    if (kind !== 'golf') { // the driving range is open to the night
      block(12, 4.4, 0.2, theme.wall, 0, 2.2, -5);
      block(0.2, 4.4, 10, theme.wall, -6, 2.2, 0);
      block(0.2, 4.4, 10, theme.wall, 6, 2.2, 0);
    }
    ball = served = null;
    if (playing()) return furnishPlay(theme);
    block(5, 1.1, 0.9, theme.counter, 0, 0.55, -2.4);
    block(5.2, 0.08, 1, 0xe9e2d4, 0, 1.14, -2.4, { metalness: 0.3, roughness: 0.2 });
    const shiny = kind === 'jewellery' || kind === 'diamond';
    for (let shelf = 0; shelf < 3; shelf++) {
      block(9, 0.08, 0.6, 0x6b4f37, 0, 1.6 + shelf * 0.8, -4.6);
      for (let i = 0; i < 18; i++) {
        const color = theme.goods[(i + shelf) % theme.goods.length];
        const geo = shiny ? new THREE.OctahedronGeometry(0.14) : kind === 'cloth' ? new THREE.BoxGeometry(0.36, 0.3, 0.3) : new THREE.CylinderGeometry(0.13, 0.11, 0.26, 10);
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: shiny ? 0.8 : 0.1, roughness: shiny ? 0.15 : 0.6, emissive: color, emissiveIntensity: shiny ? 0.25 : 0 }));
        m.position.set(-4.25 + i * 0.5, 1.8 + shelf * 0.8, -4.6);
        room.add(m);
      }
    }
    for (const x of [-2, 0, 2]) {
      if (ITEMS[kind][0].boost && kind !== 'food' && kind !== 'cafe') {
        const dish = dishModel(kind);
        dish.position.set(x === 0 ? -0.8 : x, 1.18, -2.3);
        dish.scale.setScalar(1.25);
        dish.traverse((o) => (o.userData.own = false));
        room.add(dish);
      } else block(0.5, 0.12, 0.5, theme.goods[0], x, 1.25, -2.4, { metalness: 0.4 });
    }
    people();
  }

  function furnishPlay(theme) {
    if (kind === 'golf') {
      block(3.4, 0.04, 2.4, 0x2f8f3e, 0, 0.02, 2.2); // hitting mat
      block(40, 0.05, 22, 0x17442a, 0, -0.1, -16); // the range beyond
      for (const x of [-7, -3.5, 0, 3.5, 7]) block(0.12, 9, 0.12, 0x6c747d, x, 4.5, -11);
      for (let j = 0; j < 11; j++) block(16, 0.02, 0.02, 0x55606b, 0, 0.6 + j * 0.7, -11);
      for (let i = 0; i < 33; i++) block(0.015, 7.6, 0.015, 0x55606b, -8 + i * 0.5, 4, -11);
      for (let i = 0; i < 3; i++) block(0.05, 1.4, 0.05, 0xf6f1e6, -3 + i * 3, 0.7, -7 - (i % 2) * 2);
      const sign = neon('GOLF ⛳', 5);
      sign.position.set(1.2, 2.6, -10.8);
      room.add(sign);
      ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.3 }));
      ball.position.set(0.55, 0.14, 2.2);
      room.add(ball);
    } else {
      block(3.6, 0.3, 3.6, theme.goods[1], 0, 0.1, 1.6);
      block(3, 0.34, 3, 0x0c0c10, 0, 0.11, 1.6);
      for (let i = 0; i < 14; i++) block(0.55, 0.55, 0.55, theme.goods[i % 3], -5.2 + i * 0.8, 0.3 + (i % 3) * 0.25, -4.2);
    }
    people();
  }

  function people() {
    keeper = spawn('vendor');
    keeper.position.set(0.6, 0, -3.3);
    walker = spawn('rider');
    walker.position.set(0, 0, 2.4);
    walker.rotation.y = Math.PI;
    if (kind === 'trampoline') walker.position.set(0, 0.28, 1.6);
    dress(walker);
    club = null;
    if (kind === 'golf') {
      club = golfClub(0.85);
      club.position.set(0.22, 0.95, 0.12);
      club.rotation.set(-0.5, 0, 0.3);
      walker.add(club);
      keeper.position.set(-3.4, 0, 0.4);
      keeper.rotation.y = 0.7;
    }
    for (const model of [keeper, walker]) {
      model.traverse((o) => { if (o.isMesh) o.userData.own = false; }); // shared with the city
      room.add(model);
    }
  }

  function menu() {
    $('shop-wallet').textContent = wallet.diamonds;
    const list = $('shop-items');
    list.innerHTML = '';
    for (const item of ITEMS[kind]) {
      const owned = !item.boost && !item.cut && wallet.owned.includes(item.id);
      const b = document.createElement('button');
      b.innerHTML = `<i>${item.icon}</i><span><b>${item.name}</b><small>${item.text}</small></span><em>${owned ? 'Owned ✓' : `💎 ${item.price}`}</em>`;
      b.disabled = owned || wallet.diamonds < item.price;
      b.onclick = () => {
        if (item.play) return startMeter();
        if (item.cut) return onCut();
        if (!wallet.spend(item.price)) return;
        if (!item.boost) wallet.owned.push(item.id);
        else if (!wallet.tasted.includes(item.id)) wallet.tasted.push(item.id);
        wallet.save();
        onBuy(item, kind);
        furnish(THEMES[kind] || THEMES[kind === 'coffee' ? 'cafe' : 'food']);
        if (item.boost && kind !== 'food' && kind !== 'cafe') { // what you ordered arrives
          served = dishModel(item.id === 'chai' ? 'coffee' : item.id === 'sosyo' ? 'coco' : kind);
          served.position.set(0.3, 1.2, -1.9);
          served.scale.setScalar(2);
          served.traverse((o) => (o.userData.own = false));
          room.add(served);
          $('shop-note').textContent = `Served! You have tasted ${wallet.tasted.length} Surat treats.`;
        }
        menu();
      };
      list.append(b);
    }
  }

  function startMeter() {
    const key = $('shop-name').textContent;
    if (meter !== null || action > 0) return;
    if ((goes.get(key) || 0) >= 5) return void ($('shop-note').textContent = 'That is enough for today. Come back tomorrow!');
    if (!wallet.spend(1)) return;
    goes.set(key, (goes.get(key) || 0) + 1);
    meter = 0;
    $('meter').hidden = false;
    menu();
  }

  function hit() {
    if (meter === null) return;
    power = 1 - Math.abs(Math.sin(meter)); // 1 when the needle is dead centre
    meter = null;
    action = 1.4;
    const won = power > 0.88 ? 4 : power > 0.7 ? 2 : power > 0.45 ? 1 : 0;
    if (won) wallet.earn(won);
    $('shop-note').textContent = won ? `${won === 4 ? 'Perfect!' : 'Nice one!'} +${won} 💎` : 'Missed the sweet spot. Try again.';
    $('meter').hidden = true;
    onPlay(won);
    menu();
  }
  $('meter-hit').onpointerdown = hit;

  return {
    hit,
    refresh: () => kind && menu(),
    get open() { return kind !== null; },
    scene,
    camera,
    enter(place) {
      kind = place.dish || place.shop;
      meter = null;
      action = 0;
      $('meter').hidden = true;
      $('shop-note').textContent = 'Diamonds are game money. Find them on the streets or finish missions.';
      furnish(THEMES[kind] || THEMES[kind === 'coffee' ? 'cafe' : 'food']);
      $('shop-name').textContent = place.name;
      $('shop-gu').textContent = place.gu;
      $('shop').hidden = false;
      menu();
    },
    leave() {
      if (!kind) return;
      kind = null;
      $('shop').hidden = true;
      onLeave();
    },
    update(input, time, dt, aspect) {
      const i = input.read();
      if (meter !== null) {
        meter += dt * 3.4;
        $('needle').style.left = `${50 + Math.sin(meter) * 49}%`;
      }
      if (action > 0) {
        action = Math.max(0, action - dt);
        const t = 1 - action / 1.4;
        if (ball) ball.position.set(0.55 - t * (1 - power) * 4, 0.14 + Math.sin(t * Math.PI) * (0.5 + power * 2.6), 2.2 - t * (2 + power * 5));
        if (kind === 'trampoline') {
          walker.position.y = 0.28 + Math.sin(t * Math.PI) * (0.4 + power * 2.4);
          walker.rotation.y = Math.PI + (power > 0.88 ? t * Math.PI * 2 : 0);
        }
      }
      if (club) { // back swing while the needle moves, follow through after
        const swing = meter !== null ? 2.2 : action > 0 ? -2.4 * Math.sin(Math.min(1, (1.4 - action) * 3) * Math.PI / 2) : 0;
        club.rotation.set(-0.5, 0, 0.3 + swing);
      }
      const mag = playing() ? 0 : Math.min(1, Math.hypot(i.x, i.y));
      if (mag > 0.1) {
        walker.rotation.y = Math.atan2(i.x, -i.y);
        walker.position.x = Math.max(-5.3, Math.min(5.3, walker.position.x + i.x * dt * 3.2));
        walker.position.z = Math.max(-1.4, Math.min(4, walker.position.z - i.y * dt * 3.2));
      }
      animateRig(walker, mag * 3, time, dt);
      const narrow = aspect < 0.8;
      camera.aspect = aspect;
      camera.fov = narrow ? 80 : 55;
      camera.updateProjectionMatrix();
      camera.position.set(walker.position.x * 0.4, narrow ? 4.2 : 3.2, narrow ? 9 : 7.4);
      camera.lookAt(walker.position.x * 0.2, narrow ? 0 : 1.2, -2);
    },
  };
}
