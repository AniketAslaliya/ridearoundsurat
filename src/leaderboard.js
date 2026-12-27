// Leaderboard panel. Falls back to your own numbers when no shared store is set up.
import { wallet } from './diamonds.js';
import { $, state } from './ui.js';

const BOARDS = { diamonds: '💎 Diamonds', spots: '📍 Spots', missions: '🎯 Missions' };

export function createLeaderboard() {
  let id;
  try {
    id = localStorage.getItem('surat-id') || crypto.randomUUID();
    localStorage.setItem('surat-id', id);
  } catch { id = crypto.randomUUID(); }
  const mine = () => ({ diamonds: wallet.found, spots: state.visited.size, missions: wallet.missions });
  let board = 'diamonds', sent = '';

  async function submit() {
    const body = JSON.stringify({ id, name: state.name, ...mine() });
    if (!state.name || body === sent || import.meta.env.DEV) return;
    try {
      const res = await fetch('/api/leaderboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (res.ok) sent = body;
    } catch { /* offline */ }
  }
  setInterval(submit, 45000);

  async function show() {
    $('leaders').hidden = false;
    for (const b of $('boards').children) b.classList.toggle('on', b.dataset.board === board);
    $('my-score').textContent = `You: ${mine()[board].toLocaleString('en-IN')}`;
    $('leader-name').value = state.name;
    const list = $('leader-rows');
    list.textContent = 'Loading…';
    try {
      await submit();
      const data = await (await fetch(`/api/leaderboard?board=${board}&id=${id}`)).json();
      if (!data.configured) throw new Error('off');
      list.textContent = data.rows.length ? '' : 'No riders yet. Be the first!';
      data.rows.forEach((r, i) => {
        const li = document.createElement('li');
        li.classList.toggle('you', r.you);
        const name = document.createElement('span');
        name.textContent = `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${r.name}`; // text only: names come from strangers
        const score = document.createElement('b');
        score.textContent = r.score.toLocaleString('en-IN');
        li.append(name, score);
        list.append(li);
      });
    } catch {
      list.textContent = 'The shared leaderboard is not switched on yet. Your numbers are saved on this device.';
    }
  }

  for (const [key, label] of Object.entries(BOARDS)) {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.board = key;
    b.onclick = () => { board = key; show(); };
    $('boards').append(b);
  }
  $('leader-save').onclick = () => {
    state.name = $('leader-name').value.replace(/[<>]/g, '').trim();
    try {
      const saved = JSON.parse(localStorage.getItem('surat-rider')) || {};
      localStorage.setItem('surat-rider', JSON.stringify({ ...saved, name: state.name }));
    } catch { /* private window */ }
    show();
  };
  return { show, submit };
}
