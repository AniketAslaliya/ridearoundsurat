// The living layer over the real streets: drifting clouds, bird flocks at
// dawn and dusk, golden dust in the air, boats working the Tapi, saree
// drapes and fabric rolls at the textile market, and a diamond sparkle
// over Mahidharpura. Everything is instanced or points, wraps around the
// rider, and costs almost nothing per frame.
import * as THREE from 'three';
import { spawn } from './assets.js';

const wrap = (v, size) => ((v % size) + size * 1.5) % size - size / 2;

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176, y = 100 + Math.random() * 56, r = 22 + Math.random() * 46;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SAREE = [0xc2185b, 0x00897b, 0xfb8c00, 0x3949ab, 0x8e24aa, 0xd81b60, 0x00acc1, 0xf9a825];

export function createAtmosphere(scene, city, { touch = false } = {}) {
  const group = new THREE.Group();
  scene.add(group);
  let glow = 0, timeName = 'morning';

  // ----- clouds: soft billboards that drift with the sea breeze
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const clouds = [];
  for (let i = 0; i < (touch ? 18 : 34); i++) {
    const s = new THREE.Sprite(cloudMat);
    const scale = 240 + Math.random() * 300;
    s.scale.set(scale, scale * 0.32, 1);
    s.position.set((Math.random() - 0.5) * 3600, 420 + Math.random() * 260, (Math.random() - 0.5) * 3600);
    group.add(s);
    clouds.push(s);
  }

  // ----- birds: three loose flocks circling, busiest at dawn and dusk
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.55, -1.1, 0.28, -0.35, 0, 0, -0.2,
    0, 0, 0.55, 0, 0, -0.2, 1.1, 0.28, -0.35,
  ], 3));
  birdGeo.computeVertexNormals();
  const birds = new THREE.InstancedMesh(birdGeo,
    new THREE.MeshBasicMaterial({ color: 0x2b2f38, side: THREE.DoubleSide }), 27);
  birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  birds.frustumCulled = false;
  group.add(birds);
  const flocks = [0, 1, 2].map((i) => ({
    cx: (i - 1) * 420, cz: (i % 2 ? -1 : 1) * 300, r: 130 + i * 55, h: 55 + i * 16,
    speed: (0.05 + i * 0.012) * (i % 2 ? -1 : 1), phase: i * 2.1,
  }));

  // ----- golden dust hanging in the air around the rider
  const MOTES = touch ? 160 : 340;
  const motePos = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 110;
    motePos[i * 3 + 1] = Math.random() * 14 + 0.4;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 110;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffd9a0, size: 0.14, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  // ----- boats working the Tapi past the riverfront
  const boats = [];
  const river = city.places.find((p) => p.id === 'river');
  if (river?.water) {
    const heading = Math.atan2(river.water.x - river.pos.x, river.water.z - river.pos.z);
    const along = { x: Math.cos(heading), z: -Math.sin(heading) }; // up/down the river
    for (let i = 0; i < 3; i++) {
      const boat = spawn('boat');
      boat.scale.setScalar(1.25);
      group.add(boat);
      boats.push({ boat, along, base: river.water, phase: i * 0.37, range: 150 + i * 45, speed: 0.016 + i * 0.004 });
    }
  }

  // ----- textile market: fabric rolls and sarees hung out to catch the eye
  const drape = (x, z, rot, colour, w = 2.4, h = 5.2) => {
    const geo = new THREE.PlaneGeometry(w, h, 6, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w + 0.5) * Math.PI * 3) * 0.16);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colour, side: THREE.DoubleSide, roughness: 0.85 }));
    mesh.position.set(x, h / 2 + 0.4, z);
    mesh.rotation.y = rot;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  const drapes = [];
  for (const id of ['textile', 'cloth']) {
    const place = city.places.find((p) => p.id === id);
    if (!place) continue;
    const rot = Math.atan2(place.look.x - place.pos.x, place.look.z - place.pos.z);
    const side = { x: Math.cos(rot), z: -Math.sin(rot) };
    const fwd = id === 'textile' ? 8 : 2.5; // toward the building, flanking the way in
    [-11.5, -8.2, -5.2, 5.2, 8.2, 11.5].forEach((off, i) => {
      const x = place.pos.x + side.x * off + Math.sin(rot) * fwd;
      const z = place.pos.z + side.z * off + Math.cos(rot) * fwd;
      drapes.push({ mesh: drape(x, z, rot, SAREE[i % SAREE.length]), phase: i * 0.8, base: rot });
    });
    // rolls of cloth stacked by the door
    const rollGeo = new THREE.CylinderGeometry(0.32, 0.32, 3.4, 10);
    for (let i = 0; i < 9; i++) {
      const roll = new THREE.Mesh(rollGeo, new THREE.MeshStandardMaterial({ color: SAREE[(i * 3) % SAREE.length], roughness: 0.8 }));
      const off = -13.5 - (i % 3) * 0.75;
      roll.position.set(
        place.pos.x + side.x * off + Math.sin(rot) * (fwd - 1 + Math.floor(i / 3) * 0.7),
        1.7, place.pos.z + side.z * off + Math.cos(rot) * (fwd - 1 + Math.floor(i / 3) * 0.7));
      roll.rotation.z = 0.16;
      roll.castShadow = true;
      group.add(roll);
    }
  }

  // ----- diamond sparkle over the bourse and the Mahidharpura workshop
  const sparkleMats = [];
  for (const id of ['diamond', 'polisher']) {
    const place = city.places.find((p) => p.id === id);
    if (!place) continue;
    const N = 90, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = place.look.x + (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = 4 + Math.random() * 26;
      pos[i * 3 + 2] = place.look.z + (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbdf3ff, size: 0.55, transparent: true, opacity: 0.5, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);
    sparkleMats.push(mat);
  }

  // ----- steam curling off the locho tawas and chai kettles at food spots
  const foodSpots = city.places.filter((p) => p.dish);
  const STEAM_PER = touch ? 7 : 12;
  const steamN = foodSpots.length * STEAM_PER;
  const steamPos = new Float32Array(steamN * 3);
  const steamSeed = new Float32Array(steamN * 2);
  for (let i = 0; i < steamN; i++) { steamSeed[i * 2] = Math.random(); steamSeed[i * 2 + 1] = 0.5 + Math.random() * 0.8; }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    color: 0xffffff, size: 1.7, transparent: true, opacity: 0.4, depthWrite: false,
    map: cloudTexture(), sizeAttenuation: true,
  });
  const steam = new THREE.Points(steamGeo, steamMat);
  steam.frustumCulled = false;
  group.add(steam);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), scale = new THREE.Vector3();

  let quality = 0;
  return {
    setTime(name) { timeName = name; },
    // performance tiers: thin the particle layers, drop birds/clouds last
    setQuality(tier) {
      quality = tier;
      const frac = [1, 0.6, 0.35][tier] ?? 1;
      motes.geometry.setDrawRange(0, Math.floor(motes.geometry.attributes.position.count * frac));
      steam.geometry.setDrawRange(0, Math.floor(steamN * frac));
      birds.visible = tier < 2;
      for (const c of clouds) c.visible = tier < 2;
    },
    update(focus, time, dt, lampGlow) {
      glow = lampGlow;
      // clouds drift in from the sea (west) and wrap around the rider
      cloudMat.opacity = 0.16 + 0.4 * Math.max(0, 1 - glow);
      cloudMat.color.set(timeName === 'sunset' ? 0xffc4a3 : timeName === 'night' ? 0x39466e : 0xffffff);
      for (const c of clouds) {
        c.position.x += dt * 3.2;
        c.position.x = focus.x + wrap(c.position.x - focus.x, 3600);
        c.position.z = focus.z + wrap(c.position.z - focus.z, 3600);
        // never let a billboard swallow the camera
        const dx = c.position.x - focus.x, dz = c.position.z - focus.z;
        const d = Math.hypot(dx, dz);
        if (d < 750) {
          const push = d > 1 ? 750 / d : 1;
          c.position.x = focus.x + (d > 1 ? dx * push : 750);
          c.position.z = focus.z + dz * push;
        }
      }
      // birds: dawn/dusk flocks, quieter at noon, gone at night
      const birdLife = timeName === 'night' ? 0 : timeName === 'noon' ? 0.45 : 1;
      birds.visible = birdLife > 0 && quality < 2;
      if (birds.visible) {
        let index = 0;
        for (const f of flocks) {
          const cx = focus.x + wrap(f.cx + time * 2.2 - focus.x, 1500);
          const cz = focus.z + wrap(f.cz - focus.z, 1500);
          for (let i = 0; i < 9; i++, index++) {
            const a = time * f.speed * 6.28 + f.phase + i * 0.16;
            const r = f.r + (i % 3) * 9 - 9;
            const flap = 0.75 + Math.sin(time * 9 + i * 1.7) * 0.45;
            e.set(0, -a + (f.speed > 0 ? 0 : Math.PI), 0);
            q.setFromEuler(e);
            v.set(cx + Math.cos(a) * r, f.h + Math.sin(time * 0.7 + i) * 3, cz + Math.sin(a) * r);
            m.compose(v, q, scale.set(1.5, flap * 1.5, 1.5));
            birds.setMatrixAt(index, m);
          }
        }
        birds.instanceMatrix.needsUpdate = true;
      }
      // dust catches the low sun; at noon and night it all but vanishes
      moteMat.opacity = timeName === 'sunset' ? 0.75 : timeName === 'morning' ? 0.45 : 0.08;
      motes.position.set(focus.x, 0, focus.z);
      motes.rotation.y = time * 0.008;
      // boats
      for (const b of boats) {
        const k = Math.sin(time * b.speed * 6.28 + b.phase * 6.28);
        const d = k * b.range;
        b.boat.position.set(b.base.x + b.along.x * d, Math.sin(time * 1.6 + b.phase * 9) * 0.09, b.base.z + b.along.z * d);
        const dir = Math.cos(time * b.speed * 6.28 + b.phase * 6.28) >= 0 ? 1 : -1;
        b.boat.rotation.y = Math.atan2(b.along.x * dir, b.along.z * dir);
        b.boat.rotation.z = Math.sin(time * 1.3 + b.phase * 7) * 0.02;
        b.boat.visible = Math.hypot(b.boat.position.x - focus.x, b.boat.position.z - focus.z) < 1100;
      }
      // sarees breathe in the breeze
      for (const d of drapes) d.mesh.rotation.y = d.base + Math.sin(time * 0.9 + d.phase) * 0.07;
      // diamonds twinkle harder after dark
      sparkleMats.forEach((mat, i) => {
        mat.opacity = (0.3 + glow * 0.55) * (0.65 + 0.35 * Math.sin(time * 3.1 + i * 2.4));
        mat.size = 0.45 + glow * 0.35;
      });
      // steam rises, curls sideways and thins out; only near spots cost anything
      steamMat.opacity = 0.3 + glow * 0.25;
      for (let s = 0; s < foodSpots.length; s++) {
        const p = foodSpots[s].pos;
        const nearSpot = Math.hypot(p.x - focus.x, p.z - focus.z) < 260;
        for (let i = 0; i < STEAM_PER; i++) {
          const idx = s * STEAM_PER + i, o = idx * 3;
          if (!nearSpot) { steamPos[o + 1] = -50; continue; }
          const life = (time * 0.14 * steamSeed[idx * 2 + 1] + steamSeed[idx * 2]) % 1;
          steamPos[o] = p.x + Math.sin(life * 9 + idx) * 0.55 * life + life * 1.6;
          steamPos[o + 1] = 1.6 + life * 5.2;
          steamPos[o + 2] = p.z + Math.cos(life * 7 + idx * 1.3) * 0.55 * life;
        }
      }
      steamGeo.attributes.position.needsUpdate = true;
    },
  };
}
