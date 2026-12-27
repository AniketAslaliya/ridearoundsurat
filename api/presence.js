// Vercel serverless function: how many people are riding now, and total visits.
// Needs an Upstash Redis store connected to the project (Vercel > Storage).
// Without one it says so, and the game hides the counter. It never invents numbers.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const WINDOW_MS = 70_000; // a visitor counts as riding if heard from in this window

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(200).json({ configured: false });
  const id = String(req.query.id || '');
  if (!/^[a-z0-9-]{8,40}$/i.test(id)) return res.status(400).json({ error: 'bad id' });
  const now = Date.now();
  const commands = [
    ['ZADD', 'surat:online', now, id],
    ['ZREMRANGEBYSCORE', 'surat:online', 0, now - WINDOW_MS],
    ['ZCARD', 'surat:online'],
    req.query.first === '1' ? ['INCR', 'surat:visits'] : ['GET', 'surat:visits'],
  ];
  try {
    const reply = await fetch(`${URL_}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands),
    });
    if (!reply.ok) throw new Error(String(reply.status));
    const data = await reply.json();
    res.status(200).json({ configured: true, online: Number(data[2].result) || 1, visits: Number(data[3].result) || 0 });
  } catch {
    res.status(502).json({ configured: false });
  }
}
