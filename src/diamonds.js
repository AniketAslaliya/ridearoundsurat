// Diamonds scattered along Surat's streets, and the wallet they go into.
import * as THREE from 'three';

const load = () => {
  try { return JSON.parse(localStorage.getItem('surat-wallet')) || {}; } catch { return {}; }
};
const saved = load();
const today = new Date().toDateString();

export const wallet = {
  diamonds: saved.diamonds || 0, // spendable
  found: saved.found || 0, // lifetime, for the leaderboard
  missions: saved.missions || 0,
  owned: saved.owned || [],
  tasted: saved.tasted || [], // dishes eaten around the city
  stamps: saved.stamps || [], // food passport
  taken: new Set(saved.day === today ? saved.taken : []), // stones come back the next day
  save() {
    const { diamonds, found, missions, owned, tasted, stamps } = this;
    try {
      localStorage.setItem('surat-wallet', JSON.stringify({ diamonds, found, missions, owned, tasted, stamps, day: today, taken: [...this.taken].slice(-3000) }));
    } catch { /* private window */ }
  },
  earn(n) { this.diamonds += n; this.found += n; this.save(); },
  spend(n) {
    if (this.diamonds < n) return false;
    this.diamonds -= n;
    this.save();
    return true;
  },
};

const hash = (x, z) => {
  const s = Math.sin(x * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

export function createDiamonds(scene, city) {
  const MAX = 90;
  const geo = new THREE.OctahedronGeometry(0.55).scale(1, 1.25, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
    color: 0x9fe8ff, emissive: 0x2aa9d8, emissiveIntensity: 0.9, metalness: 0.7, roughness: 0.1, flatShading: true,
  }), MAX);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let near = [], refresh = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();

  return {
    get near() { return near; },
    update(player, time, dt, magnet) {
      const { x: px, z: pz } = player.pos;
      if ((refresh -= dt) <= 0) {
        refresh = 1;
        near = [];
        const cells = new Set(); // at most one stone per 60 m square
        for (const [key, n] of city.nodes) {
          if (Math.abs(n.x - px) > 280 || Math.abs(n.z - pz) > 280 || wallet.taken.has(key)) continue;
          const roll = hash(n.x, n.z);
          const cell = `${Math.floor(n.x / 60)},${Math.floor(n.z / 60)}`;
          if (roll > 0.16 || cells.has(cell)) continue;
          cells.add(cell);
          near.push({ key, x: n.x, z: n.z, value: roll < 0.004 ? 10 : 1 });
        }
        near.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
        near.length = Math.min(near.length, MAX);
      }
      let got = 0;
      const reach = magnet ? 7 : 2.6;
      near = near.filter((d) => {
        if (Math.hypot(d.x - px, d.z - pz) > reach) return true;
        wallet.taken.add(d.key);
        got += d.value;
        return false;
      });
      if (got) wallet.earn(got);
      near.forEach((d, i) => {
        const big = d.value > 1 ? 2 : 1;
        m.compose(p.set(d.x, 1.2 * big + Math.sin(time * 3 + d.x) * 0.2, d.z), q.setFromAxisAngle(up, time * 2 + d.z), s.setScalar(big));
        mesh.setMatrixAt(i, m);
      });
      mesh.count = near.length;
      mesh.instanceMatrix.needsUpdate = true;
      return got;
    },
  };
}
