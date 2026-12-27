"""Turns open map data for Surat into small tiles the game streams as you ride.

Sources (downloaded into cache/ on first run):
  * buildings: Overture Maps (OpenStreetMap, Google Open Buildings, Microsoft) - ODbL
  * roads, water, rail, names: OpenStreetMap - ODbL

Run:  .venv-data\\Scripts\\python tools\\build_city.py
Needs: pip install overturemaps shapely
"""
import json
import math
import os
import subprocess
import sys
import urllib.parse
import urllib.request
import zlib
from collections import defaultdict

import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Point, Polygon

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache")
OUT = os.path.join(ROOT, "public", "city")
S, W, N, E = 21.070, 72.690, 21.250, 72.900
LAT0, LON0 = 21.165, 72.790
TILE = 400  # metres

KX = 111320 * math.cos(math.radians(LAT0))
KZ = 110540


def xz(lat, lon):
    return ((lon - LON0) * KX, -(lat - LAT0) * KZ)


def overpass(name, body, verbosity="tags geom"):
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        query = f"[out:json][timeout:240];({body});out {verbosity};"
        req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                                     urllib.parse.urlencode({"data": query}).encode(),
                                     {"User-Agent": "ride-around-surat-map-builder"})
        with urllib.request.urlopen(req, timeout=300) as res, open(path, "wb") as f:
            f.write(res.read())
    with open(path, encoding="utf-8") as f:
        return json.load(f)["elements"]


def fetch():
    os.makedirs(CACHE, exist_ok=True)
    box = f"({S},{W},{N},{E})"
    osm = overpass("osm.json", f"""
      way["highway"]{box};
      node["place"~"suburb|neighbourhood|quarter|village|locality"]{box};
      nwr["name"]["amenity"]{box}; nwr["name"]["tourism"]{box}; nwr["name"]["historic"]{box};
      nwr["name"]["shop"]{box}; way["name"]["building"]{box}; nwr["name"]["leisure"]{box};
      nwr["name"]["railway"="station"]{box};""")
    geo = overpass("geo.json", f"""
      way["natural"="water"]{box}; relation["natural"="water"]{box};
      way["railway"="rail"]{box}; way["aeroway"="runway"]{box};""", "geom")
    parquet = os.path.join(CACHE, "buildings.parquet")
    if not os.path.exists(parquet):
        exe = os.path.join(os.path.dirname(sys.executable), "overturemaps")
        subprocess.run([exe, "download", f"--bbox={W},{S},{E},{N}", "-f", "geoparquet",
                        "--type=building", "-o", parquet], check=True)
    return osm, geo, parquet


def stitch(segments):
    """Join way pieces into closed rings (river multipolygons)."""
    pool, rings = [list(s) for s in segments], []
    while pool:
        ring = pool.pop()
        grew = True
        while grew and ring[0] != ring[-1]:
            grew = False
            for i, s in enumerate(pool):
                if s[0] == ring[-1]:
                    ring += s[1:]
                elif s[-1] == ring[-1]:
                    ring += s[::-1][1:]
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = s[::-1][:-1] + ring
                else:
                    continue
                pool.pop(i)
                grew = True
                break
        if len(ring) > 3:
            rings.append(ring)
    return rings


def pts(geometry):
    return [xz(p["lat"], p["lon"]) for p in geometry]


def flat(points):
    return [round(v) for p in points for v in p]


WIDTH = {"trunk": 15, "trunk_link": 8, "primary": 13, "primary_link": 7, "secondary": 11, "secondary_link": 7,
         "tertiary": 9, "tertiary_link": 6, "unclassified": 7, "residential": 6, "living_street": 5,
         "service": 4, "busway": 7, "pedestrian": 4, "track": 3.5}
MAJOR = {"trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary",
         "tertiary_link", "unclassified"}


def floors_for(area, seed, x, z):
    """Surat rarely records heights, so estimate storeys from the footprint."""
    r = (seed % 1000) / 1000
    west = x < -500  # Vesu, Piplod, Adajan: newer high-rise belt
    if area < 45:
        return 1 + int(r * 2)
    if area < 140:
        return 2 + int(r * 2.6)
    if area < 450:
        if west and r > .7:
            return 7 + seed % 6
        return 2 + int(r * 4)
    if area < 1400:
        if west and r > .45:
            return 8 + seed % 7
        return 3 + int(r * 4)
    return 2 if r < .8 else 4


def main():
    osm, geo, parquet = fetch()
    tiles = defaultdict(lambda: {"b": [], "r": [], "s": []})
    key = lambda x, z: (math.floor(x / TILE), math.floor(z / TILE))

    # ---- names
    names, name_ids = [], {}

    def name_id(n):
        if not n:
            return -1
        if n not in name_ids:
            name_ids[n] = len(names)
            names.append(n)
        return name_ids[n]

    # ---- roads
    major, road_lines = [], []
    for el in osm:
        tags = el.get("tags", {})
        cls = tags.get("highway")
        if el["type"] != "way" or cls not in WIDTH:
            continue
        width = WIDTH[cls]
        lanes = tags.get("lanes", "")
        if lanes.isdigit():
            width = max(width, min(int(lanes), 6) * 3.2)
        bridge = 1 if tags.get("bridge") not in (None, "no") else 0
        name = name_id(tags.get("name:en") or tags.get("name"))
        line = pts(el["geometry"])
        if len(line) < 2:
            continue
        rec = [round(width * 10), name, bridge]
        if cls in MAJOR:
            major.append(rec + [flat(line)])
        # split into per-tile runs so a tile only draws its own stretch
        run, at = [line[0]], None
        for a, b in zip(line, line[1:]):
            k = key((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if at is not None and k != at:
                tiles[at]["r"].append(rec + [flat(run)])
                run = [a]
            at = k
            run.append(b)
        tiles[at]["r"].append(rec + [flat(run)])
        road_lines.append(LineString(line))

    # ---- buildings (stored in decimetres)
    table = pq.read_table(parquet, columns=["geometry", "height", "num_floors", "id"])
    geoms = shapely.from_wkb(table.column("geometry").to_numpy(zero_copy_only=False))
    heights = table.column("height").to_pylist()
    levels = table.column("num_floors").to_pylist()
    ids = table.column("id").to_pylist()
    count = 0
    for g, h, f, ident in zip(geoms, heights, levels, ids):
        for poly in getattr(g, "geoms", [g]):
            if poly.geom_type != "Polygon":
                continue
            ring = Polygon([xz(lat, lon) for lon, lat in poly.exterior.coords]).simplify(.8)
            if ring.geom_type != "Polygon" or ring.area < 14:
                continue
            ring = shapely.geometry.polygon.orient(ring, 1.0)
            p = list(ring.exterior.coords)[:-1]
            if len(p) < 3 or len(p) > 60:
                continue
            c = ring.centroid
            seed = zlib.crc32(ident.encode())
            floors = f or (round(h / 3.1) if h else floors_for(ring.area, seed, c.x, c.y))
            tiles[key(c.x, c.y)]["b"].append([max(1, min(int(floors), 30)), seed % 9973, flat([(x * 10, z * 10) for x, z in p])])
            count += 1

    # ---- shop and place signs, areas
    areas, pois = [], []
    for el in osm:
        tags = el.get("tags", {})
        n = tags.get("name:en") or tags.get("name")
        if not n or "highway" in tags:
            continue
        if el["type"] == "node":
            x, z = xz(el["lat"], el["lon"])
        elif el.get("geometry"):
            g = pts(el["geometry"])
            x, z = sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g)
        else:
            continue
        if "place" in tags:
            areas.append([n, round(x), round(z)])
        else:
            pois.append([n, x, z, tags])
            if len(n) <= 34:
                tiles[key(x, z)]["s"].append([n, round(x), round(z)])

    # ---- water, rail, runway
    water, holes, rails, runway = [], [], [], []
    for el in geo:
        tags = el.get("tags", {})
        if el["type"] == "relation":
            for role, into in (("outer", water), ("inner", holes)):
                segs = [pts(m["geometry"]) for m in el["members"] if m.get("role") == role and m.get("geometry")]
                into += [flat(LineString(r).simplify(2).coords) for r in stitch(segs)]
        elif tags.get("natural") == "water":
            p = pts(el["geometry"])
            if len(p) > 3:
                water.append(flat(LineString(p).simplify(2).coords))
        elif tags.get("railway"):
            rails.append(flat(LineString(pts(el["geometry"])).simplify(1).coords))
        elif tags.get("aeroway"):
            runway += pts(el["geometry"])
    ends = max(((a, b) for a in runway for b in runway), key=lambda ab: math.dist(*ab))

    # ---- where the favourite spots really are, according to the map
    def lookup(words, near, limit=2500):
        target = xz(*near)
        hits = [(math.dist((x, z), target), n, x, z) for n, x, z, _ in pois
                if any(w in n.lower() for w in words) and math.dist((x, z), target) < limit]
        return min(hits) if hits else None

    wanted = {
        "castle": (["surat castle", "surat fort", "old fort"], (21.1958, 72.8183), 600),
        "clock": (["clock tower"], (21.1990, 72.8340), 1500),
        "gopi": (["gopi talav", "gopi lake", "gopi talaw"], (21.1893, 72.8290), 1500),
        "temple": (["ambika niketan"], (21.1785, 72.7935), 2500),
        "science": (["science cent"], (21.1710, 72.7925), 2000),
        "diamond": (["diamond bourse", "diamond burse"], (21.1135, 72.7925), 3000),
        "dumas": (["dumas beach"], (21.0795, 72.7130), 3000),
        "textile": (["textile market"], (21.1885, 72.8425), 900),
        "station": (["surat"], (21.2051, 72.8411), 250),
    }
    spots = {}
    for ident, (words, near, limit) in wanted.items():
        hit = lookup(words, near, limit)
        if hit:
            spots[ident] = [round(hit[2]), round(hit[3])]
            print(f"  {ident:8s} -> {hit[1]!r}, {hit[0]:.0f} m from my estimate")
        else:
            print(f"  {ident:8s} -> not named in the map, keeping estimate")

    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        os.remove(os.path.join(OUT, old))
    size = 0

    def dump(name, data):
        nonlocal size
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
            json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)
            size += fh.tell()

    for (i, j), t in tiles.items():
        dump(f"{i}_{j}.json", t)
    dump("base.json", {"tile": TILE, "names": names, "tiles": [f"{i}_{j}" for i, j in tiles], "major": major,
                       "water": water, "holes": holes, "rails": rails, "runway": [flat([ends[0]]), flat([ends[1]])],
                       "areas": areas, "spots": spots, "buildings": count})
    print(f"{count} buildings, {len(road_lines)} streets, {len(names)} street names, "
          f"{len(tiles)} tiles, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
