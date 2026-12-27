// Shared leaderboard on the same Upstash store as the rider count.
// Scores are reported by each player's browser, so treat the board as friendly
// competition: values are capped and rate limited, but a determined player can cheat.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const BOARDS = { diamonds: 20000, spots: 60, missions: 2000 }; // caps

async function redis(commands) {
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).map((r) => r.result);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(200).json({ configured: false });
  try {
    if (req.method === 'POST') {
      const { id = '', name = '' } = req.body || {};
      const clean = String(name).replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').trim().slice(0, 18);
      if (!/^[a-z0-9-]{8,40}$/i.test(id) || !clean) return res.status(400).json({ error: 'bad entry' });
      const [allowed] = await redis([['SET', `surat:limit:${id}`, 1, 'NX', 'EX', 10]]);
      if (!allowed) return res.status(429).json({ error: 'slow down' });
      const writes = [['HSET', 'surat:names', id, clean]];
      for (const [board, cap] of Object.entries(BOARDS)) {
        const value = Math.max(0, Math.min(cap, Math.floor(Number(req.body[board]) || 0)));
        if (value) writes.push(['ZADD', `surat:top:${board}`, 'GT', value, id]);
      }
      await redis(writes);
      return res.status(200).json({ configured: true });
    }
    const board = BOARDS[req.query.board] ? req.query.board : 'diamonds';
    const [flat] = await redis([['ZRANGE', `surat:top:${board}`, 0, 19, 'REV', 'WITHSCORES']]);
    const ids = flat.filter((_, i) => i % 2 === 0);
    const [names] = ids.length ? await redis([['HMGET', 'surat:names', ...ids]]) : [[]];
    res.status(200).json({
      configured: true,
      rows: ids.map((id, i) => ({ name: names[i] || 'Rider', score: Number(flat[i * 2 + 1]), you: id === req.query.id })),
    });
  } catch {
    res.status(502).json({ configured: false });
  }
}
