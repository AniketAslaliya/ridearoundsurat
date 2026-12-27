// Play activity for the admin page: what was opened, tapped and played. Never what was typed,
// apart from the rider name the player chose to give.
import { state } from './ui.js';

const queue = [];
let visitor, session, off = import.meta.env.DEV;

export function track(event, detail = '') {
  if (off || queue.length > 100) return;
  queue.push({ event, detail: String(detail).slice(0, 60) });
}

function flush() {
  if (off || !queue.length) return;
  const body = JSON.stringify({
    visitor, session, name: state.name, device: matchMedia('(pointer: coarse)').matches ? 'phone' : 'computer', events: queue.splice(0, 30),
  });
  fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .then((r) => r.json())
    .then((r) => { if (r.configured === false) off = true; }) // no database connected
    .catch(() => {});
}

export function startTracking() {
  session = crypto.randomUUID();
  try {
    visitor = localStorage.getItem('surat-visitor') || crypto.randomUUID();
    localStorage.setItem('surat-visitor', visitor);
  } catch { visitor = session; }
  track('open', document.referrer ? new URL(document.referrer).hostname : 'direct');
  // every button and link, named by what it is rather than what it says where possible
  addEventListener('click', (e) => {
    const el = e.target.closest?.('button, a');
    if (!el) return;
    const d = el.dataset;
    const key = el.id || d.mode || d.value || d.board
      || ['chat', 'connect', 'coffee'].find((k) => k in d) || (d.close && `close ${d.close}`)
      || (el.tagName === 'A' ? el.hostname || el.protocol : el.textContent.trim().slice(0, 40));
    track('click', key);
  }, true);
  flush();
  setInterval(flush, 8000);
  setInterval(() => { if (!document.hidden) track('ping'); }, 45000);
  addEventListener('pagehide', flush);
  addEventListener('visibilitychange', () => document.hidden && flush());
}
