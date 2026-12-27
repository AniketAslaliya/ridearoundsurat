// Surat's food: what each dish looks like, and the places that serve it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spawn } from './assets.js';

const materials = new Map();
function mat(color, { glow = 0, metal = 0, rough = 0.6 } = {}) {
  const key = `${color}_${glow}_${metal}_${rough}`;
  if (!materials.has(key)) {
    materials.set(key, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: glow ? color : 0, emissiveIntensity: glow }));
  }
  return materials.get(key);
}
function put(group, geo, color, x, y, z, extra) {
  const m = new THREE.Mesh(geo, mat(color, extra));
  m.position.set(x, y, z);
  group.add(m);
  return m;
}
const box = (g, w, h, d, color, x, y, z, extra) => put(g, new THREE.BoxGeometry(w, h, d), color, x, y, z, extra);
const cyl = (g, r1, r2, h, color, x, y, z, extra, n = 20) => put(g, new THREE.CylinderGeometry(r1, r2, h, n), color, x, y, z, extra);
const ball = (g, r, color, x, y, z, extra) => put(g, new THREE.SphereGeometry(r, 12, 9), color, x, y, z, extra);

// small repeatable scatter, so a dish looks the same every time
const scatter = (n, radius, fn) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = radius * Math.sqrt((i + 0.5) / n);
    fn(Math.cos(a) * r, Math.sin(a) * r, i);
  }
};

const plate = (g, color = 0xd8dde0) => {
  cyl(g, 0.3, 0.24, 0.03, color, 0, 0.015, 0, { metal: 0.7, rough: 0.3 });
  put(g, new THREE.TorusGeometry(0.29, 0.012, 6, 30).rotateX(Math.PI / 2), color, 0, 0.033, 0, { metal: 0.7, rough: 0.3 });
};
const chutney = (g, x, z, color = 0x3e8f3a) => {
  cyl(g, 0.065, 0.045, 0.06, 0xc9ced2, x, 0.06, z, { metal: 0.7, rough: 0.3 });
  cyl(g, 0.055, 0.055, 0.01, color, x, 0.09, z);
};

// every dish is about 0.6 m across and sits on y = 0
const DRAW = {
  locho(g) {
    plate(g);
    scatter(16, 0.14, (x, z, i) => ball(g, 0.055 + (i % 3) * 0.01, i % 4 ? 0xf2c53d : 0xe9b12a, x - 0.02, 0.07 + (i % 2) * 0.025, z));
    scatter(60, 0.15, (x, z) => box(g, 0.035, 0.006, 0.006, 0xe0891f, x - 0.02, 0.15, z).rotateY(x * 40));
    scatter(14, 0.13, (x, z) => ball(g, 0.012, 0x3e8f3a, x - 0.02, 0.16, z));
    chutney(g, 0.19, 0.09);
  },
  khaman(g) {
    plate(g);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) box(g, 0.11, 0.08, 0.11, 0xf5cd3a, i * 0.12 - 0.14, 0.075, j * 0.12 - 0.13);
    }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) box(g, 0.11, 0.08, 0.11, 0xf8d545, i * 0.12 - 0.08, 0.158, j * 0.12 - 0.07);
    scatter(28, 0.16, (x, z) => ball(g, 0.009, 0x2b1d12, x - 0.02, 0.205, z));
    cyl(g, 0.012, 0.022, 0.12, 0x4c9a35, 0.19, 0.08, -0.08).rotation.z = 1.2;
    chutney(g, 0.19, 0.09);
  },
  coco(g) {
    cyl(g, 0.15, 0.11, 0.44, 0x6b3f26, 0, 0.23, 0, { rough: 0.25 });
    cyl(g, 0.155, 0.152, 0.03, 0xdfeef2, 0, 0.465, 0, { metal: 0.4, rough: 0.15 });
    ball(g, 0.095, 0x4a2a18, 0.02, 0.49, 0);
    scatter(16, 0.11, (x, z) => box(g, 0.02, 0.012, 0.02, 0x23130a, x, 0.53, z));
    cyl(g, 0.012, 0.012, 0.42, 0xe5226b, 0.07, 0.6, 0).rotation.z = -0.3;
  },
  coffee(g) {
    cyl(g, 0.22, 0.17, 0.025, 0xf3eee2, 0, 0.012, 0);
    cyl(g, 0.15, 0.11, 0.2, 0xf8f4ea, 0, 0.12, 0, { rough: 0.3 });
    cyl(g, 0.135, 0.135, 0.01, 0x7a4e2d, 0, 0.222, 0);
    ball(g, 0.04, 0xe9d3ae, -0.02, 0.21, 0.01);
    ball(g, 0.033, 0xe9d3ae, 0.03, 0.212, -0.02);
    put(g, new THREE.TorusGeometry(0.065, 0.017, 8, 20), 0xf8f4ea, 0.17, 0.12, 0);
  },
  ghari(g) {
    box(g, 0.6, 0.07, 0.42, 0xa3232b, 0, 0.035, 0);
    box(g, 0.56, 0.015, 0.38, 0xffd56a, 0, 0.076, 0, { metal: 0.6, rough: 0.3 });
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const x = i * 0.18 - 0.18, z = j * 0.17 - 0.085;
        cyl(g, 0.055, 0.075, 0.075, 0xf6e7b8, x, 0.12, z);
        for (const k of [-0.02, 0.02]) box(g, 0.035, 0.008, 0.012, 0x6f9a3a, x + k, 0.163, z + k / 2);
      }
    }
  },
  ponk(g) {
    plate(g, 0xb98a5e);
    scatter(120, 0.19, (x, z, i) => ball(g, 0.017, [0x8fae3c, 0xa6c24e, 0x76983a][i % 3], x, 0.055 + Math.max(0, 0.09 - Math.hypot(x, z) * 0.45) * (i % 3) / 2, z));
    scatter(26, 0.08, (x, z) => box(g, 0.02, 0.006, 0.006, 0xf0a22a, x, 0.16, z).rotateY(z * 50));
  },
  alupuri(g) {
    plate(g);
    cyl(g, 0.22, 0.2, 0.03, 0xc98a2b, 0, 0.05, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283;
      ball(g, 0.075, 0xdca04a, Math.cos(a) * 0.12, 0.09, Math.sin(a) * 0.12).scale.y = 0.55;
    }
    scatter(34, 0.14, (x, z, i) => ball(g, 0.014, [0xf3ead2, 0x3e8f3a, 0xc9372c][i % 3], x, 0.135, z));
  },
  bhajiya(g) {
    cyl(g, 0.29, 0.29, 0.012, 0xe9e2d4, 0, 0.006, 0);
    scatter(17, 0.17, (x, z, i) => {
      const b = put(g, new THREE.DodecahedronGeometry(0.06 + (i % 3) * 0.008), [0xc9822a, 0xb86f1f, 0xd99433][i % 3], x, 0.06 + (i < 6 ? 0.07 : 0), z, { rough: 0.9 });
      b.rotation.set(i, i * 2, i * 3);
    });
    cyl(g, 0.012, 0.02, 0.17, 0x3e8f3a, 0.2, 0.06, 0.1).rotation.z = 1.35;
  },
  thali(g) {
    plate(g);
    cyl(g, 0.3, 0.3, 0.012, 0xc9ced2, 0, 0.03, 0, { metal: 0.75, rough: 0.3 });
    [0xc9372c, 0xf4be2c, 0x3e8f3a, 0xf8f4ea].forEach((c, i) => chutney(g, Math.cos(i * 0.9 + 3.6) * 0.19, Math.sin(i * 0.9 + 3.6) * 0.19, c));
    scatter(40, 0.08, (x, z) => ball(g, 0.016, 0xf8f6ee, x + 0.06, 0.055, z + 0.09));
    for (let i = 0; i < 3; i++) cyl(g, 0.1, 0.1, 0.012, 0xd9a35a, -0.11, 0.05 + i * 0.014, 0.08);
  },
  paratha(g) {
    plate(g);
    for (let i = 0; i < 3; i++) cyl(g, 0.2, 0.2, 0.02, 0xd59b4a, i * 0.015 - 0.04, 0.045 + i * 0.022, 0);
    scatter(16, 0.17, (x, z) => cyl(g, 0.018, 0.018, 0.004, 0x8a5320, x - 0.01, 0.1, z));
    box(g, 0.07, 0.035, 0.07, 0xfff3b0, -0.02, 0.12, 0);
    chutney(g, 0.2, 0.09, 0xf8f4ea);
  },
  angoori(g) {
    cyl(g, 0.3, 0.2, 0.11, 0x8a5a3a, 0, 0.065, 0, { metal: 0.6, rough: 0.35 });
    cyl(g, 0.28, 0.28, 0.012, 0xd96a1f, 0, 0.123, 0);
    scatter(11, 0.18, (x, z) => ball(g, 0.055, 0xf7d98a, x, 0.155, z));
    scatter(60, 0.2, (x, z) => box(g, 0.05, 0.006, 0.006, 0xfff1c4, x, 0.205, z).rotateY(z * 40));
    scatter(14, 0.18, (x, z) => ball(g, 0.012, 0x3e8f3a, x, 0.215, z));
  },
  pizza(g) {
    cyl(g, 0.3, 0.3, 0.015, 0x7a4e2d, 0, 0.008, 0);
    cyl(g, 0.26, 0.26, 0.028, 0xd9a35a, 0, 0.03, 0);
    put(g, new THREE.TorusGeometry(0.245, 0.028, 8, 30).rotateX(Math.PI / 2), 0xc98a3a, 0, 0.048, 0);
    cyl(g, 0.22, 0.22, 0.006, 0xc9372c, 0, 0.047, 0);
    scatter(11, 0.18, (x, z) => cyl(g, 0.045, 0.045, 0.01, 0xf8f1d2, x, 0.053, z));
    scatter(9, 0.16, (x, z, i) => ball(g, 0.022, 0x2f7d32, x + 0.03, 0.062, z - 0.02).scale.set(1.4, 0.25, 0.8));
  },
  khavsa(g) {
    cyl(g, 0.28, 0.17, 0.12, 0xf3eee2, 0, 0.07, 0);
    cyl(g, 0.26, 0.26, 0.012, 0xe3a52c, 0, 0.128, 0);
    scatter(30, 0.17, (x, z) => put(g, new THREE.TorusGeometry(0.035, 0.007, 5, 10, 4), 0xf6e29a, x, 0.145, z).rotation.set(1.5, x * 30, z * 30));
    scatter(16, 0.13, (x, z, i) => box(g, 0.02, 0.02, 0.05, [0xb86f1f, 0x3e8f3a, 0xf8f4ea][i % 3], x, 0.17, z).rotateY(i));
  },
  rasawala(g) {
    cyl(g, 0.28, 0.18, 0.12, 0xc9ced2, 0, 0.07, 0, { metal: 0.6, rough: 0.3 });
    cyl(g, 0.26, 0.26, 0.012, 0xd9a21f, 0, 0.128, 0);
    scatter(9, 0.15, (x, z, i) => box(g, 0.1, 0.07, 0.1, 0xf5cd3a, x, 0.15, z).rotateY(i));
    scatter(22, 0.16, (x, z, i) => ball(g, 0.012, i % 2 ? 0x3e8f3a : 0xf0a22a, x, 0.195, z));
  },
  dhokla(g) {
    plate(g);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const x = i * 0.13 - 0.14, z = j * 0.14 - 0.07;
        box(g, 0.11, 0.075, 0.11, 0xf8f1d2, x, 0.072, z);
        scatter(5, 0.04, (a, b) => ball(g, 0.008, 0xc9372c, x + a, 0.113, z + b));
      }
    }
    chutney(g, 0.19, 0.11);
  },
  frankie(g) {
    plate(g);
    for (const [z, turn] of [[-0.07, 0.1], [0.08, -0.12]]) {
      cyl(g, 0.065, 0.065, 0.4, 0xd59b4a, 0, 0.1, z).rotation.set(0, turn, Math.PI / 2);
      cyl(g, 0.069, 0.069, 0.17, 0xe9e2d4, -0.12, 0.1, z - turn * 0.05).rotation.set(0, turn, Math.PI / 2);
      scatter(8, 0.04, (a, b, i) => ball(g, 0.014, [0x3e8f3a, 0xc9372c, 0xf4be2c][i % 3], 0.21 + a * 0.5, 0.1 + b, z + a));
    }
  },
  khamni(g) {
    plate(g);
    scatter(150, 0.17, (x, z, i) => box(g, 0.022, 0.022, 0.022, i % 3 ? 0xf2c53d : 0xe9b12a, x, 0.05 + Math.max(0, 0.12 - Math.hypot(x, z) * 0.7) * ((i % 4) / 3), z).rotateY(i));
    scatter(30, 0.11, (x, z) => box(g, 0.035, 0.006, 0.006, 0xf6e29a, x, 0.18, z).rotateY(x * 60));
    scatter(20, 0.12, (x, z) => ball(g, 0.012, 0xa3232b, x, 0.17, z));
  },
  nankhatai(g) {
    box(g, 0.6, 0.06, 0.42, 0x2763b8, 0, 0.03, 0);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const x = i * 0.135 - 0.2, z = j * 0.12 - 0.12;
        cyl(g, 0.045, 0.058, 0.05, 0xe2b06a, x, 0.085, z, { rough: 0.9 });
        ball(g, 0.014, 0x6f9a3a, x, 0.112, z);
      }
    }
  },
  undhiyu(g) {
    cyl(g, 0.28, 0.19, 0.14, 0x9c5b3c, 0, 0.08, 0, { rough: 0.9 });
    cyl(g, 0.26, 0.26, 0.012, 0x6d7a24, 0, 0.148, 0);
    scatter(26, 0.19, (x, z, i) => ball(g, 0.038, [0x8fae3c, 0xd99433, 0xb86f1f, 0x6f9a3a, 0x7a4e2d][i % 5], x, 0.165 + (i % 3) * 0.012, z).scale.y = 0.75);
  },
  egg(g) {
    plate(g);
    cyl(g, 0.21, 0.21, 0.025, 0xf4be2c, -0.02, 0.05, 0);
    for (const [x, z] of [[-0.09, -0.04], [0.06, 0.05]]) {
      cyl(g, 0.09, 0.09, 0.015, 0xf8f6ee, x, 0.068, z);
      ball(g, 0.038, 0xf0a22a, x, 0.08, z).scale.y = 0.6;
    }
    scatter(20, 0.17, (x, z, i) => ball(g, 0.01, i % 2 ? 0x3e8f3a : 0xc9372c, x, 0.085, z));
  },
};

export function dishModel(kind) {
  const group = new THREE.Group();
  (DRAW[kind] || DRAW.thali)(group);
  return group;
}

// merge everything sharing a material, so a whole building costs a few draw calls
export function bake(group) {
  group.updateMatrixWorld(true);
  const lists = new Map(), inverse = group.matrixWorld.clone().invert();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    if (!lists.has(o.material)) lists.set(o.material, []);
    lists.get(o.material).push(geo);
  });
  const out = new THREE.Group();
  for (const [material, geos] of lists) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

const STYLE = {
  locho: [0x1f9e9a, 0xf4be2c], khaman: [0xf4be2c, 0x2e8b57], coco: [0x5a3624, 0xf3e3c8], coffee: [0x34271f, 0xd9b77c],
  ghari: [0x8d1f2d, 0xffc629], ponk: [0x567d2e, 0xf3e3c8], alupuri: [0xc9372c, 0xf4be2c], bhajiya: [0x2763b8, 0xf4be2c],
  thali: [0x7a2e3a, 0xffc629], paratha: [0xb5613f, 0xf3e3c8],
  pizza: [0x2f5d46, 0xf3e3c8], khavsa: [0x1f6f8b, 0xf3e3c8], rasawala: [0xe8792b, 0xf3e3c8], dhokla: [0x2e8b57, 0xf6f1e6], frankie: [0xd94c82, 0xf4be2c],
  khamni: [0x6d3fa0, 0xffc629], nankhatai: [0x2763b8, 0xf3e3c8], undhiyu: [0x4f6b23, 0xd9b77c], egg: [0x3b3b44, 0xf4be2c],
};

// An open-fronted eatery facing +Z: 9 m wide, counter, awning, tables and a giant dish on the roof.
export function eatery(dish) {
  const [main, trim] = STYLE[dish] || STYLE.thali;
  const g = new THREE.Group();
  box(g, 9, 0.16, 6.4, 0xb9ab95, 0, 0.08, 0.2);
  box(g, 9, 4.2, 0.3, main, 0, 2.1, -2.8);
  for (const x of [-4.35, 4.35]) box(g, 0.3, 4.2, 4, main, x, 2.1, -0.95);
  box(g, 9.2, 0.35, 4.6, trim, 0, 4.35, -0.8);
  box(g, 9.2, 0.6, 0.2, main, 0, 4.7, 1.5);
  // striped awning
  for (let i = 0; i < 12; i++) box(g, 0.77, 0.08, 1.9, i % 2 ? main : 0xf6f1e6, -4.235 + i * 0.77, 3.25, 2.2).rotation.x = 0.26;
  // counter, shelves and jars
  box(g, 5.6, 1.05, 0.8, trim, -0.9, 0.68, 0.7);
  box(g, 5.8, 0.07, 0.9, 0xe9e2d4, -0.9, 1.24, 0.7, { metal: 0.3, rough: 0.25 });
  for (let shelf = 0; shelf < 2; shelf++) {
    box(g, 7.8, 0.07, 0.4, 0x6b4f37, 0, 1.9 + shelf * 0.8, -2.45);
    for (let i = 0; i < 16; i++) cyl(g, 0.14, 0.14, 0.34, [trim, 0xf6f1e6, 0xe8792b][(i + shelf) % 3], -3.6 + i * 0.48, 2.1 + shelf * 0.8, -2.45, {}, 10);
  }
  // steaming pot or urn
  cyl(g, 0.34, 0.3, 0.55, 0xc9ced2, 1.4, 1.55, 0.7, { metal: 0.8, rough: 0.3 });
  cyl(g, 0.37, 0.37, 0.05, 0x8b9096, 1.4, 1.85, 0.7, { metal: 0.8, rough: 0.3 });
  // tables and stools on the pavement
  for (const x of [-2.6, 2.9]) {
    cyl(g, 0.55, 0.55, 0.05, 0xf6f1e6, x, 0.9, 2.55);
    cyl(g, 0.05, 0.05, 0.75, 0x3b3b44, x, 0.52, 2.55, {}, 8);
    for (const d of [-0.85, 0.85]) {
      cyl(g, 0.24, 0.24, 0.08, main, x + d, 0.62, 2.55);
      cyl(g, 0.04, 0.04, 0.45, 0x3b3b44, x + d, 0.38, 2.55, {}, 8);
    }
    const served = dishModel(dish);
    served.position.set(x, 0.93, 2.55);
    g.add(served);
  }
  // festoon lights
  for (let i = 0; i < 19; i++) ball(g, 0.07, 0xffd98a, -4.3 + i * 0.48, 2.86 - Math.sin((i / 18) * Math.PI * 3) ** 2 * 0.16, 3.1, { glow: 0.9 });
  // the giant dish on the roof, visible from down the street
  cyl(g, 0.16, 0.22, 1.7, 0x3b3b44, 0, 5.35, -0.9, {}, 10);
  const giant = dishModel(dish);
  giant.scale.setScalar(dish === 'coco' || dish === 'coffee' ? 4.2 : 5.2);
  giant.position.set(0, 6.2, -0.9);
  giant.rotation.x = dish === 'coco' || dish === 'coffee' ? 0 : 0.5; // tip plates towards the street
  g.add(giant);
  return bake(g);
}

// A glowing word, like the sign across the range.
export function neon(text, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  c.font = '800 96px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.shadowColor = '#8fd0ff';
  c.shadowBlur = 22;
  c.fillStyle = '#ffffff';
  c.fillText(text, 256, 68);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
}

export function golfClub(length = 0.82) {
  const g = new THREE.Group();
  cyl(g, 0.012, 0.012, length, 0x1d1f22, 0, -length / 2, 0, { metal: 0.6, rough: 0.3 }, 6);
  box(g, 0.13, 0.055, 0.075, 0xc9ced2, 0.04, -length, 0, { metal: 0.85, rough: 0.2 });
  return g;
}

// Bend a person at the hips over a ball, both hands on a club.
export function addressBall(person) {
  const bendBy = 0.45;
  for (const part of person.children) {
    if (part.name.endsWith('_torso')) {
      part.rotation.x = bendBy;
      part.position.set(0, 0.9 - 0.9 * Math.cos(bendBy), -0.9 * Math.sin(bendBy));
    } else if (/_arm[LR]/.test(part.name)) {
      part.position.set(part.position.x, 0.9 + 0.53 * Math.cos(bendBy), 0.53 * Math.sin(bendBy));
      part.rotation.set(-0.35, 0, part.name.includes('armL') ? 0.33 : -0.33); // hands meet
    }
  }
  const club = golfClub();
  club.position.set(0, 0.84, 0.43);
  club.rotation.x = -0.68;
  person.add(club);
  return person;
}

// The Golf Side: a covered bay with hitting mats, looking out over a netted range.
export function golfRange() {
  const g = new THREE.Group();
  // carpet tiles under the roof
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 4; j++) box(g, 0.98, 0.14, 0.98, [0x9a8a74, 0x87755f, 0xa89882][(i * 2 + j) % 3], -6.5 + i, 0.07, j - 0.2);
  }
  for (const x of [-3.6, 0.4, 4.4]) box(g, 2.6, 0.05, 1.5, 0x2f8f3e, x, 0.17, 1.1, { rough: 1 });
  // corrugated roof on steel posts
  for (const x of [-6.8, -2.3, 2.3, 6.8]) cyl(g, 0.09, 0.09, 4.2, 0x2b2f36, x, 2.1, -0.4, {}, 8);
  box(g, 14.2, 0.12, 4.2, 0x6f757d, 0, 4.25, 1.1, { metal: 0.5, rough: 0.45 });
  for (let i = 0; i < 36; i++) box(g, 0.12, 0.07, 4.2, 0x8b9199, -6.85 + i * 0.39, 4.17, 1.1, { metal: 0.5, rough: 0.45 });
  box(g, 14.2, 0.22, 0.16, 0x23262c, 0, 4.12, 3.15);
  for (let i = 0; i < 5; i++) box(g, 0.6, 0.06, 0.2, 0xfff1d0, -5.6 + i * 2.8, 4.1, 1.3, { glow: 1.4 });
  // the range: turf, distance markers, floodlit net towers
  box(g, 14, 0.08, 4.2, 0x1f5a2c, 0, 0.04, -2.8, { rough: 1 });
  for (const [x, z] of [[-4.5, -2.4], [-1, -3.8], [2.6, -2.9], [5.4, -4.2]]) {
    cyl(g, 0.55, 0.55, 0.02, 0x3f9a4c, x, 0.09, z, { rough: 1 });
    cyl(g, 0.02, 0.02, 1.1, 0xf6f1e6, x, 0.62, z, {}, 6);
  }
  for (const x of [-6.8, -3.4, 0, 3.4, 6.8]) { // lattice towers
    for (const d of [-0.2, 0.2]) cyl(g, 0.035, 0.035, 8, 0x8b9096, x + d, 4, -5, {}, 6);
    for (let k = 0; k < 19; k++) box(g, 0.56, 0.03, 0.03, 0x8b9096, x, 0.4 + k * 0.42, -5).rotation.z = k % 2 ? 0.75 : -0.75;
    box(g, 0.45, 0.2, 0.2, 0xeaf4ff, x, 8.05, -4.95, { glow: 1.6 });
  }
  for (let j = 0; j < 12; j++) box(g, 13.6, 0.015, 0.015, 0x9aa4ad, 0, 0.9 + j * 0.62, -5.1);
  for (let i = 0; i < 35; i++) box(g, 0.012, 7.2, 0.012, 0x9aa4ad, -6.8 + i * 0.4, 4.3, -5.1);
  scatter(24, 0.45, (x, z) => ball(g, 0.055, 0xf6f6f2, x - 6, 0.2, z + 1.6));
  const out = bake(g);
  const sign = neon('GOLF ⛳', 4.2);
  sign.position.set(2.4, 2.9, -4.8);
  out.add(sign);
  // two friends lining up a shot, clubs crossed
  for (const [x, turn] of [[-4.35, Math.PI / 2], [-2.85, -Math.PI / 2]]) {
    const golfer = addressBall(spawn('man'));
    golfer.position.set(x, 0.18, 1.1);
    golfer.rotation.y = turn;
    out.add(golfer);
  }
  return out;
}

// Rebounce: rows of trampolines, foam blocks and bright arches.
export function trampolinePark() {
  const g = new THREE.Group();
  box(g, 14, 0.14, 9, 0x2a2d4a, 0, 0.07, -1);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const x = -4.8 + i * 3.2, z = -3 + j * 3.4;
      for (const [a, b, c, d] of [[x, z - 1.45, 3.1, 0.25], [x, z + 1.45, 3.1, 0.25], [x - 1.45, z, 0.25, 2.7], [x + 1.45, z, 0.25, 2.7]]) box(g, c, 0.22, d, (i + j) % 2 ? 0xe5226b : 0x1fb5d8, a, 0.62, b);
      box(g, 2.7, 0.05, 2.7, 0x17171c, x, 0.55, z);
      for (const k of [-1.3, 1.3]) for (const l of [-1.3, 1.3]) cyl(g, 0.06, 0.06, 0.5, 0x8b9096, x + k, 0.35, z + l, {}, 6);
    }
  }
  [0xf4be2c, 0xe5226b, 0x2e8b57].forEach((c, i) => put(g, new THREE.TorusGeometry(3.4, 0.17, 8, 30, Math.PI), c, 0, 0.4, -4.6 + i * 3.4).scale.set(1.9, 1.4, 1));
  scatter(26, 1.2, (x, z, i) => box(g, 0.42, 0.42, 0.42, [0xf4be2c, 0xe5226b, 0x1fb5d8, 0x2e8b57][i % 4], x + 5.6, 0.35 + (i % 3) * 0.3, z + 3).rotateY(i));
  return bake(g);
}
