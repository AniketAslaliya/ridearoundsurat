// Live rider count, and the share-your-ride card.
export function startPresence(onCount) {
  const id = crypto.randomUUID();
  let first = 1;
  const beat = async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(`/api/presence?id=${id}&first=${first}`);
      const data = await res.json();
      if (!data.configured) return clearInterval(timer);
      first = 0;
      onCount(data);
    } catch {
      clearInterval(timer); // no API here (local dev or static host)
    }
  };
  const timer = setInterval(beat, 30000);
  if (!import.meta.env.DEV) beat();
  else clearInterval(timer);
}

// Screenshot of the game with a caption strip, ready to post.
export function makeShareCard(gameCanvas, lines) {
  const w = 1200, h = 675;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const scale = Math.max(w / gameCanvas.width, h / gameCanvas.height);
  g.drawImage(gameCanvas, (w - gameCanvas.width * scale) / 2, (h - gameCanvas.height * scale) / 2, gameCanvas.width * scale, gameCanvas.height * scale);
  const shade = g.createLinearGradient(0, h - 230, 0, h);
  shade.addColorStop(0, 'rgba(20,14,55,0)');
  shade.addColorStop(1, 'rgba(20,14,55,.92)');
  g.fillStyle = shade;
  g.fillRect(0, h - 230, w, 230);
  g.fillStyle = '#fff';
  g.font = '800 52px "Nirmala UI", system-ui, sans-serif';
  g.fillText('Ride Around Surat · સુરત', 40, h - 100);
  g.fillStyle = '#ffc629';
  g.font = '700 30px "Nirmala UI", system-ui, sans-serif';
  g.fillText(lines.join('  ·  '), 40, h - 56);
  g.fillStyle = '#fff';
  g.font = '400 24px "Nirmala UI", system-ui, sans-serif';
  g.fillText(`Developed by Aniket Aslaliya (aniketaslaliya.dev)  ·  ${location.host}`, 40, h - 20);
  return c;
}

export async function share(card, text) {
  const url = location.origin;
  const blob = await new Promise((res) => card.toBlob(res, 'image/jpeg', 0.9));
  const file = new File([blob], 'ride-around-surat.jpg', { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text} ${url}` });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  try { await navigator.clipboard.writeText(`${text} ${url}`); return 'downloaded+copied'; } catch { return 'downloaded'; }
}
