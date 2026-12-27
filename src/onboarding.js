// First screen: the real city draws itself, then a few quick questions shape the ride.
import { MODES } from './vehicles.js';
import { ARRIVALS } from './arrival.js';
import { $, TIMES, state } from './ui.js';

export const VIBES = {
  food: { icon: '🍲', label: 'Feed me', sub: 'Locho, ghari, cold coco', trail: ['locho', 'ghari', 'coco', 'dumas'] },
  history: { icon: '🏰', label: 'Old Surat', sub: 'Fort, clock tower, talav', trail: ['castle', 'gopi', 'clock', 'temple'] },
  lights: { icon: '🌉', label: 'River & lights', sub: 'Tapi, the cable bridge', trail: ['river', 'bridge', 'science', 'diamond'] },
  chaos: { icon: '💥', label: 'Just crash', sub: 'Full speed, no regrets', trail: ['textile', 'clock', 'castle', 'bridge'] },
};

const SURTI = {
  born: { icon: '😎', label: 'Pakko Surti', sub: 'Born here', hello: 'Aavo Surti!' },
  been: { icon: '🧳', label: 'Been before', sub: 'Missed it', hello: 'Welcome back!' },
  new: { icon: '👋', label: 'First time', sub: 'Show me around', hello: 'Padharo!' },
};

const STEPS = [
  { key: 'surti', title: 'How do you know Surat?', options: Object.entries(SURTI) },
  { key: 'vibe', title: 'What pulls you first?', options: Object.entries(VIBES) },
  { key: 'arrival', title: 'How are you arriving?', options: Object.entries(ARRIVALS).map(([k, a]) => [k, { icon: a.icon, label: a.label, sub: a.gu }]) },
  { key: 'mode', title: 'Pick your ride', options: Object.entries(MODES).filter(([k]) => k !== 'boat').map(([k, m]) => [k, { icon: m.icon, label: m.label, sub: m.gu }]) },
  { key: 'time', title: 'When do you want to see it?', options: TIMES.map((t) => [t, { icon: { morning: '🌅', noon: '☀️', sunset: '🌇', night: '🌙' }[t], label: t[0].toUpperCase() + t.slice(1), sub: '' }]) },
];

export const greeting = () => `${SURTI[state.surti].hello} ${state.name}`.trim();

// Animate the real street plan outward from the old city.
function drawCity(city) {
  const canvas = $('intro-map'), g = canvas.getContext('2d');
  const dpr = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  const centre = city.places.find((p) => p.id === 'castle').target;
  const scale = Math.max(canvas.width, canvas.height) / 15000;
  const X = (x) => canvas.width / 2 + (x - centre.x + 900) * scale, Y = (z) => canvas.height / 2 + (z - centre.z) * scale;
  const trace = (pts) => pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))));
  g.fillStyle = 'rgba(64,150,190,.55)';
  for (const flat of city.base.water) {
    g.beginPath();
    for (let i = 0; i < flat.length; i += 2) g[i ? 'lineTo' : 'moveTo'](X(flat[i]), Y(flat[i + 1]));
    g.fill();
  }
  const roads = city.major.map((r) => ({ r, d: Math.hypot(r.pts[0][0] - centre.x, r.pts[0][1] - centre.z) })).sort((a, b) => a.d - b.d);
  let drawn = 0;
  const began = performance.now();
  const step = () => {
    if ($('start').hidden) return;
    const reach = Math.min(1, (performance.now() - began) / 3600);
    const goal = Math.floor(roads.length * reach ** 1.4);
    for (; drawn < goal; drawn++) {
      const { r } = roads[drawn];
      g.strokeStyle = r.w > 10 ? '#ffc629' : r.w > 8 ? '#ff7aa8' : 'rgba(235,230,255,.55)';
      g.lineWidth = (r.w > 10 ? 1.8 : 1) * dpr;
      g.beginPath();
      trace(r.pts);
      g.stroke();
    }
    if (reach < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function countUp(el, value) {
  const began = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - began) / 2600);
    el.textContent = Math.round(value * (1 - (1 - k) ** 3)).toLocaleString('en-IN');
    if (k < 1) requestAnimationFrame(step);
  };
  step();
}

export function initOnboarding(city, { onTime, onStart }) {
  const stats = [city.base.buildings, city.base.tiles.length * 0.16, city.places.length];
  let step = -1;
  const box = $('quiz');

  function save() {
    const { surti, vibe, arrival, mode, time, name } = state;
    try { localStorage.setItem('surat-rider', JSON.stringify({ surti, vibe, arrival, mode, time, name })); } catch { /* private window */ }
  }
  const go = () => { save(); onStart(); };

  function render() {
    $('intro').hidden = step >= 0;
    box.hidden = step < 0;
    $('start').classList.toggle('asking', step >= 0);
    if (step < 0) return;
    const { key, title, options } = STEPS[step];
    box.innerHTML = `<div class="dots">${STEPS.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
      <h2>${title}</h2><div class="choices"></div><footer><button class="quiet" id="back">← Back</button><button class="quiet" id="skip-quiz">Skip, just ride</button></footer>`;
    const list = box.querySelector('.choices');
    options.forEach(([value, o], i) => {
      const b = document.createElement('button');
      b.className = 'choice';
      b.style.animationDelay = `${i * 70}ms`;
      b.dataset.value = value;
      b.classList.toggle('on', state[key] === value);
      b.innerHTML = `<i>${o.icon}</i><b>${o.label}</b><small>${o.sub}</small>`;
      b.onclick = () => {
        state[key] = value;
        if (key === 'time') onTime(value);
        list.querySelectorAll('.choice').forEach((c) => c.classList.toggle('on', c === b));
        if (step < STEPS.length - 1) setTimeout(() => { step++; render(); }, 240);
        else finish();
      };
      list.append(b);
    });
    box.querySelector('#back').onclick = () => { step--; render(); };
    box.querySelector('#skip-quiz').onclick = go;
  }

  function finish() {
    if (box.querySelector('#go')) return;
    const wrap = document.createElement('div');
    wrap.className = 'finish';
    wrap.innerHTML = `<input id="rider-name" maxlength="18" placeholder="Your name (optional)" autocomplete="off"><button id="go" class="primary">Let’s go · ચાલો</button>`;
    box.querySelector('.choices').after(wrap);
    const input = wrap.querySelector('input');
    input.value = state.name;
    wrap.querySelector('#go').onclick = () => { state.name = input.value.replace(/[<>]/g, '').trim(); go(); };
  }

  let returning = false;
  try {
    const saved = JSON.parse(localStorage.getItem('surat-rider'));
    if (saved) { Object.assign(state, saved); returning = true; onTime(state.time); }
  } catch { /* first visit */ }

  $('intro-loading').hidden = true;
  $('intro-body').hidden = false;
  countUp($('stat-buildings'), stats[0]);
  countUp($('stat-roads'), 35664);
  countUp($('stat-places'), stats[2]);
  $('enter').onclick = () => { step = 0; render(); };
  $('again').hidden = !returning;
  $('again').textContent = state.name ? `Ride again, ${state.name} →` : 'Ride again →';
  $('again').onclick = go;
  drawCity(city);
}
