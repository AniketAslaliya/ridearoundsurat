// Uttarayan: kites over the city, and a kite fight from a Surat terrace.
import * as THREE from 'three';
import { wallet } from './diamonds.js';
import { sparkle, crashSound, shout } from './audio.js';
import { $ } from './ui.js';
import { track } from './track.js';

const COLORS = ['#e5226b', '#ffc629', '#1fb5d8', '#2e8b57', '#ff6a3d', '#8f5bd6'];
export const kiteSeason = () => [0, 11].includes(new Date().getMonth()); // December and January

// Kites in the 3D sky, following the rider loosely.
export function createSkyKites(scene) {
  const group = new THREE.Group();
  const shape = new THREE.BufferGeometry().setFromPoints([[0, 1.4], [-1.1, 0], [0, -1.4], [0, 1.4], [0, -1.4], [1.1, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const string = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 });
  const kites = Array.from({ length: 120 }, (_, i) => {
    const kite = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: COLORS[i % COLORS.length], side: THREE.DoubleSide, fog: false }));
    const angle = i * 2.4, radius = 16 + ((i * 53) % 150);
    const home = new THREE.Vector3(Math.cos(angle) * radius, 15 + ((i * 29) % 42), Math.sin(angle) * radius);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([home, new THREE.Vector3(home.x * 0.9 - 8, 8, home.z * 0.9)]), string);
    // a paper tail that streams and twists behind the kite
    const tail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 6 }, () => home.clone())),
      new THREE.LineBasicMaterial({ color: COLORS[(i + 2) % COLORS.length], transparent: true, opacity: 0.85 }),
    );
    kite.scale.setScalar(i < 36 ? 2 : 3.6); kite.visible = i < 36; line.visible = tail.visible = i < 36;
    group.add(kite, line, tail);
    return { kite, line, tail, home, phase: i * 1.7 };
  });
  scene.add(group);
  group.visible = kiteSeason();

  let festival = false;
  return {
    group,
    get festival() { return festival; },
    setFestival(on) {
      festival = on; group.visible = on || kiteSeason();
      kites.forEach((k, i) => { const v = on || i < 36; k.kite.visible = v; k.line.visible = v; k.tail.visible = v; });
    },
    update(focus, time) {
      if (!group.visible) return;
      if (Math.hypot(group.position.x - focus.x, group.position.z - focus.z) > 110) group.position.set(focus.x, 0, focus.z);
      for (const k of kites) { if (!k.kite.visible) continue;
        k.kite.position.set(k.home.x + Math.sin(time * 0.7 + k.phase) * 4, k.home.y + Math.sin(time * 1.1 + k.phase) * 2.5, k.home.z);
        k.kite.rotation.set(0, time * 0.1 + k.phase, Math.sin(time * 1.6 + k.phase) * 0.35);
        const p = k.line.geometry.attributes.position;
        p.setXYZ(0, k.kite.position.x, k.kite.position.y - 1.2, k.kite.position.z);
        p.needsUpdate = true;
        k.line.geometry.computeBoundingSphere();
        const t = k.tail.geometry.attributes.position;
        for (let s = 0; s < 6; s++) {
          t.setXYZ(s,
            k.kite.position.x + Math.sin(time * 2.2 + k.phase + s * 0.9) * s * 0.55,
            k.kite.position.y - 2.4 - s * 1.15,
            k.kite.position.z + Math.cos(time * 1.8 + k.phase + s * 0.7) * s * 0.4);
        }
        t.needsUpdate = true;
        k.tail.geometry.computeBoundingSphere();
      }
    },
  };
}

const crosses = (a, b, c, d) => {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
};

// The kite fight, drawn in 2D. Positions are fractions of the screen.
export function createKiteFight({ onLeave }) {
  const canvas = $('kite-canvas'), g = canvas.getContext('2d');
  let open = false, me, rivals, left, cuts, pull = false, heat = 0, point = null, over = false;
  const anchor = { x: 0.5, y: 0.97 };

  // each rival flies above their own terrace, so you have to go and pick the fight
  const rival = (i) => {
    const home = [0.14, 0.86, 0.74, 0.26][i % 4];
    return {
      home, x: home, y: 0.15 + Math.random() * 0.35, hp: 1, phase: Math.random() * 6.3,
      color: COLORS[(i + 1) % COLORS.length], anchor: { x: home < 0.5 ? home - 0.08 : home + 0.08, y: 0.95 }, fall: 0, crossed: false,
    };
  };

  function reset() {
    me = { x: 0.5, y: 0.45, hp: 1, fall: 0 };
    rivals = [rival(0), rival(1), rival(2)];
    left = 75;
    cuts = 0;
    heat = 0;
    over = false;
    $('kite-note').textContent = 'Cross their string, then hold Pull to cut it.';
    $('kite-again').hidden = true;
  }

  const press = (v) => (e) => { e.preventDefault(); pull = v; };
  $('kite-pull').addEventListener('pointerdown', press(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('kite-pull').addEventListener(type, press(false));
  const steer = (e) => { point = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }; };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); steer(e); });
  canvas.addEventListener('pointermove', (e) => canvas.hasPointerCapture(e.pointerId) && steer(e));
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => (point = null));

  function draw(time, pulling) {
    const w = (canvas.width = innerWidth), h = (canvas.height = innerHeight);
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#3f8fd8');
    sky.addColorStop(0.7, '#a9d8f2');
    sky.addColorStop(1, '#ffd9a0');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // the old city's terraces, with people out on them
    for (let i = 0, x = 0; x < w; i++) {
      const wide = 60 + ((i * 47) % 80), tall = h * (0.07 + ((i * 31) % 9) / 100);
      g.fillStyle = ['#8c5a4a', '#b07a55', '#6e6a86', '#c99a6b', '#7d4f62'][i % 5];
      g.fillRect(x, h - tall, wide, tall);
      g.fillStyle = 'rgba(255,240,200,.55)';
      for (let k = 12; k < wide - 12; k += 22) g.fillRect(x + k, h - tall + 14, 9, 14);
      g.fillStyle = '#2b2440';
      if (i % 2) {
        g.beginPath();
        g.arc(x + wide / 2, h - tall - 17, 5, 0, 7);
        g.fill();
        g.fillRect(x + wide / 2 - 4, h - tall - 12, 8, 12);
      }
      x += wide + 4;
    }
    const kite = (k, color, size) => {
      const x = k.x * w, y = k.y * h;
      g.save();
      g.translate(x, y);
      g.rotate(Math.sin(time * 2 + (k.phase || 0)) * 0.2 + (k.fall ? k.fall * 5 : 0));
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, -size);
      g.lineTo(size * 0.8, 0);
      g.lineTo(0, size);
      g.lineTo(-size * 0.8, 0);
      g.fill();
      g.strokeStyle = 'rgba(30,20,40,.7)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -size);
      g.lineTo(0, size);
      g.moveTo(-size * 0.8, 0);
      g.quadraticCurveTo(0, -size * 0.9, size * 0.8, 0);
      g.stroke();
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, size);
      g.lineTo(size * 0.3, size * 1.4);
      g.lineTo(-size * 0.3, size * 1.4);
      g.fill();
      g.restore();
    };
    const line = (a, k, color, width) => {
      if (k.fall) return;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(a.x * w, a.y * h);
      g.quadraticCurveTo(((a.x + k.x) / 2) * w, ((a.y + k.y) / 2 + 0.06) * h, k.x * w, k.y * h);
      g.stroke();
    };
    const size = Math.max(22, Math.min(w, h) * 0.05);
    for (const r of rivals) {
      line(r.anchor, r, r.crossed ? '#e5226b' : 'rgba(255,255,255,.75)', r.crossed ? 2.5 : 1.2);
      kite(r, r.color, size * 0.85);
      if (!r.fall) {
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(r.x * w - 22, r.y * h - size - 12, 44, 5);
        g.fillStyle = '#fff';
        g.fillRect(r.x * w - 22, r.y * h - size - 12, 44 * r.hp, 5);
      }
    }
    line(anchor, me, pulling ? '#ffc629' : '#fff', pulling ? 3 : 2);
    kite(me, '#e5226b', size);
    g.fillStyle = '#1b1d3d';
    g.font = '700 14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('YOU', me.x * w, me.y * h - size - 6);
  }

  function update(input, time, dt) {
    const i = input.read();
    const pulling = (pull || i.brake) && heat < 1 && !over;
    if (!over) {
      heat = Math.max(0, heat + (pulling ? dt / 3 : -dt / 2));
      if (heat >= 1) pull = false;
      left -= dt;
      if (me.fall) {
        me.fall += dt;
        me.y += dt * 0.25;
        me.x += dt * 0.1;
        if (me.fall > 1.6) { me = { x: 0.5, y: 0.45, hp: 1, fall: 0 }; $('kite-note').textContent = 'A fresh kite. Go again!'; }
      } else {
        const tx = point ? point.x - me.x : i.x, ty = point ? point.y - me.y : -i.y;
        const d = Math.max(point ? 0.12 : 1, Math.hypot(tx, ty));
        me.x += (tx / d) * dt * 0.42 + Math.sin(time * 0.6) * dt * 0.03;
        me.y += (ty / d) * dt * 0.42 + (pulling ? -dt * 0.09 : dt * 0.035);
        me.x = Math.max(0.05, Math.min(0.95, me.x));
        me.y = Math.max(0.1, Math.min(0.76, me.y));
      }
      let fighting = false;
      for (const [n, r] of rivals.entries()) {
        if (r.fall) {
          r.fall += dt;
          r.y += dt * 0.22;
          r.x += dt * 0.08;
          if (r.fall > 2.2) rivals[n] = rival(n + cuts);
          continue;
        }
        r.x = Math.max(0.05, Math.min(0.95, r.home + Math.sin(time * 0.5 + r.phase) * 0.14));
        r.y = Math.max(0.1, Math.min(0.62, r.y + Math.cos(time * 0.8 + r.phase) * dt * 0.06));
        r.crossed = !me.fall && crosses(anchor, me, r.anchor, r);
        if (!r.crossed) continue;
        fighting = true;
        // pulling saws through their string; a slack string gets cut
        r.hp -= dt * (pulling ? 0.42 : 0.05);
        me.hp -= dt * (pulling ? 0.25 : 0.45);
        if (r.hp <= 0) {
          r.fall = 0.01;
          cuts++;
          me.hp = Math.min(1, me.hp + 0.4);
          if (cuts <= 6) wallet.earn(2);
          sparkle(true);
          shout();
          $('kite-note').textContent = `કાયપો છે! Kaypo che!${cuts <= 6 ? ' +2 💎' : ''}`;
        } else if (me.hp <= 0) {
          me.hp = 0;
          me.fall = 0.01;
          crashSound(4);
          $('kite-note').textContent = 'Your kite is cut! લપેટ…';
        }
      }
      if (!fighting && !me.fall) me.hp = Math.min(1, me.hp + dt * 0.04);
      if (left <= 0) {
        over = true;
        track('kite', `round done, ${cuts} cut`);
        left = 0;
        pull = false;
        $('kite-note').textContent = `Time! You cut ${cuts} kite${cuts === 1 ? '' : 's'}.`;
        $('kite-again').hidden = false;
      }
    }
    $('kite-score').textContent = `✂️ ${cuts} · ⏱ ${Math.ceil(left)} · your string ${Math.round(me.hp * 100)}%`;
    $('kite-pull').style.opacity = heat > 0.85 ? 0.45 : 1;
    draw(time, pulling);
  }

  function leave() {
    if (!open) return;
    open = false;
    pull = false;
    $('kite').hidden = true;
    onLeave();
  }
  $('kite-leave').onclick = leave;
  $('kite-again').onclick = reset;

  return {
    get open() { return open; },
    enter() { track('kite', 'flew'); reset(); open = true; $('kite').hidden = false; },
    leave,
    update,
  };
}
