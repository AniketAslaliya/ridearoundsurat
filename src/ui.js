// Shared state, places list, minimap and keyboard / touch / mouse input.

export const $ = (id) => document.getElementById(id);
export const TIMES = ['morning', 'noon', 'sunset', 'night'];

// First visit opens near Surat's real time — but never pitch black.
// After dark we open at golden-hour sunset (the city at its prettiest);
// night is one tap away on the T key / time button.
export function suratTimeNow() {
  try {
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(new Date()));
    return hour >= 5 && hour < 10 ? 'morning' : hour >= 10 && hour < 16 ? 'noon' : 'sunset';
  } catch { return 'morning'; }
}

export const state = { surti: 'new', vibe: 'history', arrival: 'train', time: suratTimeNow(), mode: 'scooter', name: '', muted: false, visited: new Set() };
try { state.visited = new Set(JSON.parse(localStorage.getItem('surat-stamps') || '[]')); } catch { /* private window */ }

export function markVisited(place) {
  state.visited.add(place.id);
  try { localStorage.setItem('surat-stamps', JSON.stringify([...state.visited])); } catch { /* private window */ }
}

export function showPanel(title, sub, body) {
  $('card-title').textContent = title;
  $('card-sub').textContent = sub;
  $('card-body').textContent = body;
  $('card').hidden = false;
}

export function renderPlaces(city, actions) {
  $('stamps').textContent = `${city.places.filter((p) => state.visited.has(p.id)).length}/${city.places.length}`;
  const list = $('place-list');
  list.innerHTML = '';
  for (const p of city.places) {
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

// ----- minimap drawn from the real street plan
export function createMinimap(city) {
  const water = new Path2D(), major = new Path2D();
  for (const flat of city.base.water) {
    for (let i = 0; i < flat.length; i += 2) water[i ? 'lineTo' : 'moveTo'](flat[i], flat[i + 1]);
    water.closePath();
  }
  const trace = (path, pts) => pts.forEach(([x, z], i) => path[i ? 'lineTo' : 'moveTo'](x, z));
  city.major.forEach((r) => trace(major, r.pts));
  const canvas = $('minimap'), g = canvas.getContext('2d'), size = canvas.width, zoom = 0.42;

  return function draw(player, route, target, gems = []) {
    g.save();
    g.fillStyle = '#26302f';
    g.fillRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    g.scale(zoom, zoom);
    g.translate(-player.pos.x, -player.pos.z);
    g.fillStyle = '#2f7fa6';
    g.fill(water);
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#8d8a84';
    g.lineWidth = 4;
    const minor = new Path2D();
    for (const tile of city.loaded.values()) {
      if (Math.abs(tile.x - player.pos.x) < 600 && Math.abs(tile.z - player.pos.z) < 600) tile.roads.forEach((r) => trace(minor, r.pts));
    }
    g.stroke(minor);
    g.strokeStyle = '#eae5d6';
    g.lineWidth = 11;
    g.stroke(major);
    if (route.length) {
      g.strokeStyle = '#ffc629';
      g.lineWidth = 13;
      g.beginPath();
      route.forEach((n, i) => g[i ? 'lineTo' : 'moveTo'](n.x, n.z));
      g.stroke();
    }
    g.fillStyle = '#7fe4ff';
    for (const d of gems) g.fillRect(d.x - 6, d.z - 6, 12, 12);
    const reach = (size / 2 - 10) / zoom;
    for (const p of city.places) {
      let dx = p.pos.x - player.pos.x, dz = p.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (p === target && d > reach) { dx *= reach / d; dz *= reach / d; }
      else if (d > reach * 1.3) continue;
      g.fillStyle = p === target ? '#ffc629' : state.visited.has(p.id) ? '#6fdc8c' : p.dish ? '#ff9a3c' : '#e5226b';
      g.beginPath();
      g.arc(player.pos.x + dx, player.pos.z + dz, (p === target ? 8 : 5.5) / zoom, 0, 7);
      g.fill();
    }
    g.translate(player.pos.x, player.pos.z);
    g.scale(1 / zoom, 1 / zoom);
    g.rotate(-player.heading + Math.PI);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(7, 8);
    g.lineTo(0, 4);
    g.lineTo(-7, 8);
    g.fill();
    g.restore();
    // north is up on this map, like the real one
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.font = '700 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('N ↑', size / 2, 16);
  };
}

// ----- input
export function createInput(canvas, handlers) {
  const keys = new Set();
  const view = { yaw: 0, pitch: 0.2, zoom: 1, dragged: 0 };
  const stick = { x: 0, y: 0 };

  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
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
      view.pitch = Math.max(0.03, Math.min(1.35, view.pitch + (e.clientY - prev.clientY) * 0.004));
      view.dragged = 2.5;
    } else {
      const other = [...pointers.values()].find((p) => p.pointerId !== e.pointerId);
      const before = Math.hypot(prev.clientX - other.clientX, prev.clientY - other.clientY);
      const after = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY);
      view.zoom = Math.max(0.5, Math.min(8, view.zoom * (before / (after || 1))));
    }
    pointers.set(e.pointerId, e);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => { view.zoom = Math.max(0.5, Math.min(8, view.zoom * (1 + Math.sign(e.deltaY) * 0.14))); }, { passive: true });

  const pad = $('pad'), knob = $('knob');
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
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
