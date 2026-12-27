// Surti Food Passport: one stamp for every kind of food eaten around the city.
import { wallet } from './diamonds.js';
import { share } from './social.js';
import { $, state } from './ui.js';

const DISHES = {
  locho: ['🍛', 'Locho', 'લોચો'], khaman: ['🟨', 'Khaman', 'ખમણ'], rasawala: ['🥣', 'Rasawala Khaman', 'રસાવાળા'], khamni: ['🟡', 'Sev Khamni', 'ખમણી'],
  dhokla: ['⬜', 'White Dhokla', 'ઢોકળા'], coco: ['🥤', 'Cold Coco', 'કોકો'], sosyo: ['🍾', 'Sosyo', 'સોસ્યો'], ghari: ['🍬', 'Ghari', 'ઘારી'],
  nankhatai: ['🍪', 'Nankhatai', 'નાનખટાઈ'], ponk: ['🌿', 'Ponk', 'પોંક'], undhiyu: ['🥘', 'Undhiyu', 'ઊંધિયું'], alupuri: ['🥙', 'Alu Puri', 'આલુ પુરી'],
  bhajiya: ['🧆', 'Tomato Bhajiya', 'ભજિયા'], khavsa: ['🍜', 'Khavsa', 'ખાવસા'], frankie: ['🌯', 'Frankie', 'ફ્રેન્કી'], egg: ['🍳', 'Egg Ghotala', 'ઘોટાલા'],
  paratha: ['🫓', 'Paratha', 'પરોઠા'], thali: ['🍽', 'Thali', 'થાળી'], pizza: ['🍕', 'Pizza', 'પિઝા'], angoori: ['🧀', 'Cheese Angoori', 'ચીઝ અંગૂરી'], coffee: ['☕', 'Coffee & Chai', 'ચા-કૉફી'],
};
const TOTAL = Object.keys(DISHES).length;
const title = (n) => (n >= TOTAL ? 'Pakko Surti · પાક્કો સુરતી' : n >= 12 ? 'Surat no Shokheen' : n >= 6 ? 'Chatakedar Rider' : n >= 1 ? 'Tasting Surat' : 'Bhukho (very hungry)');

// stamps earned before the passport existed
const OLD = { cheeselocho: 'locho', coldcoco: 'coco', chai: 'coffee' };
for (const id of wallet.tasted) {
  const dish = OLD[id] || id;
  if (DISHES[dish] && !wallet.stamps.includes(dish)) wallet.stamps.push(dish);
}

// Which stamp a purchase earns, from the counter it was bought at.
const dishOf = (item, kind) => {
  if (item.id === 'sosyo') return 'sosyo';
  if (item.id === 'chai' || item.id === 'coffee') return 'coffee';
  if (item.id === 'coco' || item.id === 'coldcoco') return 'coco';
  return kind;
};

// The stamp slams onto the screen like ink on paper; milestones rain confetti.
function slam([icon, name, gu], n) {
  const el = document.createElement('div');
  el.className = 'stamp-slam';
  el.innerHTML = `<i>${icon}</i><b>${name}</b><small>${gu} · ${n}/${TOTAL}</small>`;
  document.body.append(el);
  if (n === 6 || n === 12 || n === TOTAL) {
    for (let i = 0; i < 42; i++) {
      const bit = document.createElement('div');
      bit.className = 'confetti';
      bit.style.left = `${Math.random() * 100}vw`;
      bit.style.background = ['#ffc629', '#e5226b', '#00acc1', '#7ac74f', '#ff7aa8'][i % 5];
      bit.style.animationDelay = `${Math.random() * 0.5}s`;
      bit.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.append(bit);
      setTimeout(() => bit.remove(), 3400);
    }
  }
  setTimeout(() => el.remove(), 2100);
}

export function createPassport({ toast, guide }) {
  function stamp(item, kind) {
    const dish = dishOf(item, kind);
    if (!DISHES[dish] || wallet.stamps.includes(dish)) return;
    wallet.stamps.push(dish);
    wallet.earn(3);
    const n = wallet.stamps.length;
    toast(`📒 New stamp: ${DISHES[dish][1]} (${n}/${TOTAL}) · +3 💎${n === TOTAL ? ' · તમે પાક્કા સુરતી!' : ''}`);
    slam(DISHES[dish], n);
  }

  function show(city) {
    $('passport').hidden = false;
    const n = wallet.stamps.length;
    $('passport-title').textContent = `${title(n)} · ${n}/${TOTAL}`;
    const grid = $('passport-grid');
    grid.innerHTML = '';
    for (const [dish, [icon, name, gu]] of Object.entries(DISHES)) {
      const got = wallet.stamps.includes(dish);
      const b = document.createElement('button');
      b.className = got ? 'stamp got' : 'stamp';
      b.innerHTML = `<i>${icon}</i><b>${name}</b><small>${gu}</small>`;
      const place = city.places.find((p) => p.dish === dish);
      b.onclick = () => {
        if (got || !place) return toast(got ? `Already tasted ${name}` : `${name} is on many counters. Try any food stop.`);
        $('passport').hidden = true;
        guide(place);
      };
      grid.append(b);
    }
  }

  $('passport-share').onclick = async () => {
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1350;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 1350);
    bg.addColorStop(0, '#2a2266');
    bg.addColorStop(1, '#120f2e');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1080, 1350);
    g.textAlign = 'center';
    const font = (weight, size) => (g.font = `${weight} ${size}px "Nirmala UI", system-ui, sans-serif`);
    g.fillStyle = '#ffc629';
    font(800, 66);
    g.fillText('SURTI FOOD PASSPORT', 540, 110);
    g.fillStyle = '#fff';
    font(700, 44);
    g.fillText(state.name || 'A hungry rider', 540, 180);
    font(400, 34);
    g.fillText(`${title(wallet.stamps.length)} · ${wallet.stamps.length}/${TOTAL}`, 540, 234);
    Object.entries(DISHES).forEach(([dish, [icon, name]], i) => {
      const x = 150 + (i % 4) * 260, y = 360 + Math.floor(i / 4) * 188, got = wallet.stamps.includes(dish);
      g.beginPath();
      g.arc(x, y, 68, 0, 7);
      g.fillStyle = got ? '#e5226b' : 'rgba(255,255,255,.07)';
      g.fill();
      g.globalAlpha = got ? 1 : 0.25;
      g.fillStyle = '#fff';
      font(400, 62);
      g.fillText(icon, x, y + 22);
      font(600, 25);
      g.fillText(name, x, y + 102);
      g.globalAlpha = 1;
    });
    g.fillStyle = '#ffc629';
    font(700, 30);
    g.fillText(`Ride Around Surat · ${location.host}`, 540, 1300);
    g.fillStyle = '#fff';
    font(400, 24);
    g.fillText('Developed by Aniket Aslaliya (aniketaslaliya.dev)', 540, 1335);
    const result = await share(c, `I have ${wallet.stamps.length}/${TOTAL} stamps on my Surti Food Passport 🍛 Beat me:`);
    if (result === 'downloaded') toast('Passport saved. Post it!');
  };

  return { stamp, show };
}
