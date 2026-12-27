// "Buy me a coffee" (UPI) and "Connect with me".
import QRCode from 'qrcode';
import { CONFIG } from './config.js';
import { $ } from './ui.js';

const upiLink = (amount) => `upi://pay?${new URLSearchParams({ pa: CONFIG.upiId, pn: CONFIG.developer, am: String(amount), cu: 'INR', tn: 'Coffee for Ride Around Surat' }).toString().replace(/\+/g, '%20')}`;

async function showAmount(amount) {
  [...$('amounts').children].forEach((b) => b.classList.toggle('on', Number(b.dataset.amount) === amount));
  $('upi-pay').href = upiLink(amount);
  await QRCode.toCanvas($('upi-qr'), upiLink(amount), { width: 208, margin: 1 });
}

export function openCoffee() {
  $('support').hidden = false;
  $('coffee-nudge').hidden = true;
  showAmount(CONFIG.coffeeAmount);
}

const NAMES = { website: '🌐 Website', x: '𝕏 Follow on X', linkedin: '💼 LinkedIn', instagram: '📸 Instagram', youtube: '▶️ YouTube', sarvaaone: '🚀 SarvaaOne', sarvaax: '✨ SarvaaX', github: '💻 GitHub', email: '✉️ Email' };

function link(key, value) {
  const a = document.createElement('a');
  a.textContent = NAMES[key];
  a.href = key === 'email' ? `mailto:${value}` : value;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

// A scripted chat: it answers with links, and says so. Typed messages open an email.
const TOPICS = [
  { ask: 'Who built this?', say: 'Aniket Aslaliya built Ride Around Surat. More about the work here:', links: ['website', 'github', 'linkedin'] },
  { ask: 'Follow the journey', say: 'Updates and behind-the-scenes are posted here:', links: ['x', 'instagram', 'youtube'] },
  { ask: 'What else do you build?', say: 'Have a look:', links: ['sarvaaone', 'sarvaax', 'website'] },
  { ask: 'Suggest a place', say: 'Yes please! Type the café, food stop or street below and it goes straight to Aniket.', links: [] },
  { ask: 'Support the game ☕', say: 'Thank you, that means a lot.', links: [], coffee: true },
];

function initChat(canPay) {
  const log = $('chat-log');
  const bubble = (text, mine) => {
    const p = document.createElement('div');
    p.className = mine ? 'me' : 'them';
    p.textContent = text;
    log.append(p);
    log.scrollTop = log.scrollHeight;
    return p;
  };
  for (const topic of TOPICS) {
    if (topic.coffee && !canPay) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = topic.ask;
    b.onclick = () => {
      bubble(topic.ask, true);
      const reply = bubble(topic.say, false);
      for (const key of topic.links) if (CONFIG.links[key]) reply.append(link(key, CONFIG.links[key]));
      if (topic.coffee) { $('chat').hidden = true; openCoffee(); }
      log.scrollTop = log.scrollHeight;
    };
    $('chat-options').append(b);
  }
  $('chat-form').onsubmit = (e) => {
    e.preventDefault();
    const text = $('chat-text').value.trim();
    if (!text) return;
    bubble(text, true);
    bubble('Opening your email app. Press send there and it reaches Aniket.', false);
    location.href = `mailto:${CONFIG.links.email}?subject=${encodeURIComponent('Ride Around Surat')}&body=${encodeURIComponent(text)}`;
    $('chat-text').value = '';
  };
  document.querySelectorAll('[data-chat]').forEach((el) => el.addEventListener('click', () => {
    $('chat-nudge').hidden = true;
    $('chat').hidden = false;
    if (!log.children.length) bubble('કેમ છો? Thanks for riding around Surat. What would you like to know?', false);
  }));
}

export function initSupport() {
  const enabled = Boolean(CONFIG.upiId);
  document.querySelectorAll('[data-coffee]').forEach((el) => {
    el.hidden = !enabled;
    el.addEventListener('click', openCoffee);
  });
  $('upi-id').textContent = CONFIG.upiId;
  for (const amount of [100, CONFIG.coffeeAmount, 500]) {
    const b = document.createElement('button');
    b.dataset.amount = amount;
    b.textContent = `₹${amount}`;
    b.onclick = () => showAmount(amount);
    $('amounts').append(b);
  }
  $('upi-copy').onclick = async () => {
    await navigator.clipboard.writeText(CONFIG.upiId);
    $('upi-copy').textContent = 'Copied ✓';
  };

  for (const [key, value] of Object.entries(CONFIG.links)) {
    if (value) $('links').append(link(key, value));
  }
  initChat(enabled);
  document.querySelectorAll('[data-connect]').forEach((el) => el.addEventListener('click', () => ($('connect').hidden = false)));
  document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => ($(el.dataset.close).hidden = true)));

  // ask once a day at most, and only after someone has actually enjoyed a ride
  let ridden = 0, asked = false;
  try { asked = localStorage.getItem('surat-coffee') === new Date().toDateString(); } catch { /* private window */ }
  let chatted = false;
  return (dt) => {
    ridden += dt;
    // later in a long ride, one invitation to talk; never both boxes at once
    if (!chatted && ridden > CONFIG.chatAfterSeconds) {
      chatted = true;
      $('coffee-nudge').hidden = true;
      $('chat-nudge').hidden = false;
    }
    if (!enabled || asked || ridden < CONFIG.coffeeAfterSeconds) return;
    asked = true;
    try { localStorage.setItem('surat-coffee', new Date().toDateString()); } catch { /* private window */ }
    $('coffee-nudge').hidden = false;
  };
}
