// Start screen, HUD, minimap, places list and keyboard / touch / mouse input.
import { MODES } from './vehicles.js';
import { ARRIVALS } from './arrival.js';
import { BOUNDS } from './world.js';

export const $ = (id) => document.getElementById(id);
export const TIMES = ['morning', 'noon', 'sunset', 'night'];

export const state = { arrival: 'train', time: 'morning', mode: 'scooter', muted: false, visited: new Set() };
try { state.visited = new Set(JSON.parse(localStorage.getItem('surat-stamps') || '[]')); } catch { /* private window */ }

function chips(container, entries, key, onPick) {
  container.innerHTML = '';
  for (const [value, html] of entries) {
    const b = document.createElement('button');
    b.innerHTML = html;
    b.dataset.value = value;
    b.classList.toggle('on', state[key] === value);
    b.onclick = () => {
      state[key] = value;
      [...container.children].forEach((c) => c.classList.toggle('on', c === b));
      b.blur();
      onPick?.(value);
    };
    container.append(b);
  }
}

export function initStartScreen(onStart, onTime) {
  chips($('arrivals'), Object.entries(ARRIVALS).map(([k, a]) => [k, `<i>${a.icon}</i>${a.label}<small>${a.gu}</small>`]), 'arrival');
  chips($('modes'), Object.entries(MODES).filter(([k]) => k !== 'boat').map(([k, m]) => [k, `<i>${m.icon}</i>${m.label}`]), 'mode');
  chips($('times'), TIMES.map((t) => [t, t[0].toUpperCase() + t.slice(1)]), 'time', onTime);
  $('go').onclick = onStart;
}

export function markVisited(place) {
  const fresh = !state.visited.has(place.id);
  state.visited.add(place.id);
  try { localStorage.setItem('surat-stamps', JSON.stringify([...state.visited])); } catch { /* private window */ }
  return fresh;
}

export function showPanel(title, sub, body) {
  $('card-title').textContent = title;
  $('card-sub').textContent = sub;
  $('card-body').textContent = body;
  $('card').hidden = false;
}

export function renderPlaces(world, actions) {
  $('stamps').textContent = `${world.places.filter((p) => state.visited.has(p.id)).length}/${world.places.length}`;
  const list = $('place-list');
  list.innerHTML = '';
  for (const p of world.places) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span>${state.visited.has(p.id) ? '✅' : '▫️'} ${p.name}<small>${p.gu}</small></span>`;
    for (const [label, fn] of [['Guide', actions.guide], ['Jump', actions.jump]]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { $('places').hidden = true; fn(p); b.blur(); };
      row.append(b);
    }
    list.append(row);
  }
}

// ----- minimap: the whole city drawn once, then cropped around the player
let base;
const MAP_PX = 0.3;
const mx = (x) => (x - BOUNDS.MINX) * MAP_PX, mz = (z) => (z - BOUNDS.MINZ) * MAP_PX;

export function initMinimap(world) {
  base = document.createElement('canvas');
  base.width = (BOUNDS.MAXX - BOUNDS.MINX) * MAP_PX;
  base.height = (BOUNDS.MAXZ - BOUNDS.MINZ) * MAP_PX;
  const g = base.getContext('2d');
  g.fillStyle = '#2b3a35';
  g.fillRect(0, 0, base.width, base.height);
  const trace = (pts) => pts.forEach(([x, z], i) => (i ? g.lineTo(mx(x), mz(z)) : g.moveTo(mx(x), mz(z))));
  g.fillStyle = '#2f7fa6';
  g.beginPath();
  const pos = world.water.geometry.attributes.position, idx = world.water.geometry.index;
  for (let i = 0; i < idx.count; i += 3) {
    trace([0, 1, 2].map((k) => [pos.getX(idx.getX(i + k)), pos.getZ(idx.getX(i + k))]));
    g.closePath();
  }
  g.fill();
  g.lineCap = 'round';
  g.strokeStyle = '#d9d3c4';
  for (const r of world.roads) {
    g.lineWidth = r.w * MAP_PX * 0.8;
    g.beginPath();
    trace(r.p);
    g.stroke();
  }
}

export function drawMinimap(world, player, route, target) {
  const c = $('minimap'), g = c.getContext('2d'), size = c.width, zoom = 0.9;
  g.save();
  g.fillStyle = '#2b3a35';
  g.fillRect(0, 0, size, size);
  g.translate(size / 2, size / 2);
  g.scale(zoom, zoom);
  g.translate(-mx(player.pos.x), -mz(player.pos.z));
  g.drawImage(base, 0, 0);
  if (route.length) {
    g.strokeStyle = '#ffc629';
    g.lineWidth = 5;
    g.beginPath();
    route.forEach((n, i) => (i ? g.lineTo(mx(n.x), mz(n.z)) : g.moveTo(mx(n.x), mz(n.z))));
    g.stroke();
  }
  const reach = size / 2 / zoom - 8;
  for (const p of world.places) {
    let dx = mx(p.pos.x) - mx(player.pos.x), dz = mz(p.pos.z) - mz(player.pos.z);
    const d = Math.hypot(dx, dz);
    if (p === target && d > reach) { dx *= reach / d; dz *= reach / d; }
    else if (d > reach * 1.4) continue;
    g.fillStyle = p === target ? '#ffc629' : state.visited.has(p.id) ? '#6fdc8c' : p.food ? '#ff9a3c' : '#e5226b';
    g.beginPath();
    g.arc(mx(player.pos.x) + dx, mz(player.pos.z) + dz, p === target ? 8 : 5, 0, 7);
    g.fill();
  }
  g.translate(mx(player.pos.x), mz(player.pos.z));
  g.rotate(-player.heading + Math.PI);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -11);
  g.lineTo(7, 8);
  g.lineTo(0, 4);
  g.lineTo(-7, 8);
  g.fill();
  g.restore();
}

// ----- input
export function createInput(canvas, handlers) {
  const keys = new Set();
  const view = { yaw: 0, pitch: 0.28, zoom: 1, dragged: 0 };
  const stick = { x: 0, y: 0 };

  addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!e.repeat) handlers.key(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => { pointers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    if (pointers.size === 1) {
      view.yaw -= (e.clientX - prev.clientX) * 0.006;
      view.pitch = Math.max(0.05, Math.min(1.35, view.pitch + (e.clientY - prev.clientY) * 0.004));
      view.dragged = 2.5;
    } else {
      const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
      const before = Math.hypot(prev.clientX - other.clientX, prev.clientY - other.clientY);
      const after = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY);
      view.zoom = Math.max(0.5, Math.min(5, view.zoom * (before / (after || 1))));
    }
    pointers.set(e.pointerId, e);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => { view.zoom = Math.max(0.5, Math.min(5, view.zoom * (1 + Math.sign(e.deltaY) * 0.12))); }, { passive: true });

  const pad = $('pad'), knob = $('knob');
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const d = Math.max(1, Math.hypot(x, y));
    stick.x = x / d;
    stick.y = -y / d;
    knob.style.transform = `translate(${stick.x * 40}px, ${-stick.y * 40}px)`;
  };
  const release = () => { stick.x = stick.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); move(e); });
  pad.addEventListener('pointermove', (e) => pad.hasPointerCapture(e.pointerId) && move(e));
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);

  const down = (...codes) => codes.some((c) => keys.has(c));
  return {
    view,
    read: () => ({
      x: stick.x || (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
      y: stick.y || (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0),
      boost: down('ShiftLeft', 'ShiftRight'),
      brake: down('Space'),
    }),
  };
}
