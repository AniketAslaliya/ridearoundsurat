// Vercel serverless function: stores what players do, for the admin page.
import { configured, supabase } from './_supabase.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENTS = new Set(['open', 'ping', 'click', 'start', 'visit', 'eat', 'deliver', 'kite', 'cut', 'challenge', 'error']);
const clean = (v, max) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (!configured) return res.status(200).json({ configured: false });
  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch { body = null; }
  const { visitor, session, name, device, events } = body || {};
  if (!UUID.test(visitor) || !UUID.test(session) || !Array.isArray(events)) return res.status(400).json({ error: 'bad request' });
  const rows = events.slice(0, 30).filter((e) => EVENTS.has(e?.event)).map((e) => ({
    visitor, session, event: e.event, detail: clean(e.detail, 60), name: clean(name, 18), device: device === 'phone' ? 'phone' : 'computer',
  }));
  try {
    if (rows.length) await supabase('events', rows);
    res.status(200).json({ configured: true });
  } catch {
    res.status(502).json({ error: 'store failed' });
  }
}
