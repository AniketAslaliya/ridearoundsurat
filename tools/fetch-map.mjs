// Downloads Surat's river, roads and railway from OpenStreetMap and writes a
// compact, scaled-down map to public/data/map.json. Data (c) OpenStreetMap contributors, ODbL.
import { writeFileSync, mkdirSync } from 'node:fs';

const BBOX = '21.070,72.690,21.235,72.860'; // south,west,north,east
const ORIGIN = { lat: 21.165, lon: 72.790 };
const SCALE = 0.36; // real metres -> game metres, so cross-city rides stay short

const query = `[out:json][timeout:180];
(
  way["highway"~"^(trunk|primary|secondary|tertiary)$"](${BBOX});
  way["railway"="rail"]["usage"="main"](${BBOX});
  way["waterway"="river"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["natural"="coastline"](${BBOX});
  way["aeroway"="runway"](${BBOX});
);
out geom;`;

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function download() {
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'ride-around-surat-map-builder' },
        body: new URLSearchParams({ data: query }),
      });
      if (res.ok) return await res.json();
      console.warn(url, res.status);
    } catch (e) { console.warn(url, e.message); }
  }
  throw new Error('All Overpass servers failed');
}

export function project(lat, lon) {
  const x = (lon - ORIGIN.lon) * 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180) * SCALE;
  const z = -(lat - ORIGIN.lat) * 110540 * SCALE;
  return [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
}

// Douglas-Peucker
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, az] = pts[0], [bx, bz] = pts[pts.length - 1];
  const len = Math.hypot(bx - ax, bz - az);
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, pz] = pts[i];
    const d = len ? Math.abs((bx - ax) * (az - pz) - (ax - px) * (bz - az)) / len : Math.hypot(px - ax, pz - az);
    if (d > max) { max = d; idx = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplify(pts.slice(idx), tol)];
}

// Join way segments end-to-end into closed rings (river multipolygons).
function stitch(segments) {
  const rings = [], pool = segments.map((s) => s.slice());
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (pool.length) {
    let ring = pool.pop();
    let grew = true;
    while (grew && !same(ring[0], ring.at(-1))) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        if (same(s[0], ring.at(-1))) ring = ring.concat(s.slice(1));
        else if (same(s.at(-1), ring.at(-1))) ring = ring.concat(s.slice(0, -1).reverse());
        else if (same(s.at(-1), ring[0])) ring = s.slice(0, -1).concat(ring);
        else if (same(s[0], ring[0])) ring = s.slice(1).reverse().concat(ring);
        else continue;
        pool.splice(i, 1); grew = true; break;
      }
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

const osm = await download();
const roads = [], rails = [], water = [], runways = [], riverLines = [];
const toPts = (geom) => geom.map((p) => project(p.lat, p.lon));
const WIDTH = { trunk: 13, primary: 11, secondary: 9, tertiary: 7.5 };

// Points shared by two roads are junctions; simplification must keep them.
const uses = new Map();
for (const el of osm.elements) {
  if (el.tags?.highway) for (const p of toPts(el.geometry)) uses.set(p.join(), (uses.get(p.join()) || 0) + 1);
}
function simplifyRoad(pts) {
  const out = [];
  let start = 0;
  for (let i = 1; i < pts.length; i++) {
    if (i === pts.length - 1 || uses.get(pts[i].join()) > 1) {
      out.push(...simplify(pts.slice(start, i + 1), 1.2).slice(out.length ? 1 : 0));
      start = i;
    }
  }
  return out;
}

for (const el of osm.elements) {
  const t = el.tags || {};
  if (el.type === 'relation') {
    for (const role of ['outer', 'inner']) {
      const segs = el.members.filter((m) => m.role === role && m.geometry).map((m) => toPts(m.geometry));
      for (const r of stitch(segs)) water.push({ hole: role === 'inner', p: simplify(r, 2) });
    }
  } else if (t.highway) {
    roads.push({ w: WIDTH[t.highway], b: t.bridge ? 1 : 0, n: t['name:en'] || t.name || '', p: simplifyRoad(toPts(el.geometry)) });
  } else if (t.railway) rails.push(simplify(toPts(el.geometry), 1.5));
  else if (t.aeroway) runways.push(toPts(el.geometry));
  else if (t.waterway) riverLines.push(simplify(toPts(el.geometry), 3));
  else if (t.natural === 'water') {
    const p = toPts(el.geometry);
    if (p.length > 3) water.push({ hole: false, p: simplify(p, 2) });
  }
}

mkdirSync('public/data', { recursive: true });
const out = { scale: SCALE, roads, rails, water, riverLines, runways };
writeFileSync('public/data/map.json', JSON.stringify(out));
console.log(`roads ${roads.length}, rails ${rails.length}, water ${water.length}, runways ${runways.length}, river lines ${riverLines.length}`);
