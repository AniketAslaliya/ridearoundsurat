// The admin page. Everything is written as text, since names and details come from strangers.
const $ = (id) => document.getElementById(id);
let password = '';
try { password = sessionStorage.getItem('surat-admin') || ''; } catch { /* private window */ }

function table(id, head, rows) {
  const t = $(id);
  t.textContent = '';
  const line = (cells, tag) => {
    const tr = t.insertRow();
    for (const c of cells) {
      const cell = tr.appendChild(document.createElement(tag));
      if (c?.bar !== undefined) {
        cell.className = 'bar';
        cell.appendChild(document.createElement('i')).style.width = `${c.bar}%`;
      } else cell.textContent = c;
    }
  };
  line(head, 'th');
  rows.forEach((r) => line(r, 'td'));
  if (!rows.length) line(['Nothing yet'], 'td');
}

const when = (s) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function show(s) {
  for (const k of ['live', 'visitors', 'sessions', 'minutes']) $(k).textContent = s[k];
  const top = Math.max(1, ...s.daily.map((d) => d.visitors));
  table('daily', ['Day', 'Visitors', 'Visits', ''], s.daily.map((d) => [d.day, d.visitors, d.sessions, { bar: (d.visitors / top) * 100 }]));
  table('events', ['Action', 'Times', 'People'], s.events.map((e) => [e.event, e.total, e.people]));
  table('details', ['Action', 'What', 'Times', 'People'], s.details.map((e) => [e.event, e.detail, e.total, e.people]));
  table('recent', ['Rider', 'Device', 'Arrived', 'Minutes', 'Actions'],
    s.recent.map((r) => [r.name || '—', r.device, when(r.first), Math.round((new Date(r.last) - new Date(r.first)) / 60000), r.actions]));
}

async function load() {
  if (!password) return;
  $('message').textContent = 'Loading…';
  try {
    const res = await fetch(`/api/admin?days=${$('days').value}`, { headers: { Authorization: `Bearer ${password}` } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (!data.configured) throw new Error('Not connected yet: add SUPABASE_URL, SUPABASE_SECRET_KEY and ADMIN_PASSWORD in Vercel, then redeploy.');
    try { sessionStorage.setItem('surat-admin', password); } catch { /* private window */ }
    show(data.stats);
    $('board').hidden = false;
    $('login').hidden = true;
    $('message').textContent = '';
  } catch (e) {
    $('message').textContent = e.message;
  }
}

$('login').onsubmit = (e) => {
  e.preventDefault();
  password = $('password').value;
  load();
};
$('days').onchange = load;
$('refresh').onclick = load;
setInterval(() => !$('board').hidden && !document.hidden && load(), 30000);
load();
