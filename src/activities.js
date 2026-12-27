// Food delivery, and timed rides you can challenge a friend to beat.
import * as THREE from 'three';
import { wallet } from './diamonds.js';
import { MODES } from './vehicles.js';
import { $, state } from './ui.js';
import { track } from './track.js';

export const ROUTES = [
  { from: 'station', to: 'castle', name: 'Station → Castle' },
  { from: 'locho', to: 'coco', name: 'Locho → Cold Coco' },
  { from: 'castle', to: 'bridge', name: 'Castle → Cable Bridge' },
  { from: 'fav-meraki-the-coffee-house', to: 'fav-rebounce', name: 'Meraki → Rebounce' },
];
const RIDES = ['bicycle', 'scooter', 'auto', 'car'];
const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const far = (d) => (d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A challenge link carries only numbers, a known ride and a short name.
export function readChallenge(search = location.search) {
  const q = new URLSearchParams(search);
  const m = (q.get('c') || '').match(/^(\d)\.([a-z]+)\.(\d{1,4}(?:\.\d)?)$/);
  if (!m || !ROUTES[m[1]] || !RIDES.includes(m[2]) || !(Number(m[3]) > 0)) return null;
  const by = (q.get('by') || '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').trim().slice(0, 18);
  return { route: Number(m[1]), mode: m[2], time: Number(m[3]), by: by || 'A friend' };
}

export function createActivities({ scene, city, player, game, toast, setTarget, teleport, setMode, chime }) {
  let job = null;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 3, 70, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, fog: false }),
  );
  beacon.visible = false;
  scene.add(beacon);
  const place = (id) => city.places.find((p) => p.id === id);

  function aim(p) {
    setTarget(p);
    beacon.visible = Boolean(p);
    if (p) beacon.position.set(p.pos.x, 35, p.pos.z);
  }

  function stop(message) {
    if (!job) return;
    job = null;
    game.busy = false;
    aim(null);
    $('mission').hidden = true;
    if (message) toast(message);
  }

  function begin(next) {
    job = next;
    game.busy = true;
    game.mission = null;
  }

  const pick = (list) => list[(Math.random() * list.length) | 0];
  // the nearest few within a comfortable range, so it differs every time
  const around = (from, list, min, max) => {
    const sorted = list.map((p) => ({ p, d: gap(p.pos, from) })).filter((o) => o.d > min).sort((a, b) => a.d - b.d);
    const close = sorted.filter((o) => o.d < max);
    return pick(close.length ? close : sorted.slice(0, 4)).p;
  };

  function deliver() {
    if (player.mode === 'boat') return toast('Return the boat first (press E)');
    stop();
    const from = around(player.pos, city.places.filter((p) => p.dish && !p.favourite), 120, 2500);
    const to = around(from.pos, city.places.filter((p) => p !== from && !p.beach && !p.dock), 700, 2800);
    begin({ type: 'delivery', stage: 'pickup', from, to, heat: 100, box: 100 });
    aim(from);
    track('deliver', 'started');
    toast(`🛵 New order! Pick it up from ${from.name}`);
  }

  async function race(index, rival = null) {
    if (player.mode === 'boat') return toast('Return the boat first (press E)');
    stop();
    const route = ROUTES[index], from = place(route.from), to = place(route.to);
    const mode = rival?.mode || (RIDES.includes(player.mode) ? player.mode : 'scooter');
    const mine = { type: 'race', index, from, to, mode, rival, wait: 4, time: 0 };
    begin(mine);
    track('challenge', rival ? 'accepted a friend’s' : route.name);
    $('fade').classList.add('on');
    await city.ready(from.pos.x, from.pos.z);
    $('fade').classList.remove('on');
    if (job !== mine) return;
    teleport(from, mode);
    player.heading = Math.atan2(to.pos.x - from.pos.x, to.pos.z - from.pos.z);
    setMode(mode);
    aim(to);
    mine.ready = true;
  }

  function finishRace() {
    const { index, mode, time, rival } = job;
    const t = Math.round(time * 10) / 10;
    let best = Infinity;
    try {
      best = Number(localStorage.getItem(`surat-race-${index}`)) || Infinity;
      if (t < best) localStorage.setItem(`surat-race-${index}`, String(t));
    } catch { /* private window */ }
    const won = rival && t < rival.time;
    track('challenge', rival ? (won ? 'beat the friend' : 'lost to the friend') : 'finished');
    if (won) wallet.earn(10);
    $('result-title').textContent = rival ? (won ? `You beat ${rival.by}! +10 💎` : `${rival.by} is still ahead`) : t < best ? 'Your best time!' : 'Finished!';
    $('result-time').textContent = clock(t);
    $('result-note').textContent = `${ROUTES[index].name} by ${MODES[mode].label.toLowerCase()}${rival ? ` · theirs ${clock(rival.time)}` : ''}`;
    $('result').hidden = false;
    $('result-send').onclick = async () => {
      const link = `${location.origin}/?c=${index}.${mode}.${t}${state.name ? `&by=${encodeURIComponent(state.name)}` : ''}`;
      const text = `I rode ${ROUTES[index].name} in ${clock(t)} on Ride Around Surat. Beat me 👉`;
      try {
        if (navigator.share) await navigator.share({ text, url: link });
        else {
          await navigator.clipboard.writeText(`${text} ${link}`);
          toast('Challenge copied. Paste it to a friend!');
        }
      } catch (e) {
        if (e.name !== 'AbortError') window.prompt('Copy your challenge link', link);
      }
    };
    $('result-again').onclick = () => { $('result').hidden = true; race(index, rival); };
    chime();
    stop();
  }

  function panel(kind, heading, meta) {
    $('mission').hidden = false;
    $('mission').firstElementChild.textContent = kind;
    $('mission-title').textContent = heading;
    $('mission-meta').textContent = meta;
  }

  return {
    deliver,
    race,
    stop,
    get busy() { return Boolean(job); },
    get racing() { return job?.type === 'race'; },
    get frozen() { return job?.type === 'race' && (!job.ready || job.wait > 0); },
    hit(speed) {
      if (job?.type !== 'delivery' || job.stage !== 'drop' || speed < 6) return;
      job.box = Math.max(10, job.box - speed * 1.5);
      toast('📦 Careful, the food!');
    },
    update(dt, time) {
      if (!job) {
        $('mission').firstElementChild.textContent = 'MISSION';
        return;
      }
      beacon.material.opacity = 0.28 + Math.sin(time * 4) * 0.1;
      if (job.type === 'delivery') {
        const goal = job.stage === 'pickup' ? job.from : job.to;
        const d = gap(goal.pos, player.pos);
        if (job.stage === 'pickup') {
          panel('DELIVERY · PICK UP', job.from.name, far(d));
          if (d < goal.radius) {
            job.stage = 'drop';
            job.length = gap(job.from.pos, job.to.pos);
            job.cools = (job.length / 8 + 40) * 1.5;
            aim(job.to);
            chime();
            toast(`Order packed. Take it to ${job.to.name} while it is hot!`);
          }
          return;
        }
        job.heat = Math.max(0, job.heat - (100 / job.cools) * dt);
        panel('DELIVERY · DROP', job.to.name, `${far(d)} · 🔥 ${Math.round(job.heat)}% · 📦 ${Math.round(job.box)}%`);
        if (d < goal.radius) {
          const pay = Math.max(1, Math.round((4 + job.length / 250) * Math.max(0.2, job.heat / 100) * (job.box / 100)));
          wallet.missions++;
          track('deliver', 'delivered');
          wallet.earn(pay);
          chime();
          stop(`${job.heat > 60 ? 'Still hot! Five stars ⭐' : job.heat > 20 ? 'Warm enough.' : 'Gone cold, but delivered.'} +${pay} 💎`);
        }
        return;
      }
      if (!job.ready) return panel('CHALLENGE', ROUTES[job.index].name, 'Getting to the start line…');
      if (job.wait > 0) {
        job.wait -= dt;
        panel('CHALLENGE', ROUTES[job.index].name, job.wait > 1 ? `Ready… ${Math.ceil(job.wait - 1)}` : 'GO! ચાલો!');
        if (job.wait > 0) return;
      }
      job.time += dt;
      const d = gap(job.to.pos, player.pos);
      panel('CHALLENGE', ROUTES[job.index].name, `⏱ ${clock(job.time)} · ${far(d)}${job.rival ? ` · beat ${clock(job.rival.time)}` : ''}`);
      if (d < job.to.radius) finishRace();
    },
  };
}
