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

  const names = { website: '🌐 Website', x: '𝕏 Follow on X', linkedin: '💼 LinkedIn', instagram: '📸 Instagram', youtube: '▶️ YouTube', sarvaaone: '🚀 SarvaaOne', sarvaax: '✨ SarvaaX', github: '💻 GitHub', email: '✉️ Email' };
  for (const [key, value] of Object.entries(CONFIG.links)) {
    if (!value) continue;
    const a = document.createElement('a');
    a.textContent = names[key];
    a.href = key === 'email' ? `mailto:${value}` : value;
    a.target = '_blank';
    a.rel = 'noopener';
    $('links').append(a);
  }
  document.querySelectorAll('[data-connect]').forEach((el) => el.addEventListener('click', () => ($('connect').hidden = false)));
  document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => ($(el.dataset.close).hidden = true)));

  // ask once a day at most, and only after someone has actually enjoyed a ride
  let ridden = 0, asked = false;
  try { asked = localStorage.getItem('surat-coffee') === new Date().toDateString(); } catch { /* private window */ }
  return (dt) => {
    if (!enabled || asked || (ridden += dt) < CONFIG.coffeeAfterSeconds) return;
    asked = true;
    try { localStorage.setItem('surat-coffee', new Date().toDateString()); } catch { /* private window */ }
    $('coffee-nudge').hidden = false;
  };
}
