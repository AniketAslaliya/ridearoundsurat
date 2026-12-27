// The real city at 1:1: streams 400 m tiles of Surat's buildings and streets around the rider.
import * as THREE from 'three';
import { eatery, golfRange, trampolinePark } from './food.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spawn, flatten, footprint } from './assets.js';
import { makeTextures, signTexture, BANNERS, bannerTexture, directionTexture } from './textures.js';
import { PLACES, project } from './places.js';

export const LAND = 0, WATER = 1, ROAD = 2, SOLID = 3;
const CELL = 2;
const hash = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// ------------------------------------------------------------ geometry helpers
class Mesh {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  vert(x, y, z, nx, ny, nz, u, v, col) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.u.push(u, v);
    this.c.push(col.r, col.g, col.b);
  }
  // wall from (ax,az) to (bx,bz); outward normal is to the right of travel in map space
  wall(ax, az, bx, bz, y0, y1, u1, v0, v1, col) {
    const len = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / len, nz = (bx - ax) / len;
    const q = [[ax, y0, az, 0, v0], [bx, y0, bz, u1, v0], [bx, y1, bz, u1, v1], [ax, y1, az, 0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.vert(q[i][0], q[i][1], q[i][2], nx, 0, nz, q[i][3], q[i][4], col);
  }
  tri(a, b, c, col, scale = 0.12) {
    if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) [b, c] = [c, b];
    for (const p of [a, b, c]) this.vert(p[0], p[1], p[2], 0, 1, 0, p[0] * scale, p[2] * scale, col);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}

function box(mesh, x, y, z, w, h, d, ang, col) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const at = (dx, dz) => [x + dx * c - dz * s, z + dx * s + dz * c];
  const k = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
  for (let i = 0; i < 4; i++) mesh.wall(...k[(i + 1) % 4], ...k[i], y, y + h, 1, 0, 1, col);
  const top = k.map(([px, pz]) => [px, y + h, pz]);
  mesh.tri(top[0], top[2], top[1], col);
  mesh.tri(top[0], top[3], top[2], col);
}

// Flat textured strip along a polyline with mitred joints.
function ribbon(mesh, pts, width, y, col, shift = 0, vScale = 8) {
  let dist = 0, prev = null;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const d1 = norm(x - ax, z - az), d2 = norm(bx - x, bz - z);
    const t = norm(d1[0] + d2[0], d1[1] + d2[1]);
    const ref = d2[0] || d2[1] ? d2 : d1;
    const miter = 1 / Math.max(0.5, t[0] * ref[0] + t[1] * ref[1]);
    const nx = -t[1] * miter, nz = t[0] * miter;
    if (i) dist += Math.hypot(x - ax, z - az);
    const cur = [
      [x + nx * (shift - width / 2), z + nz * (shift - width / 2)],
      [x + nx * (shift + width / 2), z + nz * (shift + width / 2)],
      dist / vScale,
    ];
    if (prev) {
      const q = [[...prev[0], 0, prev[2]], [...prev[1], 1, prev[2]], [...cur[1], 1, cur[2]], [...cur[0], 0, cur[2]]];
      for (const k of [0, 1, 2, 0, 2, 3]) mesh.vert(q[k][0], y, q[k][1], 0, 1, 0, q[k][2], q[k][3], col);
    }
    prev = cur;
  }
}
const norm = (x, z) => { const l = Math.hypot(x, z); return l ? [x / l, z / l] : [0, 0]; };

const pairs = (flat, scale = 1) => {
  const out = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i] / scale, flat[i + 1] / scale]);
  return out;
};

const inPolygon = (pts, x, z) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};

// ------------------------------------------------------------ route finding
export function makeRouter(roads) {
  const nodes = [], ids = new Map();
  const node = ([x, z]) => {
    const k = `${x},${z}`;
    let n = ids.get(k);
    if (n === undefined) { n = nodes.push({ x, z, links: [] }) - 1; ids.set(k, n); }
    return n;
  };
  for (const pts of roads) {
    for (let i = 1; i < pts.length; i++) {
      const a = node(pts[i - 1]), b = node(pts[i]);
      if (a === b) continue;
      nodes[a].links.push(b);
      nodes[b].links.push(a);
    }
  }
  // keep routes on the largest connected network
  const seen = new Uint8Array(nodes.length);
  let largest = [];
  for (let s = 0; s < nodes.length; s++) {
    if (seen[s]) continue;
    const group = [s];
    seen[s] = 1;
    for (let k = 0; k < group.length; k++) for (const t of nodes[group[k]].links) if (!seen[t]) { seen[t] = 1; group.push(t); }
    if (group.length > largest.length) largest = group;
  }
  const main = new Set(largest);

  const nearest = (x, z) => {
    let best = largest[0], bd = Infinity;
    for (const i of main) {
      const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };

  const path = (from, to) => {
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
      for (const t of nodes[n].links) {
        const nd = d + Math.hypot(nodes[t].x - nodes[n].x, nodes[t].z - nodes[n].z);
        if (nd >= dist[t]) continue;
        dist[t] = nd;
        prev[t] = n;
        let i = heap.push([nd, t]) - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heap[p][0] <= nd) break;
          heap[i] = heap[p];
          i = p;
        }
        heap[i] = [nd, t];
      }
    }
    if (from !== to && prev[to] < 0) return [];
    const out = [];
    for (let n = to; n >= 0; n = prev[n]) out.push(nodes[n]);
    return out.reverse();
  };
  return { nodes, nearest, path };
}

// ------------------------------------------------------------ the city
// sand, where the rider stands, and which way the sea is
const BEACH = {
  dumas: { sand: [[-9100, 9290], [-8700, 9400], [-7990, 9660], [-7600, 9820]], stand: [-7990, 9600], sea: [-8050, 9800] },
  suvali: { sand: [[-15480, -900], [-15450, 330], [-15500, 1500]], stand: [-15440, 330], sea: [-15700, 330] },
};

export async function loadCity(scene, { radius }) {
  const base = await (await fetch('city/base.json')).json();
  const TILE = base.tile, N = TILE / CELL;
  const tex = makeTextures();
  const available = new Set(base.tiles);

  // ----- materials
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, ...o });
  const glowing = ({ map, glow }, extra) => std({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0, side: THREE.DoubleSide, ...extra });
  const layer = (map, n) => std({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });
  const mats = {
    f0: glowing(tex.facades[0]), f1: glowing(tex.facades[1]), f2: glowing(tex.facades[2], { roughness: 0.35, metalness: 0.35 }),
    shop: glowing(tex.shops),
    plain: std({ side: THREE.DoubleSide }),
    roof: std({ map: tex.roof, side: THREE.DoubleSide }),
    paving: layer(tex.paving, 2), lane: layer(tex.lane, 3), road: layer(tex.road, 4), oneway: layer(tex.oneway, 5),
  };
  const windowMats = [mats.f0, mats.f1, mats.f2, mats.shop];

  // ----- occupancy grids
  const grids = new Map();
  const solidStamps = [];
  const grid = (i, j) => {
    const k = `${i}_${j}`;
    let g = grids.get(k);
    if (!g) {
      grids.set(k, (g = new Uint8Array(N * N)));
      fillWater(g, i, j);
      for (const poly of solidStamps) scan(g, i, j, poly, SOLID, true);
    }
    return g;
  };
  const waters = [...base.water.map((w) => pairs(w)), [[-12000, 8500], [-8700, 9480], [-7600, 9900], [-6200, 11500], [-5800, 16000], [-12000, 16000]],
    [[-20000, -4000], [-15590, -4000], [-15540, 400], [-15620, 4000], [-20000, 4000]]];
  const holes = base.holes.map((h) => pairs(h));
  const bounds = (p) => p.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [1e9, 1e9, -1e9, -1e9]);
  const waterBoxes = waters.map(bounds), holeBoxes = holes.map(bounds);

  // scanline fill of one polygon into one tile's grid
  function scan(g, i, j, pts, value, keepRoad) {
    const ox = i * TILE, oz = j * TILE;
    let z0 = Infinity, z1 = -Infinity;
    for (const [, z] of pts) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const r0 = Math.max(0, Math.floor((z0 - oz) / CELL)), r1 = Math.min(N - 1, Math.floor((z1 - oz) / CELL));
    for (let r = r0; r <= r1; r++) {
      const z = oz + (r + 0.5) * CELL, xs = [];
      for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        const [ax, az] = pts[a], [bx, bz] = pts[b];
        if ((az > z) !== (bz > z)) xs.push(ax + ((z - az) / (bz - az)) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - ox) / CELL - 0.5)), c1 = Math.min(N - 1, Math.floor((xs[k + 1] - ox) / CELL - 0.5));
        for (let c = c0; c <= c1; c++) if (!keepRoad || g[r * N + c] !== ROAD) g[r * N + c] = value;
      }
    }
  }
  function fillWater(g, i, j) {
    const x0 = i * TILE, z0 = j * TILE;
    const touches = (b) => b[0] < x0 + TILE && b[2] > x0 && b[1] < z0 + TILE && b[3] > z0;
    waters.forEach((w, k) => touches(waterBoxes[k]) && scan(g, i, j, w, WATER));
    holes.forEach((h, k) => touches(holeBoxes[k]) && scan(g, i, j, h, LAND));
  }
  const eachTile = (x0, z0, x1, z1, fn) => {
    for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) {
      for (let j = Math.floor(z0 / TILE); j <= Math.floor(z1 / TILE); j++) fn(grid(i, j), i, j);
    }
  };
  const cellAt = (x, z) => {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    return grid(i, j)[Math.floor((z - j * TILE) / CELL) * N + Math.floor((x - i * TILE) / CELL)];
  };
  const stampRoad = (pts, width) => {
    const r = width / 2 + 0.8;
    for (let s = 1; s < pts.length; s++) {
      const [ax, az] = pts[s - 1], [bx, bz] = pts[s];
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.75)) || 1;
      for (let k = 0; k <= steps; k++) {
        const x = ax + ((bx - ax) * k) / steps, z = az + ((bz - az) * k) / steps;
        for (let dx = -r; dx <= r; dx += CELL) {
          for (let dz = -r; dz <= r; dz += CELL) {
            if (dx * dx + dz * dz > r * r + 1) continue;
            const i = Math.floor((x + dx) / TILE), j = Math.floor((z + dz) / TILE);
            grid(i, j)[Math.floor((z + dz - j * TILE) / CELL) * N + Math.floor((x + dx - i * TILE) / CELL)] = ROAD;
          }
        }
      }
    }
  };
  const stampLandmark = (pts) => {
    solidStamps.push(pts);
    stampSolid(pts);
  };
  const stampSolid = (pts) => {
    const b = bounds(pts);
    eachTile(...b, (g, i, j) => scan(g, i, j, pts, SOLID, true));
  };

  // ----- tile data
  const cache = new Map();
  const fetchTile = (key) => {
    if (!cache.has(key)) {
      cache.set(key, available.has(key) ? fetch(`city/${key}.json`).then((r) => r.json()) : Promise.resolve({ b: [], r: [], s: [] }));
    }
    return cache.get(key);
  };

  // ----- local street graph for traffic, filled as tiles arrive
  const nodes = new Map();
  const addLink = (a, b, w, key, oneway) => {
    if (!nodes.has(b)) {
      const [x, z] = b.split(',').map(Number);
      nodes.set(b, { x, z, links: [] });
    }
    let n = nodes.get(a);
    if (!n) {
      const [x, z] = a.split(',').map(Number);
      nodes.set(a, (n = { x, z, links: [] }));
    }
    n.links.push({ to: b, w, key, oneway });
  };

  const clearings = []; // circles with no generated buildings, trees or parked vehicles
  const cleared = (x, z, pad = 0) => clearings.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + pad) ** 2);

  // ----- props shared by all tiles
  const leafMat = new THREE.MeshStandardMaterial({ map: tex.leaves, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const leafGeo = mergeGeometries([[0, 4.6, 0, 3.6], [1.3, 4, 0.5, 2.4], [-1.2, 4.2, -0.6, 2.7], [0.1, 5.8, -0.2, 2.6]]
    .flatMap(([x, y, z, s]) => [0, 1.05, 2.1].map((a) => new THREE.PlaneGeometry(s * 1.5, s * 1.25).rotateY(a).translate(x, y, z)))
    .concat([new THREE.PlaneGeometry(6, 5).rotateX(-Math.PI / 2).translate(0, 4.7, 0)]));
  // light the leaves as a canopy, not as separate cards
  {
    const p = leafGeo.attributes.position, nrm = leafGeo.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), (p.getY(i) - 4.2) * 1.4 + 1.2, p.getZ(i)).normalize();
      nrm.setXYZ(i, v.x, v.y, v.z);
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 4, 7).translate(0, 2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f37, roughness: 1 });
  const signGeo = new THREE.PlaneGeometry(1, 1);
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6).translate(0, 1.3, 0);
  // shared across every tile: the road banners and the cone of light under
  // each street lamp after dark (opacity follows setNight)
  const bannerMats = BANNERS.map((b) => new THREE.MeshBasicMaterial({ map: bannerTexture(b), side: THREE.DoubleSide }));
  const lampGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffc98a, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const lampGlowGeo = new THREE.ConeGeometry(2.6, 7, 12, 1, true).translate(0, 3.6, 1.3);
  // night-life registries: shared sign materials get a neon boost after
  // dark, landmark glows (beacons, bridge deck lights, uplights) fade in
  const neonMats = [...bannerMats];
  const landmarkGlowMats = [];
  const glowMat = (color, max) => {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false });
    m.userData.max = max;
    landmarkGlowMats.push(m);
    return m;
  };
  // the Clock Tower face, hands set to Surat time right now
  function clockFaceTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#f7ecd2'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill();
    g.lineWidth = 10; g.strokeStyle = '#3a241a'; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.stroke();
    g.fillStyle = '#3a241a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 34px Georgia, serif';
    for (const [t, x, y] of [['12', 128, 34], ['3', 222, 128], ['6', 128, 222], ['9', 34, 128]]) g.fillText(t, x, y);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, r0 = i % 5 ? 104 : 96;
      g.lineWidth = i % 5 ? 2 : 5; g.beginPath();
      g.moveTo(128 + Math.sin(a) * r0, 128 - Math.cos(a) * r0);
      g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke();
    }
    const ist = new Date(Date.now() + (330 + new Date().getTimezoneOffset()) * 60000);
    const hand = (a, len, w) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
      g.moveTo(128, 128); g.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); g.stroke(); };
    hand(((ist.getHours() % 12) + ist.getMinutes() / 60) / 12 * Math.PI * 2, 58, 11);
    hand((ist.getMinutes() + ist.getSeconds() / 60) / 60 * Math.PI * 2, 88, 7);
    g.fillStyle = '#a62c25'; g.beginPath(); g.arc(128, 128, 9, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  const white = new THREE.Color(1, 1, 1);
  const palette = ['#f3eee2', '#efe6d0', '#e9d3ae', '#f2d9c9', '#d9e4e6', '#dfe8d4', '#f6f3ec', '#e4b9a0', '#cfd6db', '#f0dfae'].map((c) => new THREE.Color(c));
  const roofCols = ['#ffffff', '#e9e2d6', '#d6d9dc', '#e8cdbd'].map((c) => new THREE.Color(c));
  const tankBlack = new THREE.Color('#1d1f22'), tankWhite = new THREE.Color('#e9ebec'), tarp = new THREE.Color('#2c78c4'), concrete = new THREE.Color('#bdb6a8'), trim = new THREE.Color('#d9d2c3');

  // ----- traffic lights: every junction shares one clock, with two phases
  const lampColours = [0xff3b30, 0xffc629, 0x34e06a];
  const signalMats = [0, 1].map(() => lampColours.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })));
  const dim = lampColours.map((c) => new THREE.Color(c).multiplyScalar(0.12));
  const lit = lampColours.map((c) => new THREE.Color(c));
  const lampBall = new THREE.SphereGeometry(0.17, 10, 8);
  const signalPole = new THREE.CylinderGeometry(0.09, 0.11, 4.2, 8).translate(0, 2.1, 0);
  const signalBox = new THREE.BoxGeometry(0.5, 1.4, 0.3);
  const signalDark = new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.6 });
  // 0 red, 1 amber, 2 green
  const lightFor = (phase, time) => {
    const t = (time + phase * 14) % 28;
    return t < 12 ? 2 : t < 14 ? 1 : 0;
  };
  let lightClock = 0;
  function signalTick(time) {
    lightClock = time;
    for (const phase of [0, 1]) {
      const now = lightFor(phase, time);
      signalMats[phase].forEach((m, i) => m.color.copy(i === now ? lit[i] : dim[i]));
    }
  }

  // ----- direction boards at the big junctions, pointing at real Surat
  const DESTINATIONS = [
    ['વેસુ', 'Vesu', 21.1417, 72.7779], ['અડાજણ', 'Adajan', 21.1970, 72.7930],
    ['ડુમસ', 'Dumas', 21.0795, 72.7130], ['અથવાલાઈન્સ', 'Athwa Lines', 21.1830, 72.8070],
    ['કાપડ માર્કેટ', 'Textile Market', 21.1885, 72.8425], ['સુરત સ્ટેશન', 'Railway Station', 21.2051, 72.8411],
    ['એરપોર્ટ', 'Airport', 21.1175, 72.7420], ['ડાયમંડ બુર્સ', 'Diamond Bourse', 21.1135, 72.7925],
    ['પાલ', 'Pal', 21.1830, 72.7820], ['ઉધના', 'Udhana', 21.1650, 72.8400],
  ].map(([gu, en, lat, lon]) => ({ gu, en, ...project(lat, lon) }));
  const brtsMat = new THREE.MeshBasicMaterial({ map: signTexture('BRTS · બસ સ્ટેશન', '#a62c25'), side: THREE.DoubleSide });
  neonMats.push(brtsMat);

  function directionBoards(detail, junctions) {
    let placed = 0;
    for (const arms of junctions) {
      for (const [x, z, dx, dz, w] of arms) {
        if (placed >= 2 || w < 8.5 || hash(x * 0.13 + 4, z * 0.13) > 0.4) continue;
        const bx = x - dx * 17 + dz * (w / 2 + 1.6), bz = z - dz * 17 - dx * (w / 2 + 1.6);
        if (cellAt(bx, bz) !== LAND || cleared(bx, bz, 3)) continue;
        const options = DESTINATIONS.map((d) => {
          const vx = d.x - bx, vz = d.z - bz, dist = Math.hypot(vx, vz);
          const angle = Math.atan2(dx * vz - dz * vx, dx * vx + dz * vz);
          return { ...d, dist, angle };
        }).filter((d) => d.dist > 700 && Math.abs(d.angle) < 1.9);
        const pick = (test) => options.filter(test).sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))[0];
        const rows = [pick((d) => Math.abs(d.angle) < 0.6), pick((d) => d.angle < -0.6), pick((d) => d.angle > 0.6)]
          .filter(Boolean).filter((d, i, a) => a.indexOf(d) === i);
        if (rows.length < 2) continue;
        const board = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({
          map: directionTexture(rows.map((d) => [d.gu, d.en, Math.abs(d.angle) < 0.6 ? '↑' : d.angle < 0 ? '←' : '→', (d.dist / 1000).toFixed(1)])),
          side: THREE.DoubleSide,
        }));
        const bw = 6.2;
        board.scale.set(bw, bw * (112 * rows.length + 24) / 640, 1);
        board.position.set(bx, 2.2 + board.scale.y / 2, bz);
        board.rotation.y = Math.atan2(-dx, -dz);
        detail.add(board);
        for (const end of [-1.9, 1.9]) {
          const pole = new THREE.Mesh(signalPole, signalDark);
          pole.position.set(bx + dz * end, 0, bz - dx * end);
          detail.add(pole);
        }
        placed++;
      }
    }
  }

  function buildSignals(detail, junctions, stops) {
    for (const arms of junctions) {
      for (const [x, z, dx, dz, w, oneway, phase] of arms) {
        stops.push({ x, z, dx, dz, w, oneway, phase });
        // on the left kerb, facing the traffic that has to stop
        const out = w / 2 + 0.9;
        const post = new THREE.Group();
        post.position.set(x + dz * out, 0, z - dx * out);
        post.rotation.y = Math.atan2(-dx, -dz);
        post.add(new THREE.Mesh(signalPole, signalDark));
        const head = new THREE.Mesh(signalBox, signalDark);
        head.position.y = 4.3;
        post.add(head);
        signalMats[phase].forEach((material, i) => {
          const ball = new THREE.Mesh(lampBall, material);
          ball.position.set(0, 4.74 - i * 0.44, 0.14);
          post.add(ball);
        });
        detail.add(post);
      }
    }
  }

  // ----- medians between the two sides of a road
  const kerbDark = new THREE.Color('#26272b'), kerbPaint = new THREE.Color('#f2c230'), soil = new THREE.Color('#5f7f3a');
  function buildDividers(m, list, cells, trees) {
    for (const [width, flat] of list) {
      const wide = width / 10, pts = pairs(flat);
      for (let s = 1; s < pts.length; s++) {
        const [ax, az] = pts[s - 1], [bx, bz] = pts[s];
        const len = Math.hypot(bx - ax, bz - az);
        const [dx, dz] = norm(bx - ax, bz - az);
        const angle = Math.atan2(dz, dx);
        for (let d = 0; d < len; d += 1.5) {
          const l = Math.min(1.5, len - d), x = ax + dx * (d + l / 2), z = az + dz * (d + l / 2);
          box(m.plain, x, 0, z, l, 0.32, wide, angle, (s * 2 + Math.round(d / 1.5)) % 2 ? kerbPaint : kerbDark);
          if (wide > 1.4) box(m.plain, x, 0.3, z, l, 0.12, wide - 0.5, angle, soil);
          for (let o = -wide / 2; o <= wide / 2 + 0.01; o += wide / Math.ceil(wide)) {
            for (let k = 0; k < l; k += 0.75) cells.add(`${Math.floor(ax + dx * (d + k) - dz * o)},${Math.floor(az + dz * (d + k) + dx * o)}`);
          }
        }
        if (wide > 1.4 && s % 3 === 0) trees.push([ax, az, s, 0.34]); // clipped shrubs down the middle
      }
    }
  }

  // ----- names on the buildings that have one
  function nameBoards(detail, data) {
    for (const [name, index] of (data.n || []).slice(0, 14)) {
      const b = data.b[index];
      if (!b || isCleared(b)) continue;
      const pts = pairs(b[2], 10);
      const edges = pts.map((p, i) => [p, pts[(i + 1) % pts.length]])
        .map(([a, c]) => ({ a, c, len: Math.hypot(c[0] - a[0], c[1] - a[1]) }))
        .sort((p, q) => q.len - p.len).slice(0, 2); // the two longest fronts
      const top = (b[0] > 1 ? 3.4 : 3.2) + (b[0] - 1) * 3.1;
      const material = new THREE.MeshBasicMaterial({ map: signTexture(name, '#1d2250'), side: THREE.DoubleSide });
      for (const { a, c, len } of edges) {
        if (len < 3) continue;
        let nx = (c[1] - a[1]) / len, nz = -(c[0] - a[0]) / len;
        const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
        if (inPolygon(pts, mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
        const board = new THREE.Mesh(signGeo, material);
        const w = Math.min(9, len * 0.9);
        board.scale.set(w, w * 0.22, 1);
        board.position.set(mx + nx * 0.85, Math.max(2.8, top - 0.6), mz + nz * 0.85);
        board.rotation.y = Math.atan2(nx, nz);
        detail.add(board);
      }
    }
  }

  // ------------------------------------------------------------ one tile
  const isCleared = ([, , flat]) => {
    const pts = pairs(flat, 10);
    let cx = 0, cz = 0, r = 0;
    for (const [x, z] of pts) { cx += x / pts.length; cz += z / pts.length; }
    for (const [x, z] of pts) r = Math.max(r, Math.hypot(x - cx, z - cz));
    return cleared(cx, cz, r * 0.7);
  };

  function addBuilding(m, data, shops) {
    const [floors, id, flat] = data;
    const pts = pairs(flat, 10);
    let cx = 0, cz = 0, area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      cx += pts[i][0] / pts.length;
      cz += pts[i][1] / pts.length;
      area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    }
    area /= 2;
    const col = palette[id % palette.length];
    const style = floors >= 7 && id % 3 === 0 ? m.f2 : id % 2 ? m.f1 : m.f0;
    const ground = floors > 1 ? 3.4 : 3.2;
    const top = ground + (floors - 1) * 3.1;
    const commercial = shops && id % 5 < 3;
    let longest = 0, edge = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const [x1, z1, x2, z2] = area > 0 ? [ax, az, bx, bz] : [bx, bz, ax, az];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > longest) { longest = len; edge = i; }
      const bays = Math.max(1, Math.round(len / 3.2));
      // wall() puts its normal to the left of travel, so walk the ring the other way
      if (commercial && len > 2.5) m.shop.wall(x2, z2, x1, z1, 0, ground, bays / 4, 0, 1, col);
      else style.wall(x2, z2, x1, z1, 0, ground, bays / 4, 0, 0.25, col);
      if (floors > 1) style.wall(x2, z2, x1, z1, ground, top, bays / 4, 0, (floors - 1) / 4, col);
      m.plain.wall(x2, z2, x1, z1, top, top + 0.9, 1, 0, 1, col);
    }
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    const roofCol = roofCols[id % roofCols.length];
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      m.roof.tri([pts[a][0], top + 0.05, pts[a][1]], [pts[b][0], top + 0.05, pts[b][1]], [pts[c][0], top + 0.05, pts[c][1]], roofCol);
    }
    // the clutter every Surat terrace has: stair cabin, water tank, the odd blue sheet
    const [ax, az] = pts[edge], [bx, bz] = pts[(edge + 1) % pts.length];
    const ang = Math.atan2(bz - az, bx - ax);
    if (Math.abs(area) > 30 && inPolygon(pts, cx, cz)) {
      const size = Math.min(3.2, Math.sqrt(Math.abs(area)) * 0.38);
      box(m.plain, cx, top, cz, size, 2.5, size, ang, col);
      box(m.plain, cx, top + 2.5, cz, size * 0.6, 1.1, size * 0.6, ang, id % 4 ? tankBlack : tankWhite);
      if (id % 11 === 0) box(m.plain, cx + Math.cos(ang) * size, top + 2.2, cz + Math.sin(ang) * size, size * 1.5, 0.14, size * 1.4, ang, tarp);
    }
    // a striped awning over the shopfront, the way every Surti bazaar shades itself
    if (commercial && longest > 4 && id % 3) {
      const inward = area > 0 ? 1 : -1;
      const ox = Math.sin(ang) * 0.95 * inward, oz = -Math.cos(ang) * 0.95 * inward;
      const awningCols = ['#c0392b', '#1e7a5a', '#2456a6', '#d98a1f', '#7a2f7a'].map((c) => new THREE.Color(c));
      const stripes = Math.max(4, Math.round(longest / 1.1));
      for (let sIdx = 0; sIdx < stripes; sIdx++) {
        const along = (sIdx + 0.5) / stripes - 0.5;
        box(m.plain, (ax + bx) / 2 + ox + Math.cos(ang) * along * longest * 0.94, ground - 0.55,
          (az + bz) / 2 + oz + Math.sin(ang) * along * longest * 0.94,
          (longest * 0.94) / stripes, 0.09, 1.9, ang, sIdx % 2 ? white : awningCols[id % awningCols.length]);
      }
    }
    // rooftop solar panels and the odd dish antenna, next to the water tank
    if (Math.abs(area) > 55 && inPolygon(pts, cx, cz)) {
      if (id % 4 === 0) {
        const panel = new THREE.Color('#1d3a5f');
        for (let sIdx = -1; sIdx <= 1; sIdx++) {
          box(m.plain, cx + Math.cos(ang) * sIdx * 2.1, top + 0.55, cz + Math.sin(ang) * sIdx * 2.1, 1.9, 0.1, 1.3, ang + 0.35, panel);
        }
      } else if (id % 5 === 0) {
        box(m.plain, cx + 1.6, top + 0.8, cz + 1.2, 0.12, 1.6, 0.12, ang, tankBlack);
        box(m.plain, cx + 1.6, top + 1.75, cz + 1.2, 0.95, 0.08, 0.95, ang + 0.6, tankWhite);
      }
    }
    // projecting slabs over the longest frontage give the walls some depth
    if (longest > 4 && floors > 1 && floors < 9 && id % 2) {
      const inward = area > 0 ? 1 : -1;
      const ox = Math.sin(ang) * 0.35 * inward, oz = -Math.cos(ang) * 0.35 * inward;
      for (let f = 1; f < floors; f++) {
        box(m.plain, (ax + bx) / 2 + ox, ground + (f - 1) * 3.1 - 0.12, (az + bz) / 2 + oz, longest * 0.92, 0.16, 0.8, ang, trim);
      }
    }
  }

  function instances(group, geometry, material, list, cast = true) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([x, z, rot, s], i) => {
      m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rot), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  function signs(detail, data) {
    const boards = [];
    const colours = ['#a62c25', '#154d8c', '#0f6b4a', '#7a2f7a', '#b5561a', '#23264f'];
    for (const [name, x, z] of data.s.slice(0, 18)) {
      // hang the board on the nearest wall of a real building
      let best = null;
      for (const b of data.b) {
        const flat = b[2];
        if (isCleared(b)) continue;
        if (Math.abs(flat[0] / 10 - x) > 40 || Math.abs(flat[1] / 10 - z) > 40) continue;
        const pts = pairs(flat, 10);
        for (let i = 0; i < pts.length; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
          if (l2 < 6) continue;
          const t = Math.max(0.2, Math.min(0.8, ((x - ax) * dx + (z - az) * dz) / l2));
          const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
          if (!best || d < best.d) best = { d, x: px, z: pz, len: Math.sqrt(l2), nx: dz / Math.sqrt(l2), nz: -dx / Math.sqrt(l2), pts };
        }
      }
      if (!best || best.d > 25 || cleared(best.x, best.z)) continue;
      let { nx, nz } = best;
      if (inPolygon(best.pts, best.x + nx * 0.3, best.z + nz * 0.3)) { nx = -nx; nz = -nz; }
      const material = new THREE.MeshBasicMaterial({ map: signTexture(name, colours[boards.length % colours.length]) });
      const board = new THREE.Mesh(signGeo, material);
      const w = Math.min(6, Math.max(2.6, best.len * 0.8));
      board.scale.set(w, w * 0.22, 1);
      board.position.set(best.x + nx * 0.45, 3.5, best.z + nz * 0.45);
      board.rotation.y = Math.atan2(nx, nz);
      detail.add(board);
      boards.push(board);
    }
    // street name boards
    const done = new Set();
    for (const [width, name, , flat] of data.r) {
      if (name < 0 || done.has(name) || flat.length < 4) continue;
      done.add(name);
      const k = (flat.length / 4) | 0;
      const [x, z, x2, z2] = [flat[k * 2 - 2], flat[k * 2 - 1], flat[k * 2], flat[k * 2 + 1]];
      const [dx, dz] = norm(x2 - x, z2 - z);
      const off = width / 20 + 1.6;
      const post = new THREE.Group();
      post.position.set(x - dz * off, 0, z + dx * off);
      post.rotation.y = Math.atan2(dx, dz) + Math.PI;
      post.add(new THREE.Mesh(postGeo, trunkMat));
      const material = new THREE.MeshBasicMaterial({ map: signTexture(base.names[name], '#0d6b3f'), side: THREE.DoubleSide });
      const board = new THREE.Mesh(signGeo, material);
      board.scale.set(3.4, 0.75, 1);
      board.position.y = 2.9;
      post.add(board);
      detail.add(post);
    }
  }

  function buildTile(key, data) {
    const [i, j] = key.split('_').map(Number);
    grid(i, j);
    const group = new THREE.Group(), detail = new THREE.Group();
    group.add(detail);
    const m = Object.fromEntries(Object.keys(mats).map((k) => [k, new Mesh()]));
    const touched = new Set();
    const trees = [], palms = [], lamps = [], parked = { auto: [], scooter: [], car: [], bicycle: [] };

    const roads = data.r.map(([w, name, bridge, flat, oneway]) => ({ w: w / 10, name, bridge, oneway, pts: pairs(flat) }));
    const dividers = new Set(), stops = [], banners = [];
    let carts = 0, shelters = 0;
    for (const road of roads) stampRoad(road.pts, road.w);
    const standing = data.b.filter((b) => !isCleared(b));
    for (const b of standing) stampSolid(pairs(b[2], 10));

    for (const { w, bridge, oneway, pts } of roads) {
      const major = w >= (oneway ? 6.5 : 8.5);
      if (w >= 6 && !bridge) ribbon(m.paving, pts, w + 3.4, 0.05, white, 0, 5);
      ribbon(major ? (oneway ? m.oneway : m.road) : m.lane, pts, w, major ? (oneway ? 0.095 : 0.09) : 0.075, white, 0, major ? 12 : 9);
      // the BRTS corridor: a red bus lane down the side of the big roads
      if (w >= 9 && !bridge) {
        const shift = -(w / 2 - 1.8);
        ribbon(m.road, pts, 2.9, 0.1, new THREE.Color('#9c4a3f'), shift, 12);
        ribbon(m.road, pts, 0.28, 0.104, white, shift + 1.7, 12);
        ribbon(m.road, pts, 0.28, 0.104, white, shift - 1.7, 12);
      }
      for (const [x, z] of [pts[0], pts[pts.length - 1]]) { // round off joints
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * 6.283, b = ((k + 1) / 10) * 6.283;
          m.lane.tri([x, 0.07, z], [x + Math.cos(b) * w / 2, 0.07, z + Math.sin(b) * w / 2], [x + Math.cos(a) * w / 2, 0.07, z + Math.sin(a) * w / 2], white, 0.11);
        }
      }
      for (let s = 1; s < pts.length; s++) {
        const [ax, az] = pts[s - 1], [bx, bz] = pts[s];
        const a = `${ax},${az}`, b = `${bx},${bz}`;
        if (a !== b && w >= 4) {
          addLink(a, b, w, key, oneway);
          if (!oneway) addLink(b, a, w, key, oneway);
          touched.add(a).add(b);
        }
        const len = Math.hypot(bx - ax, bz - az);
        const [dx, dz] = norm(bx - ax, bz - az);
        if (bridge) { // parapets
          for (const side of [-1, 1]) {
            const o = side * (w / 2 + 0.5);
            m.plain.wall(ax - dz * o, az + dx * o, bx - dz * o, bz + dx * o, 0, 1.1, 1, 0, 1, concrete);
          }
        }
        for (let d = 6; d < len; d += 9) {
          const x = ax + dx * d, z = az + dz * d;
          const step = Math.round(d / 9);
          // speed breakers on the smaller streets, painted yellow and black
          if (w >= 5 && w < 11 && !bridge && hash(x + 99.5, z - 41.2) < 0.007) {
            const seg = w / 5;
            for (let sIdx = -2; sIdx <= 2; sIdx++) {
              box(m.plain, x - dz * sIdx * seg, 0.09, z + dx * sIdx * seg, 0.85, 0.14, seg,
                Math.atan2(dz, dx), sIdx % 2 ? kerbDark : kerbPaint);
            }
          }
          // a banner strung across the big roads, Surti style
          if (major && w >= 9 && !bridge && banners.length < 2 && hash(x * 0.37 + 7, z * 0.37) < 0.01 && !cleared(x, z, 10)) {
            banners.push([x, z, Math.atan2(dx, dz), Math.min(19, w + 5), (hash(z, x) * bannerMats.length) | 0]);
          }
          // a chai / locho cart on the footpath where the shops are
          if (carts < 2 && data.s.length > 3 && w >= 5 && w < 12 && !bridge && hash(x - 63.1, z + 18.7) < 0.012) {
            const side = hash(z + 5, x) < 0.5 ? -1 : 1;
            const off = side * (w / 2 + 2.4);
            const cxp = x - dz * off, czp = z + dx * off;
            if (cellAt(cxp, czp) === LAND && !cleared(cxp, czp, 4)) {
              carts++;
              const facing = Math.atan2(-dz * side, dx * side);
              const stall = spawn('stall');
              stall.position.set(cxp, 0, czp);
              stall.rotation.y = facing;
              stall.scale.setScalar(0.95);
              detail.add(stall);
              const vendor = spawn('vendor');
              vendor.position.set(cxp + dz * side * 1.1, 0, czp - dx * side * 1.1);
              vendor.rotation.y = facing;
              detail.add(vendor);
              const words = ['ચા', 'લોચો', 'ભજિયા', 'પાન', 'કોલ્ડ કોકો', 'ખમણ'];
              const board = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({
                map: signTexture(words[(hash(cxp, czp) * words.length) | 0], '#a62c25'), side: THREE.DoubleSide,
              }));
              board.scale.set(2.2, 0.5, 1);
              board.position.set(cxp - dz * side * 0.9, 2.85, czp + dx * side * 0.9);
              board.rotation.y = facing;
              detail.add(board);
            }
          }
          // a BRTS station shelter on the footpath of the big roads
          if (shelters < 1 && w >= 9.5 && !bridge && hash(x + 31.7, z - 57.3) < 0.012) {
            const side = hash(z - 9, x) < 0.5 ? -1 : 1;
            const off = side * (w / 2 + 2.6);
            const sx = x - dz * off, sz = z + dx * off;
            if (cellAt(sx, sz) === LAND && !cleared(sx, sz, 5)) {
              shelters++;
              const ang = Math.atan2(dz, dx);
              const red = new THREE.Color('#a62c25'), steel = new THREE.Color('#3a3f46');
              box(m.plain, sx, 0.05, sz, 11, 0.22, 3.2, ang, concrete); // platform
              box(m.plain, sx, 3.1, sz, 11.4, 0.22, 3.8, ang, red); // roof
              box(m.plain, sx + dz * side * 1.5, 0.3, sz - dx * side * 1.5, 10.6, 1.5, 0.14, ang, steel); // back screen
              for (const end of [-5, -1.7, 1.7, 5]) {
                box(m.plain, sx + dx * end - dz * side * 1.4, 0.2, sz + dz * end + dx * side * 1.4, 0.18, 3, 0.18, ang, steel);
              }
              box(m.plain, sx, 0.55, sz + 0, 8.5, 0.12, 0.7, ang, steel); // bench
              const sign = new THREE.Mesh(signGeo, brtsMat);
              sign.scale.set(4.6, 1.0, 1);
              sign.position.set(sx - dz * side * 1.95, 2.55, sz + dx * side * 1.95);
              sign.rotation.y = Math.atan2(-dz * side, dx * side);
              detail.add(sign);
            }
          }
          // a one-way road has its kerb on the left only; the right is the median
          for (const side of oneway ? [-1] : [-1, 1]) {
            const roll = hash(x * side, z);
            const off = side * (w / 2 + 2.6);
            const tx = x - dz * off, tz = z + dx * off;
            // street lights at even spacing, arm over the road, never standing in one
            if (major && !bridge && step % 3 === 0 && (oneway || (step / 3) % 2 === (side > 0 ? 1 : 0))) {
              if (cellAt(tx, tz) === LAND && !cleared(tx, tz)) lamps.push([tx, tz, Math.atan2(dz * side, -dx * side), 1.2]);
            } else if (roll < 0.13 && cellAt(tx, tz) === LAND && !cleared(tx, tz)) (roll < 0.015 ? palms : trees).push([tx, tz, roll * 40, 0.65 + roll * 4]);
            else if (w >= 5 && w < 10 && !bridge && roll > 0.5 && roll < 0.57) {
              const po = side * (w / 2 - 0.3);
              const kind = roll < 0.54 ? 'scooter' : roll < 0.555 ? 'auto' : roll < 0.566 ? 'car' : 'bicycle';
              if (!cleared(x, z, 6)) parked[kind].push([x - dz * po, z + dx * po, Math.atan2(dx, dz) + (side > 0 ? Math.PI : 0), 1]);
            }
          }
        }
      }
    }

    buildDividers(m, data.d || [], dividers, trees);
    // zebra crossings where the signals stand
    const zebra = new THREE.Color('#e9e5d8');
    for (const arms of data.j || []) {
      for (const [x, z, dx, dz, w] of arms) {
        if (w < 6) continue;
        const cxp = x - dx * 2.4, czp = z - dz * 2.4;
        for (let off = -w / 2 + 0.7; off < w / 2 - 0.4; off += 1.25) {
          box(m.plain, cxp - dz * off, 0.1, czp + dx * off, 2.9, 0.025, 0.62, Math.atan2(dz, dx), zebra);
        }
      }
    }
    const shopping = data.s.length > 3;
    for (const b of standing) addBuilding(m, b, shopping || hash(b[1], 3) < 0.3);

    for (let k = 0; k < 130; k++) {
      const x = (i + hash(i * 7 + k, j)) * TILE, z = (j + hash(j * 13 + k, i)) * TILE;
      if (cellAt(x, z) === LAND && cellAt(x + 3, z + 3) === LAND && cellAt(x - 3, z - 3) === LAND && !cleared(x, z)) {
        trees.push([x, z, k, 0.7 + hash(k, k) * 0.7]);
      }
    }

    for (const [name, mesh] of Object.entries(m)) {
      if (!mesh.p.length) continue;
      const object = new THREE.Mesh(mesh.geometry(), mats[name]);
      object.receiveShadow = true;
      object.castShadow = !['paving', 'lane', 'road'].includes(name);
      group.add(object);
    }
    instances(group, trunkGeo, trunkMat, trees);
    instances(group, leafGeo, leafMat, trees);
    for (const [model, list] of [['palm', palms], ['lamp', lamps]]) {
      for (const { geometry, material } of flatten(model)) instances(detail, geometry, material, list, model === 'palm');
    }
    const obstacles = [];
    for (const [kind, list] of Object.entries(parked)) {
      if (!list.length) continue;
      const meshes = flatten(kind).map(({ geometry, material }) => instances(detail, geometry, material, list));
      list.forEach(([x, z, rot], index) => obstacles.push({
        x, z, rot, kind, r: kind === 'car' ? 1.7 : kind === 'auto' ? 1.3 : 0.8, gone: false,
        hide() {
          this.gone = true;
          for (const mesh of meshes) {
            mesh.setMatrixAt(index, new THREE.Matrix4().makeScale(0, 0, 0));
            mesh.instanceMatrix.needsUpdate = true;
          }
        },
      }));
    }
    signs(detail, data);
    nameBoards(detail, data);
    buildSignals(detail, data.j || [], stops);
    directionBoards(detail, data.j || []);
    // cones of lamplight, visible only after dark (see setNight)
    if (lamps.length) instances(detail, lampGlowGeo, lampGlowMat, lamps, false);
    for (const [x, z, rot, width, mat] of banners) {
      const banner = new THREE.Mesh(signGeo, bannerMats[mat]);
      banner.scale.set(width, width * 0.156, 1);
      banner.position.set(x, 6.4, z);
      banner.rotation.y = rot;
      detail.add(banner);
      for (const end of [-1, 1]) {
        const pole = new THREE.Mesh(signalPole, signalDark);
        pole.scale.y = 1.75;
        pole.position.set(x + Math.cos(rot) * end * (width / 2), 0, z - Math.sin(rot) * end * (width / 2));
        detail.add(pole);
      }
    }
    scene.add(group);
    return { group, detail, touched, obstacles, dividers, stops, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, roads };
  }

  function dropTile(key, tile) {
    scene.remove(tile.group);
    tile.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      else if (o.isMesh && ![signGeo, postGeo, lampBall, signalPole, signalBox, lampGlowGeo].includes(o.geometry)) o.geometry.dispose();
      // banner materials are shared by every tile; signboards are per-tile
      if (o.material?.isMeshBasicMaterial && o.material.map && !bannerMats.includes(o.material) && o.material !== brtsMat) { o.material.map?.dispose(); o.material.dispose(); }
    });
    for (const k of tile.touched) {
      const n = nodes.get(k);
      if (!n) continue;
      n.links = n.links.filter((l) => l.key !== key);
      if (!n.links.length) nodes.delete(k);
    }
    grids.delete(key);
  }

  // ------------------------------------------------------------ streaming
  const venues = [];
  const loaded = new Map(), pending = new Set();
  let queue = [], last = null;
  function update(x, z, range = radius) {
    for (const v of venues) v.visible = Math.abs(v.position.x - x) < 700 && Math.abs(v.position.z - z) < 700;
    if (!last || Math.hypot(x - last.x, z - last.z) > 60 || range !== last.range) {
      last = { x, z, range };
      queue = [];
      const reach = Math.ceil(range / TILE);
      const ci = Math.floor(x / TILE), cj = Math.floor(z / TILE);
      for (let i = ci - reach; i <= ci + reach; i++) {
        for (let j = cj - reach; j <= cj + reach; j++) {
          const d = Math.hypot((i + 0.5) * TILE - x, (j + 0.5) * TILE - z);
          const key = `${i}_${j}`;
          if (d < range + TILE * 0.5 && available.has(key) && !loaded.has(key)) queue.push({ key, d });
        }
      }
      queue.sort((a, b) => a.d - b.d);
      for (const [key, tile] of loaded) {
        if (Math.hypot(tile.x - x, tile.z - z) > range + TILE * 1.5) { dropTile(key, tile); loaded.delete(key); }
      }
    }
    // at most one tile is built per frame so riding stays smooth
    const next = queue.find((q) => !pending.has(q.key) && !loaded.has(q.key));
    if (next && pending.size < 2) {
      pending.add(next.key);
      fetchTile(next.key).then((data) => {
        requestAnimationFrame(() => {
          if (!loaded.has(next.key)) loaded.set(next.key, buildTile(next.key, data));
          pending.delete(next.key);
          queue = queue.filter((q) => q.key !== next.key);
        });
      }).catch(() => { cache.delete(next.key); pending.delete(next.key); });
    }
    for (const tile of loaded.values()) tile.detail.visible = Math.hypot(tile.x - x, tile.z - z) < 480;
  }
  // Load everything close by before showing a place.
  async function ready(x, z, range = 450) {
    const reach = Math.ceil(range / TILE), jobs = [];
    for (let i = Math.floor(x / TILE) - reach; i <= Math.floor(x / TILE) + reach; i++) {
      for (let j = Math.floor(z / TILE) - reach; j <= Math.floor(z / TILE) + reach; j++) {
        const key = `${i}_${j}`;
        if (available.has(key) && !loaded.has(key)) jobs.push(fetchTile(key).then((d) => loaded.has(key) || loaded.set(key, buildTile(key, d))));
      }
    }
    await Promise.all(jobs);
  }

  // ------------------------------------------------------------ fixed scenery
  const major = base.major.map(([w, name, bridge, flat]) => ({ w: w / 10, name, bridge, pts: pairs(flat) }));
  const router = makeRouter(major.map((r) => r.pts));

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: tex.ground, roughness: 1 }),
  );
  tex.ground.repeat.set(5000, 5000);
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  scene.add(ground);

  const toShape = (p) => p.map(([x, z]) => new THREE.Vector2(x, -z));
  const shapes = waters.map((p) => {
    const s = new THREE.Shape(toShape(p));
    s.holes = holes.filter((h) => inPolygon(p, h[0][0], h[0][1])).map((h) => new THREE.Path(toShape(h)));
    return s;
  });
  tex.ripples.repeat.set(1 / 45, 1 / 45);
  const water = new THREE.Mesh(
    new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x5c7468, roughness: 0.12, metalness: 0.55, normalMap: tex.ripples,
      normalScale: new THREE.Vector2(0.6, 0.6), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  );
  water.position.y = 0.01;
  water.receiveShadow = true;
  scene.add(water);

  // ----- railway
  const rails = base.rails.map((r) => pairs(r));
  const ballast = new Mesh(), steel = new Mesh();
  const track = (pts) => {
    ribbon(ballast, pts, 4.2, 0.11, new THREE.Color('#8a7a68'));
    for (const o of [-0.85, 0.85]) ribbon(steel, pts, 0.14, 0.2, new THREE.Color('#77787d'), o);
  };
  rails.forEach(track);

  // ------------------------------------------------------------ places
  const places = PLACES.map((def) => {
    const spot = base.spots[def.id];
    const at = spot && !def.station ? { x: spot[0], z: spot[1] } : project(...def.at);
    return { ...def, target: at };
  });
  const SIZE = { diamond_bourse: 2.6, station: 1.7, terminal: 2, castle: 1.4, textile_market: 1.5, temple: 1.2, science_centre: 1.4, gopi_talav: 1.6, busdepot: 1.5 };

  // roads near every place must be stamped before we choose where landmarks stand
  const near = await Promise.all(places.map(async (p) => {
    const list = [];
    const ci = Math.floor(p.target.x / TILE), cj = Math.floor(p.target.z / TILE);
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        const data = await fetchTile(`${i}_${j}`);
        for (const [w, name, bridge, flat] of data.r) list.push({ w: w / 10, name, bridge, pts: pairs(flat) });
      }
    }
    for (const r of list) stampRoad(r.pts, r.w);
    return list;
  }));

  const open = (x, z, r) => {
    for (let dx = -r; dx <= r; dx += 4) for (let dz = -r; dz <= r; dz += 4) if (cellAt(x + dx, z + dz) !== LAND) return false;
    return true;
  };
  const findSpot = (x, z, r) => {
    for (let d = 0; d < 500; d += 8) {
      const steps = Math.max(1, Math.round((d * 6.283) / 16));
      for (let k = 0; k < steps; k++) {
        const px = x + Math.cos((k / steps) * 6.283) * d, pz = z + Math.sin((k / steps) * 6.283) * d;
        if (open(px, pz, r)) return { x: px, z: pz };
      }
    }
    return { x, z };
  };
  const nearestRoad = (list, x, z, min = 6) => {
    let best = null;
    for (const r of list) {
      if (r.w < min) continue;
      for (let i = 0; i < r.pts.length; i++) {
        const d = Math.hypot(r.pts[i][0] - x, r.pts[i][1] - z);
        if (!best || d < best.d) best = { d, x: r.pts[i][0], z: r.pts[i][1], road: r, i };
      }
    }
    return best;
  };
  const add = (object, x, z, rot = 0, s = 1) => {
    object.position.set(x, 0, z);
    object.rotation.y = rot;
    object.scale.setScalar(s);
    scene.add(object);
    return object;
  };
  const vec = (x, z) => new THREE.Vector3(x, 0, z);
  const plazaMap = tex.paving.clone();
  plazaMap.repeat.set(16, 16);
  const plazaMat = std({ vertexColors: false, map: plazaMap, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  function forecourt(x, z, r, facing) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), plazaMat);
    disc.position.set(x, 0.035, z);
    disc.receiveShadow = true;
    scene.add(disc);
    const spots = [];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * 6.283;
      if (Math.cos(a - facing) > 0.6) continue; // keep the front open (angle measured from +Z)
      const px = x + Math.sin(a) * (r + 2), pz = z + Math.cos(a) * (r + 2);
      if (cellAt(px, pz) === LAND) spots.push([px, pz, k, 0.8 + hash(k, x) * 0.4]);
    }
    instances(scene, trunkGeo, trunkMat, spots);
    instances(scene, leafGeo, leafMat, spots);
  }
  let station = null;

  places.forEach((place, index) => {
    const roads = near[index], { x, z } = place.target;
    place.radius = 30;
    if (place.station) {
      // a straight stretch of platform track laid along the real line
      let best = null;
      for (const line of rails) {
        for (let i = 1; i < line.length; i++) {
          const mx = (line[i - 1][0] + line[i][0]) / 2, mz = (line[i - 1][1] + line[i][1]) / 2;
          const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
          const d = Math.hypot(mx - x, mz - z);
          if (len > 5 && (!best || d < best.d)) best = { d, x: mx, z: mz, dx: (line[i][0] - line[i - 1][0]) / len, dz: (line[i][1] - line[i - 1][1]) / len };
        }
      }
      const dir = vec(best.dx, best.dz);
      if (dir.z < 0) dir.negate();
      const side = vec(-dir.z, dir.x);
      if (side.x > 0) side.negate();
      const centre = vec(best.x, best.z);
      const along = (d, s) => centre.clone().addScaledVector(dir, d).addScaledVector(side, s);
      station = { centre, dir, side };
      for (let d = -250; d <= 250; d += 30) clearings.push({ x: along(d, 14).x, z: along(d, 14).z, r: 30 });
      const hall = along(0, 30), face = Math.atan2(side.x, side.z);
      add(spawn('station'), hall.x, hall.z, face, SIZE.station);
      const b = footprint('station');
      stampLandmark([[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([px, pz]) => [
        hall.x + (px * Math.cos(face) + pz * Math.sin(face)) * SIZE.station, hall.z + (-px * Math.sin(face) + pz * Math.cos(face)) * SIZE.station]));
      const plat = along(0, 5.4);
      add(spawn('platform'), plat.x, plat.z, Math.atan2(dir.x, dir.z) + (side.x * dir.z - side.z * dir.x > 0 ? 0 : Math.PI));
      track([-420, -200, 0, 260].map((d) => [along(d, 0).x, along(d, 0).z]));
      place.pos = along(0, 58);
      place.look = hall;
      clearings.push({ x: place.pos.x, z: place.pos.z, r: 14 });
    } else if (place.bridge) {
      let best = null;
      for (const r of major) {
        if (!r.bridge) continue;
        for (let i = 1; i < r.pts.length; i++) {
          const mx = (r.pts[i - 1][0] + r.pts[i][0]) / 2, mz = (r.pts[i - 1][1] + r.pts[i][1]) / 2;
          if (cellAt(mx, mz) !== ROAD || !waters.some((w) => inPolygon(w, mx, mz))) continue;
          const d = Math.hypot(mx - x, mz - z);
          if (!best || d < best.d) best = { d, x: mx, z: mz, rot: Math.atan2(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]) };
        }
      }
      best ||= { x, z, rot: 0 };
      const fx = Math.sin(best.rot), fz = Math.cos(best.rot);
      for (const k of [-70, 70]) add(spawn('cable_pylon'), best.x + fx * k, best.z + fz * k, best.rot, 1.3);
      // stay cables fanning from each pylon leg to the deck edges, deck
      // edge lights and red tip beacons — the bridge reads from far away
      {
        const px = fz, pz = -fx, pts = [], dots = [];
        for (const k of [-70, 70]) for (const side of [-9.5, 9.5]) {
          const tx = best.x + fx * k + px * side, tz = best.z + fz * k + pz * side;
          for (let d = 18; d <= 66; d += 8) for (const dir of [-1, 1]) {
            pts.push(tx, 40 - (66 - d) * 0.28, tz,
              best.x + fx * (k + dir * d) + px * side, 1.2, best.z + fz * (k + dir * d) + pz * side);
          }
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), glowMat(0xff4438, 0.95));
          beacon.position.set(tx, 42.5, tz); scene.add(beacon);
        }
        const cableGeo = new THREE.BufferGeometry();
        cableGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
        scene.add(new THREE.LineSegments(cableGeo,
          new THREE.LineBasicMaterial({ color: 0xf2e8d8, transparent: true, opacity: 0.55 })));
        for (let d = -150; d <= 150; d += 10) for (const side of [-9.5, 9.5])
          dots.push(best.x + fx * d + px * side, 1.7, best.z + fz * d + pz * side);
        const dotGeo = new THREE.BufferGeometry();
        dotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dots), 3));
        const deck = new THREE.Points(dotGeo, new THREE.PointsMaterial({ color: 0xffc98a, size: 2.4,
          transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        deck.material.userData.max = 0.9; landmarkGlowMats.push(deck.material);
        deck.frustumCulled = false; scene.add(deck);
      }
      place.pos = vec(best.x - fx * 40, best.z - fz * 40);
      place.look = vec(best.x + fx * 40, best.z + fz * 40);
      place.radius = 70;
    } else if (place.dock) {
      let found = null;
      for (let d = 0; d < 1500 && !found; d += 10) {
        for (let a = 0; a < 32 && !found; a++) {
          const c = Math.cos((a / 32) * 6.283), s = Math.sin((a / 32) * 6.283);
          if (cellAt(x + c * d, z + s * d) !== WATER) continue;
          for (let back = 6; back < 80; back += 3) {
            if (cellAt(x + c * (d - back), z + s * (d - back)) === LAND) {
              found = { x: x + c * (d - back), z: z + s * (d - back), wx: x + c * (d + 14), wz: z + s * (d + 14) };
              break;
            }
          }
        }
      }
      found ||= { x, z, wx: x, wz: z };
      place.pos = vec(found.x, found.z);
      place.water = vec(found.wx, found.wz);
      place.look = place.water;
      add(spawn('boat'), found.wx, found.wz, Math.atan2(found.wx - found.x, found.wz - found.z) + Math.PI / 2);
      clearings.push({ x: found.x, z: found.z, r: 14 });
    } else if (place.beach) {
      const shore = BEACH[place.id];
      const sand = new Mesh();
      ribbon(sand, shore.sand, 190, 0.04, new THREE.Color('#8b7a63'));
      const strip = new THREE.Mesh(sand.geometry(), std({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
      strip.receiveShadow = true;
      scene.add(strip);
      const [bx, bz] = shore.stand, [sx, sz] = shore.sea;
      const face = Math.atan2(sx - bx, sz - bz), ax = Math.cos(face), az = -Math.sin(face); // along the shore
      place.pos = vec(bx, bz);
      place.look = vec(sx, sz);
      add(spawn('stall'), bx + ax * 9, bz + az * 9, face + Math.PI, 1.2);
      add(spawn('vendor'), bx + ax * 9, bz + az * 9 + 0.5, face + Math.PI);
      for (let i = -12; i <= 13; i++) {
        const d = i * 12, out = 14 + (i & 1) * 20;
        if (Math.abs(d) < 14) continue;
        add(spawn(i % 3 ? 'umbrella' : 'palm'), bx + ax * d + Math.sin(face) * out, bz + az * d + Math.cos(face) * out, i);
      }
      clearings.push({ x: bx, z: bz, r: 180 });
      place.radius = 60;
    } else if (place.dish || place.shop || place.favourite) {
      // a themed building with its name over the door, set back from the nearest street
      const road = nearestRoad(roads, x, z, 4) || { x, z };
      const s = findSpot(road.x, road.z, 8);
      const rot = Math.atan2(road.x - s.x, road.z - s.z);
      const sn = Math.sin(rot), c = Math.cos(rot);
      const at = (px, pz) => [s.x + px * c + pz * sn, s.z - px * sn + pz * c];
      let box = { x: 4.6, back: -3, front: 3.3 }, sign = 4.75, object;
      if (place.shop === 'golf') { object = golfRange(); box = { x: 7, back: -5.6, front: 3.5 }; sign = 5.2; }
      else if (place.shop === 'trampoline') { object = trampolinePark(); box = { x: 7, back: -5.5, front: 3.5 }; sign = 5.6; }
      else if (place.dish) { object = eatery(place.dish); sign = 4.15; }
      else {
        object = spawn(place.model);
        const b = footprint(place.model);
        box = { x: b.max.x, back: b.min.z, front: b.max.z };
      }
      add(object, s.x, s.z, rot);
      venues.push(object);
      // the floor is walkable for play areas, solid for buildings
      const back = place.shop === 'golf' || place.shop === 'trampoline' ? box.back + 0.8 : 0.9;
      stampLandmark([at(-box.x, box.back), at(box.x, box.back), at(box.x, back), at(-box.x, back)]);
      const board = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ map: signTexture(place.name, place.favourite ? '#a5761b' : '#7a2f7a') }));
      neonMats.push(board.material);
      add(board, ...at(0, box.front + 0.1), rot);
      board.scale.set(place.dish ? 6.4 : 7.4, place.dish ? 1 : 1.25, 1);
      board.position.y = sign;
      const staff = at(1.9, 0);
      add(spawn(place.shop === 'golf' || place.shop === 'trampoline' ? 'man' : 'vendor'), staff[0], staff[1], rot);
      add(spawn('man'), ...at(-3.5, box.front + 0.2), rot + 2.3);
      add(spawn('woman'), ...at(3.9, box.front + 0.4), rot - 2.3);
      place.pos = vec(...at(0, box.front + 5));
      place.look = vec(s.x, s.z);
      place.radius = 11;
      const [vx, vz] = at(0, box.front + 13); // keep trees out of the view from the road
      clearings.push({ x: s.x, z: s.z, r: 13 }, { x: place.pos.x, z: place.pos.z, r: 9 }, { x: vx, z: vz, r: 9 });
    } else {
      const scale = SIZE[place.model] || 1;
      const b = footprint(place.model);
      const half = (Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * scale;
      const s = findSpot(x, z, Math.min(half, 60));
      const road = nearestRoad(roads, s.x, s.z) || { x: s.x, z: s.z + 50 };
      const rot = Math.atan2(road.x - s.x, road.z - s.z);
      add(spawn(place.model), s.x, s.z, rot, scale);
      if (place.model === 'clocktower') {
        // big readable faces on all four sides, hands on Surat time
        const faceMat = new THREE.MeshBasicMaterial({ map: clockFaceTexture() });
        neonMats.push(faceMat);
        for (let k = 0; k < 4; k++) {
          const a = rot + k * Math.PI / 2;
          const face = new THREE.Mesh(new THREE.CircleGeometry(2.35, 28), faceMat);
          face.position.set(s.x + Math.sin(a) * 2.72, 17.2, s.z + Math.cos(a) * 2.72);
          face.rotation.y = a; scene.add(face);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.14, 8, 28),
            new THREE.MeshStandardMaterial({ color: 0x3a241a, roughness: 0.7 }));
          rim.position.copy(face.position); rim.rotation.y = a; scene.add(rim);
        }
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), glowMat(0xffd27a, 0.9));
        beacon.position.set(s.x, 25.6, s.z); scene.add(beacon);
      } else if (place.model === 'castle') {
        // floodlit bastions + name board over the gate, so the fort
        // reads as the fort from across the river
        const c = Math.cos(rot), sn = Math.sin(rot);
        const at = (lx, lz) => [s.x + (lx * c + lz * sn) * scale, s.z + (-lx * sn + lz * c) * scale];
        for (const lx of [-17, 17]) for (const lz of [-15, 15]) {
          const [bx, bz] = at(lx, lz);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), glowMat(0xffb45e, 0.85));
          beacon.position.set(bx, 13.4 * scale, bz); scene.add(beacon);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 13, 12, 1, true), glowMat(0xffc98a, 0.07));
          cone.position.set(bx, 6.5, bz); scene.add(cone);
        }
        const board = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({
          map: signTexture('સુરતનો કિલ્લો · Surat Castle', '#7a3b1e'), side: THREE.DoubleSide }));
        neonMats.push(board.material);
        const [gx, gz] = at(0, 16.6);
        board.scale.set(15, 3.3, 1); board.position.set(gx, 8.6 * scale, gz); board.rotation.y = rot;
        scene.add(board);
      } else if (place.model === 'diamond_bourse') {
        // a ring of light around the plaza after dark
        const ring = new THREE.Mesh(new THREE.TorusGeometry(half + 7, 0.35, 6, 64).rotateX(Math.PI / 2),
          glowMat(0x9fe8ff, 0.55));
        ring.position.set(s.x, 0.5, s.z); scene.add(ring);
      }
      const c = Math.cos(rot), sn = Math.sin(rot);
      stampLandmark([[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]]
        .map(([px, pz]) => [s.x + (px * c + pz * sn) * scale, s.z + (-px * sn + pz * c) * scale]));
      const front = b.max.z * scale + 12 + half * 0.5;
      place.pos = vec(s.x + sn * front, s.z + c * front);
      place.look = vec(s.x, s.z);
      place.radius = Math.max(30, front);
      forecourt(s.x, s.z, half + 9, rot);
      clearings.push({ x: s.x, z: s.z, r: half + 6 }, { x: place.pos.x, z: place.pos.z, r: 12 });
    }
    place.node = router.nearest(place.pos.x, place.pos.z);
  });

  // ----- runway
  const a = vec(base.runway[0][0], base.runway[0][1]), b = vec(base.runway[1][0], base.runway[1][1]);
  if (a.z < b.z) { const t = a.clone(); a.copy(b); b.copy(t); } // land heading north-east
  ribbon(ballast, [[a.x, a.z], [b.x, b.z]], 46, 0.1, new THREE.Color('#4b4c50'));
  const runDir = b.clone().sub(a), runLen = runDir.length();
  runDir.normalize();
  for (let d = 30; d < runLen - 30; d += 50) {
    ribbon(steel, [[a.x + runDir.x * d, a.z + runDir.z * d], [a.x + runDir.x * (d + 25), a.z + runDir.z * (d + 25)]], 1, 0.14, white);
  }
  for (let d = 0; d <= runLen; d += 40) {
    const s = vec(a.x + runDir.x * d, a.z + runDir.z * d);
    clearings.push({ x: s.x, z: s.z, r: 70 });
  }
  for (const [mesh, n] of [[ballast, 6], [steel, 8]]) {
    const object = new THREE.Mesh(mesh.geometry(), std({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 }));
    object.receiveShadow = true;
    scene.add(object);
  }
  grids.clear(); // tiles stamp their own roads and buildings as they load

  return {
    base, places, router, major, station, cellAt, nodes, loaded, update, ready,
    runway: { a, b }, water, ripples: tex.ripples,
    areas: base.areas, names: base.names,
    signalTick,
    onDivider(x, z) {
      const key = `${Math.floor(x)},${Math.floor(z)}`;
      for (const t of loaded.values()) if (Math.abs(t.x - x) < TILE && Math.abs(t.z - z) < TILE && t.dividers.has(key)) return true;
      return false;
    },
    // is there a red or amber light just ahead of someone travelling this way?
    redLight(x, z, dx, dz) {
      for (const t of loaded.values()) {
        if (Math.abs(t.x - x) > TILE || Math.abs(t.z - z) > TILE) continue;
        for (const s of t.stops) {
          const facing = s.dx * dx + s.dz * dz;
          if (facing < 0.8) continue;
          const ahead = (s.x - x) * dx + (s.z - z) * dz;
          if (ahead < 0.3 || ahead > 3.5 || Math.abs((s.x - x) * dz - (s.z - z) * dx) > s.w / 2 + 0.5) continue;
          if (lightFor(s.phase, lightClock) !== 2) return true;
        }
      }
      return false;
    },
    setNight(amount) {
      // each facade family lights up differently — homes warm and patchy,
      // glass towers cooler, shops brightest of all
      const vary = [0.8, 1.15, 0.6, 1.35];
      windowMats.forEach((m, i) => { m.emissiveIntensity = amount * vary[i]; });
      lampGlowMat.opacity = Math.min(0.16, amount * 0.13);
      const k = Math.min(1, amount);
      for (const m of neonMats) m.color.setScalar(0.82 + k * 0.75); // signs turn neon
      for (const m of landmarkGlowMats) m.opacity = k * m.userData.max;
      // the Tapi darkens and picks up the city lights after sunset
      water.material.color.setRGB(0.36 - k * 0.2, 0.45 - k * 0.22, 0.41 - k * 0.12);
      water.material.emissive.setRGB(k * 0.05, k * 0.045, k * 0.02);
    },
    // monsoon: wet asphalt shines and darkens under the rain
    setWet(on) {
      for (const m of [mats.road, mats.lane, mats.oneway, mats.paving]) {
        m.roughness = on ? 0.32 : 0.92;
        m.metalness = on ? 0.12 : 0;
        m.envMapIntensity = on ? 1.7 : 1;
        m.color.set(on ? 0x8f9aa6 : 0xffffff);
      }
    },
    obstaclesNear(x, z) {
      const out = [];
      for (const t of loaded.values()) {
        if (Math.abs(t.x - x) > TILE || Math.abs(t.z - z) > TILE) continue;
        for (const o of t.obstacles) if (!o.gone && Math.abs(o.x - x) < 6 && Math.abs(o.z - z) < 6) out.push(o);
      }
      return out;
    },
  };
}
