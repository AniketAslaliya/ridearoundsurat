// Vercel serverless function: totals for the admin page, behind ADMIN_PASSWORD.
import { createHash, timingSafeEqual } from 'node:crypto';
import { configured, supabase } from './_supabase.js';

const digest = (s) => createHash('sha256').update(String(s)).digest();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const password = process.env.ADMIN_PASSWORD;
  if (!configured || !password) return res.status(200).json({ configured: false });
  const given = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!timingSafeEqual(digest(given), digest(password))) {
    await new Promise((done) => setTimeout(done, 800)); // slow down guessing
    return res.status(401).json({ error: 'wrong password' });
  }
  const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
  try {
    res.status(200).json({ configured: true, stats: await supabase('rpc/admin_stats', { days }) });
  } catch {
    res.status(502).json({ error: 'database error. Was supabase/schema.sql run?' });
  }
}
