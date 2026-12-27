// Builds the city: Tapi river, OpenStreetMap roads, railway, buildings and landmarks.
import * as THREE from 'three';
import { spawn, flatten, footprint } from './assets.js';
import { PLACES, project } from './places.js';

const CELL = 3;
const MINX = -5200, MINZ = -4000, MAXX = 3800, MAXZ = 5500;
const COLS = Math.ceil((MAXX - MINX) / CELL), ROWS = Math.ceil((MAXZ - MINZ) / CELL);
export const LAND = 0, WATER = 1, ROAD = 2, SOLID = 3, OPEN = 4;
export const BOUNDS = { MINX, MINZ, MAXX, MAXZ };

let seed = 7;
export const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ------------------------------------------------------------- occupancy grid
const grid = new Uint8Array(COLS * ROWS);
const cellIndex = (x, z) => {
  const c = Math.floor((x - MINX) / CELL), r = Math.floor((z - MINZ) / CELL);
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c;
};
export const cellAt = (x, z) => { const i = cellIndex(x, z); return i < 0 ? SOLID : grid[i]; };

function fillPolygon(pts, value, only) {
  let z0 = Infinity, z1 = -Infinity;
  for (const [, z] of pts) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (let z = Math.floor(z0 / CELL) * CELL + CELL / 2; z <= z1; z += CELL) {
    const xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[j];
      if ((az > z) !== (bz > z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = xs[k]; x <= xs[k + 1]; x += CELL) {
        const i = cellIndex(x, z);
        if (i >= 0 && (only === undefined || grid[i] === only)) grid[i] = value;
      }
    }
  }
}

function stroke(a, b, width, value, only) {
  const [ax, az] = a, [bx, bz] = b, r = width / 2;
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz || 1;
  for (let z = Math.min(az, bz) - r; z <= Math.max(az, bz) + r + CELL; z += CELL) {
    for (let x = Math.min(ax, bx) - r; x <= Math.max(ax, bx) + r + CELL; x += CELL) {
      const i = cellIndex(x, z);
      if (i < 0 || (only !== undefined && grid[i] !== only)) continue;
      const cx = MINX + (i % COLS) * CELL + CELL / 2, cz = MINZ + Math.floor(i / COLS) * CELL + CELL / 2;
      const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / len2));
      if (Math.hypot(cx - ax - dx * t, cz - az - dz * t) <= r) grid[i] = value;
    }
  }
}

function isFree(x, z, radius) {
  for (let dz = -radius; dz <= radius; dz += CELL) {
    for (let dx = -radius; dx <= radius; dx += CELL) if (cellAt(x + dx, z + dz) !== LAND) return false;
  }
  return true;
}

function findSpot(x, z, radius) {
  for (let d = 0; d < 700; d += 6) {
    const steps = Math.max(1, Math.round((d * Math.PI * 2) / 12));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (isFree(px, pz, radius)) return { x: px, z: pz };
    }
  }
  return { x, z };
}

// ------------------------------------------------------------- road graph
export const nodes = [];
const nodeKeys = new Map();
function nodeFor([x, z]) {
  const key = `${Math.round(x * 2)},${Math.round(z * 2)}`;
  let n = nodeKeys.get(key);
  if (n === undefined) {
    n = nodes.length;
    nodes.push({ x, z, links: [] });
    nodeKeys.set(key, n);
  }
  return n;
}
function link(a, b, width) {
  if (a === b) return;
  nodes[a].links.push({ to: b, w: width });
  nodes[b].links.push({ to: a, w: width });
}

export function nearestNode(x, z) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
    if (d < bd && nodes[i].main) { bd = d; best = i; }
  }
  return best;
}

// Flag the largest connected network so routes never start on an orphan road.
function markMainNetwork() {
  const seen = new Uint8Array(nodes.length);
  let largest = [];
  for (let s = 0; s < nodes.length; s++) {
    if (seen[s]) continue;
    const group = [s];
    seen[s] = 1;
    for (let k = 0; k < group.length; k++) {
      for (const { to } of nodes[group[k]].links) if (!seen[to]) { seen[to] = 1; group.push(to); }
    }
    if (group.length > largest.length) largest = group;
  }
  for (const i of largest) nodes[i].main = true;
}

export function findPath(from, to) {
  const dist = new Float64Array(nodes.length).fill(Infinity), prev = new Int32Array(nodes.length).fill(-1);
  const heap = [[0, from]];
  dist[from] = 0;
  while (heap.length) {
    const [d, n] = heap[0];
    const last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    if (n === to) break;
    if (d > dist[n]) continue;
    for (const l of nodes[n].links) {
      const nd = d + Math.hypot(nodes[l.to].x - nodes[n].x, nodes[l.to].z - nodes[n].z);
      if (nd < dist[l.to]) {
        dist[l.to] = nd;
        prev[l.to] = n;
        let i = heap.push([nd, l.to]) - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heap[p][0] <= nd) break;
          heap[i] = heap[p];
          i = p;
        }
        heap[i] = [nd, l.to];
      }
    }
  }
  if (from !== to && prev[to] < 0) return [];
  const path = [];
  for (let n = to; n >= 0; n = prev[n]) path.push(nodes[n]);
  return path.reverse();
}

// ------------------------------------------------------------- meshes
class Ribbons {
  constructor() { this.pos = []; this.col = []; }
  quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) { this.pos.push(...p); this.col.push(color.r, color.g, color.b); }
  }
  segment(ax, az, bx, bz, width, y, color) {
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * (width / 2), nz = ((bx - ax) / len) * (width / 2);
    this.quad([ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz], color);
  }
  disc(x, z, r, y, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      for (const p of [[x, y, z], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r]]) {
        this.pos.push(...p);
        this.col.push(color.r, color.g, color.b);
      }
    }
  }
  mesh(layer) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    const normals = new Float32Array(this.pos.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({
      vertexColors: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4,
    }));
    m.receiveShadow = true;
    return m;
  }
}

function rippleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(70,110,140,.35)';
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const x = rand() * 128, y = rand() * 128;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 7, y - 3, x + 14, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 36, 1 / 36);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const inside = (pts, x, z) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};

function densify(pts, step = 24) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

// ------------------------------------------------------------- build
export async function buildWorld(scene) {
  const map = await (await fetch('data/map.json')).json();
  const world = { places: [], chunks: [], map, waterTex: rippleTexture() };

  // Water
  const sea = [[-5200, 3320], [-2900, 3470], [-2050, 4200], [-1900, 5500], [-5200, 5500]];
  const outers = [...map.water.filter((w) => !w.hole).map((w) => w.p), sea];
  const holes = map.water.filter((w) => w.hole).map((w) => w.p);
  outers.forEach((p) => fillPolygon(p, WATER));
  holes.forEach((p) => fillPolygon(p, LAND));
  const toShape = (p) => p.map(([x, z]) => new THREE.Vector2(x, -z));
  const shapes = outers.map((p) => {
    const s = new THREE.Shape(toShape(p));
    s.holes = holes.filter((h) => inside(p, h[0][0], h[0][1])).map((h) => new THREE.Path(toShape(h)));
    return s;
  });
  const water = new THREE.Mesh(
    new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x3f8fb0, map: world.waterTex, shininess: 90, specular: 0x666666,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  );
  water.position.y = 0.02;
  water.receiveShadow = true;
  scene.add(water);
  world.water = water;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x9dae6e }),
  );
  ground.position.set((MINX + MAXX) / 2, -0.05, (MINZ + MAXZ) / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  // Roads
  const roads = map.roads.map((r) => ({ ...r, p: densify(r.p) }));
  for (const r of roads) for (let i = 1; i < r.p.length; i++) stroke(r.p[i - 1], r.p[i], r.w + 2, ROAD);
  for (const r of roads) for (let i = 1; i < r.p.length; i++) link(nodeFor(r.p[i - 1]), nodeFor(r.p[i]), r.w);
  markMainNetwork();

  // Railway: keep a clear corridor
  for (const line of map.rails) for (let i = 1; i < line.length; i++) stroke(line[i - 1], line[i], 14, OPEN, LAND);

  // Airport: keep the runway and apron clear
  const rw = map.runways.flat();
  const runA = rw[0], runB = rw[rw.length - 1];
  world.runway = { a: new THREE.Vector3(runA[0], 0, runA[1]), b: new THREE.Vector3(runB[0], 0, runB[1]) };
  stroke(runA, runB, 90, OPEN, LAND);

  // Station: a straight stretch of track beside the real line
  const st = PLACES.find((p) => p.station);
  const stAt = project(...st.at);
  let best = null;
  for (const line of map.rails) {
    for (let i = 1; i < line.length; i++) {
      const mx = (line[i - 1][0] + line[i][0]) / 2, mz = (line[i - 1][1] + line[i][1]) / 2;
      const d = Math.hypot(mx - stAt.x, mz - stAt.z);
      const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      if (len > 1 && (!best || d < best.d)) best = { d, x: mx, z: mz, dx: (line[i][0] - line[i - 1][0]) / len, dz: (line[i][1] - line[i - 1][1]) / len };
    }
  }
  const dir = new THREE.Vector3(best.dx, 0, best.dz);
  if (dir.z < 0) dir.negate();
  const side = new THREE.Vector3(-dir.z, 0, dir.x); // west of a north-south line
  if (side.x > 0) side.negate();
  const centre = new THREE.Vector3(best.x, 0, best.z);
  world.station = { centre, dir, side };
  const along = (d, s) => centre.clone().addScaledVector(dir, d).addScaledVector(side, s);
  const xz = (v) => [v.x, v.z];
  stroke(xz(along(-260, 12)), xz(along(260, 12)), 46, OPEN, LAND);

  // ----- landmarks
  const addLane = (from, width = 7) => {
    const n = nodes[nearestNode(from.x, from.z)];
    const pts = densify([[from.x, from.z], [n.x, n.z]]);
    for (let i = 1; i < pts.length; i++) {
      stroke(pts[i - 1], pts[i], width + 2, ROAD);
      link(nodeFor(pts[i - 1]), nodeFor(pts[i]), width);
      nodes[nodeFor(pts[i - 1])].main = nodes[nodeFor(pts[i])].main = true;
    }
    roads.push({ w: width, b: 0, n: '', p: pts });
  };
  const place = (object, x, z, rotY = 0) => {
    object.position.set(x, 0, z);
    object.rotation.y = rotY;
    scene.add(object);
    return object;
  };
  const block = (x, z, rotY, box, value = SOLID) => {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    fillPolygon([[box.min.x, box.min.z], [box.max.x, box.min.z], [box.max.x, box.max.z], [box.min.x, box.max.z]]
      .map(([px, pz]) => [x + px * c + pz * s, z - px * s + pz * c]), value);
  };
  const facing = (x, z) => {
    const n = nodes[nearestNode(x, z)];
    return Math.atan2(n.x - x, n.z - z);
  };

  for (const def of PLACES) {
    const target = project(...def.at);
    const entry = { ...def };
    if (def.station) {
      const rot = Math.atan2(-side.x, -side.z); // front faces away from the track
      const p = along(0, 27);
      place(spawn('station'), p.x, p.z, rot + Math.PI);
      block(p.x, p.z, rot + Math.PI, footprint('station'));
      const plat = along(0, 5.4);
      place(spawn('platform'), plat.x, plat.z, Math.atan2(dir.x, dir.z) + (side.x * dir.z - side.z * dir.x > 0 ? 0 : Math.PI));
      const door = along(0, 42);
      addLane(door);
      entry.pos = door;
      entry.look = p;
    } else if (def.bridge) {
      let spot = null;
      for (const r of roads) {
        for (let i = 1; i < r.p.length; i++) {
          const mx = (r.p[i - 1][0] + r.p[i][0]) / 2, mz = (r.p[i - 1][1] + r.p[i][1]) / 2;
          if (!r.b || !outers.some((w) => inside(w, mx, mz))) continue;
          const d = Math.hypot(mx - target.x, mz - target.z);
          if (!spot || d < spot.d) spot = { d, x: mx, z: mz, rot: Math.atan2(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]) };
        }
      }
      const fx = Math.sin(spot.rot), fz = Math.cos(spot.rot);
      for (const k of [-50, 50]) place(spawn('cable_pylon'), spot.x + fx * k, spot.z + fz * k, spot.rot);
      entry.pos = new THREE.Vector3(spot.x, 0, spot.z);
    } else if (def.food) {
      const s = findSpot(target.x, target.z, 5);
      const rot = facing(s.x, s.z);
      place(spawn('stall'), s.x, s.z, rot);
      block(s.x, s.z, rot, footprint('stall'));
      const v = spawn('vendor');
      place(v, s.x - Math.sin(rot) * 1.4, s.z - Math.cos(rot) * 1.4, rot);
      entry.pos = new THREE.Vector3(s.x + Math.sin(rot) * 3, 0, s.z + Math.cos(rot) * 3);
      addLane(entry.pos, 5);
      entry.look = new THREE.Vector3(s.x, 0, s.z);
    } else if (def.beach) {
      const s = findSpot(target.x, target.z - 25, 20);
      stroke([s.x - 120, s.z + 14], [s.x + 120, s.z + 24], 70, OPEN, LAND);
      const sand = new Ribbons();
      sand.segment(s.x - 260, s.z + 20, s.x + 200, s.z + 46, 90, 0.03, new THREE.Color(0x8d7d68));
      scene.add(sand.mesh(2));
      for (let i = 0; i < 26; i++) {
        const px = s.x - 110 + i * 9 + rand() * 4, pz = s.z + 8 + rand() * 26;
        place(spawn(i % 3 ? 'umbrella' : 'palm'), px, pz, rand() * 6);
      }
      place(spawn('stall'), s.x - 14, s.z, 0);
      entry.pos = new THREE.Vector3(s.x, 0, s.z + 6);
      entry.look = new THREE.Vector3(s.x, 0, s.z + 60);
      addLane(entry.pos);
    } else if (def.dock) {
      // walk outwards until there is river, then dock on the bank just before it
      let found = null;
      for (let d = 0; d < 600 && !found; d += 6) {
        for (let a = 0; a < 24 && !found; a++) {
          const x = target.x + Math.cos((a / 24) * 6.283) * d, z = target.z + Math.sin((a / 24) * 6.283) * d;
          if (cellAt(x, z) !== WATER) continue;
          for (let back = 6; back < 90; back += 3) {
            const bx = x - Math.cos((a / 24) * 6.283) * back, bz = z - Math.sin((a / 24) * 6.283) * back;
            if (cellAt(bx, bz) === LAND) { found = { x: bx, z: bz, wx: x + Math.cos((a / 24) * 6.283) * 8, wz: z + Math.sin((a / 24) * 6.283) * 8 }; break; }
          }
        }
      }
      found ||= { x: target.x, z: target.z, wx: target.x, wz: target.z };
      entry.pos = new THREE.Vector3(found.x, 0, found.z);
      entry.water = new THREE.Vector3(found.wx, 0, found.wz);
      const rot = Math.atan2(found.wx - found.x, found.wz - found.z);
      place(spawn('boat'), found.wx, found.wz, rot + Math.PI / 2);
      for (const k of [-5, 5]) place(spawn('bench'), found.x + Math.cos(rot) * k, found.z - Math.sin(rot) * k, rot);
      addLane(entry.pos);
    } else {
      const box = footprint(def.model);
      const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
      const s = findSpot(target.x, target.z, half + 4);
      const rot = facing(s.x, s.z);
      place(spawn(def.model), s.x, s.z, rot);
      stroke([s.x, s.z], [s.x + 0.1, s.z], half * 2 + 16, OPEN, LAND);
      block(s.x, s.z, rot, box);
      const front = box.max.z + 10 + half * 0.6; // stand back far enough to see it
      entry.pos = new THREE.Vector3(s.x + Math.sin(rot) * front, 0, s.z + Math.cos(rot) * front);
      entry.centre = new THREE.Vector3(s.x, 0, s.z);
      entry.rot = rot;
      addLane(entry.pos);
    }
    // what the player should be facing on arrival
    const road = nodes[entry.node = nearestNode(entry.pos.x, entry.pos.z)];
    const ahead = road.links[0] ? nodes[road.links[0].to] : road;
    entry.look ||= entry.centre || entry.water || new THREE.Vector3(entry.pos.x + ahead.x - road.x, 0, entry.pos.z + ahead.z - road.z);
    entry.radius = def.food ? 9 : def.bridge ? 30 : 22;
    world.places.push(entry);
  }

  // ----- road, rail and runway surfaces
  const asphalt = new THREE.Color(0x55555e), deck = new THREE.Color(0xb9b2a6), paint = new THREE.Color(0xf3e9c6);
  const kerb = new THREE.Color(0xc9bfa8);
  const edge = new Ribbons(), surface = new Ribbons(), marks = new Ribbons();
  for (const r of roads) {
    const color = r.b ? deck : asphalt;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
      edge.segment(ax, az, bx, bz, r.w + 3, 0.05, kerb);
      surface.segment(ax, az, bx, bz, r.w, 0.08, color);
      if (r.w >= 9) marks.segment(ax + (bx - ax) * 0.2, az + (bz - az) * 0.2, ax + (bx - ax) * 0.5, az + (bz - az) * 0.5, 0.25, 0.1, paint);
    }
    for (const [x, z] of r.p) surface.disc(x, z, r.w / 2, 0.08, color, 8);
  }
  const ballast = new Ribbons(), steel = new Ribbons();
  const track = (ax, az, bx, bz) => {
    ballast.segment(ax, az, bx, bz, 4, 0.1, new THREE.Color(0x7d6f62));
    const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (const o of [-0.85, 0.85]) steel.segment(ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o, 0.16, 0.16, new THREE.Color(0x3a3a40));
    for (let d = 0; d < len; d += 2) {
      const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len;
      ballast.segment(x - nx * 1.4, z - nz * 1.4, x + nx * 1.4, z + nz * 1.4, 0.45, 0.13, new THREE.Color(0x5b4334));
    }
  };
  for (const line of map.rails) for (let i = 1; i < line.length; i++) track(...line[i - 1], ...line[i]);
  track(...xz(along(-420, 0)), ...xz(along(260, 0)));
  marks.segment(...runA, ...runB, 36, 0.09, asphalt);
  const runDir = world.runway.b.clone().sub(world.runway.a), runLen = runDir.length();
  runDir.normalize();
  for (let d = 20; d < runLen - 20; d += 24) {
    marks.segment(runA[0] + runDir.x * d, runA[1] + runDir.z * d, runA[0] + runDir.x * (d + 12), runA[1] + runDir.z * (d + 12), 0.9, 0.13, paint);
  }
  scene.add(edge.mesh(3), surface.mesh(5), ballast.mesh(6), steel.mesh(8), marks.mesh(7));

  buildBlocks(scene, world, roads);
  world.roads = roads;
  return world;
}

// Instanced houses, trees and lamps, grouped in square chunks for culling.
function buildBlocks(scene, world, roads) {
  const CHUNK = 320;
  const chunks = new Map();
  const add = (model, x, z, rot, scale = 1) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let c = chunks.get(key);
    if (!c) chunks.set(key, (c = { x: (Math.floor(x / CHUNK) + 0.5) * CHUNK, z: (Math.floor(z / CHUNK) + 0.5) * CHUNK, models: new Map() }));
    if (!c.models.has(model)) c.models.set(model, []);
    c.models.get(model).push([x, z, rot, scale]);
  };

  const spots = Object.fromEntries(world.places.map((p) => [p.id, p.pos]));
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
  const houses = ['house_blue', 'house_cream', 'house_pink', 'shop_red', 'shop_green'];
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const styleFor = (x, z, width) => {
    if (near(spots.castle, x, z, 500) || near(spots.locho, x, z, 450)) return pick(houses);
    if (near(spots.diamond, x, z, 500)) return rand() < 0.6 ? 'office' : 'apartment';
    if (near(spots.textile, x, z, 260)) return pick(['shop_red', 'shop_green', 'apartment', 'office']);
    const r = rand();
    if (width >= 9 && r < 0.3) return pick(['apartment', 'apartment', 'office']);
    return pick(houses);
  };

  for (const r of roads) {
    if (r.b) continue;
    let carry = 0;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (!len) continue;
      const dx = (bx - ax) / len, dz = (bz - az) / len;
      for (; carry < len; carry += 11) {
        const x = ax + dx * carry, z = az + dz * carry;
        for (const s of [-1, 1]) {
          const nx = -dz * s, nz = dx * s;
          for (const row of [0, 1]) {
            if (row && rand() < 0.35) continue;
            const model = styleFor(x, z, r.w);
            const big = model === 'apartment' || model === 'office';
            const half = big ? 7.5 : 4.6;
            const off = r.w / 2 + 4 + half + row * 16;
            const px = x + nx * off, pz = z + nz * off;
            if (!isFree(px, pz, half)) continue;
            const rot = Math.atan2(-nx, -nz);
            add(model, px, pz, rot, 0.92 + rand() * 0.16);
            stroke([px - nx * 0.1, pz - nz * 0.1], [px, pz], half * 2, SOLID, LAND);
          }
          const tx = x + nx * (r.w / 2 + 2.4), tz = z + nz * (r.w / 2 + 2.4);
          const roll = rand();
          if (roll < 0.09 && cellAt(tx, tz) === LAND) add(roll < 0.02 ? 'palm' : 'neem', tx, tz, rand() * 6, 0.7 + rand() * 0.35);
          else if (roll > 0.82 && r.w >= 9 && cellAt(tx, tz) !== WATER) add('lamp', tx, tz, Math.atan2(-nx, -nz));
        }
      }
      carry -= len;
    }
  }
  // open ground: scattered trees
  for (let i = 0; i < 26000; i++) {
    const x = MINX + rand() * (MAXX - MINX), z = MINZ + rand() * (MAXZ - MINZ);
    if (cellAt(x, z) === LAND) add(rand() < 0.15 ? 'palm' : 'neem', x, z, rand() * 6, 0.8 + rand() * 0.6);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const chunk of chunks.values()) {
    const group = new THREE.Group();
    for (const [model, list] of chunk.models) {
      for (const { geometry, material } of flatten(model)) {
        const mesh = new THREE.InstancedMesh(geometry, material, list.length);
        list.forEach(([x, z, rot, s], i) => {
          m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s));
          mesh.setMatrixAt(i, m);
        });
        mesh.castShadow = model !== 'lamp';
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    }
    group.visible = false;
    scene.add(group);
    world.chunks.push({ x: chunk.x, z: chunk.z, group });
  }
}
