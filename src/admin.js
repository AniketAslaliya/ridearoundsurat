// The admin page. Everything is written as text, since names and details come from strangers.
const $ = (id) => document.getElementById(id);
let password = '', latest = null;
try { password = sessionStorage.getItem('surat-admin') || ''; } catch { /* private window */ }

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const when = (s) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// horizontal bars: one measure, one colour, the value written beside each
function bars(id, rows) {
  const box = $(id);
  box.textContent = '';
  if (!rows.length) return box.append(el('p', 'none', 'Nothing yet'));
  const top = Math.max(1, ...rows.map((r) => r.value));
  for (const r of rows) {
    const line = el('div', 'row');
    line.title = `${r.label}: ${num(r.value)}${r.hint ? ` · ${r.hint}` : ''}`;
    const track = el('span', 'track');
    track.appendChild(el('i')).style.width = `${(r.value / top) * 100}%`;
    line.append(el('span', 'label', r.label), track, el('b', '', num(r.value)), el('small', '', r.hint || ''));
    box.append(line);
  }
}

// vertical columns over time
function columns(id, rows) {
  const box = $(id);
  box.textContent = '';
  const top = Math.max(1, ...rows.map((r) => r.value));
  const every = Math.ceil(rows.length / 8);
  rows.forEach((r, i) => {
    const col = el('div', 'col');
    col.title = `${r.label}: ${num(r.value)}`;
    const area = el('div', 'area');
    if (r.value === top && r.value) area.append(el('b', '', num(r.value)));
    area.appendChild(el('i')).style.height = `${(r.value / top) * 82}%`;
    col.append(area, el('small', '', i % every === 0 ? r.label : ''));
    box.append(col);
  });
}

const of = (s, event) => (s.breakdown || s.details).filter((d) => d.event === event)
  .map((d) => ({ label: d.detail, value: d.total, hint: `${num(d.people)} people` })).slice(0, 10);

function show(s) {
  latest = s;
  for (const k of ['live', 'visitors', 'sessions', 'minutes']) $(k).textContent = num(s[k]);
  $('returning').textContent = s.returning === undefined ? '—' : num(s.returning);
  $('upgrade').hidden = s.hourly !== undefined;

  const people = (event) => s.events.find((e) => e.event === event)?.people || 0;
  const share = (n) => (s.visitors ? `${Math.round((n / s.visitors) * 100)}% of visitors` : '');
  bars('funnel', [['Opened the site', s.visitors], ['Started a ride', people('start')], ['Visited a place', people('visit')],
    ['Ate something', people('eat')], ['Tried a delivery', people('deliver')], ['Flew a kite', people('kite')],
    ['Cut a diamond', people('cut')], ['Raced a challenge', people('challenge')]].map(([label, value]) => ({ label, value, hint: share(value) })));

  // every day in the range, including the empty ones
  const days = Number($('days').value), byDay = new Map(s.daily.map((d) => [d.day, d]));
  const list = [];
  for (let i = Math.max(days, 7) - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 864e5);
    const key = date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    list.push({ label: date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: byDay.get(key)?.visitors || 0 });
  }
  columns('daily', list);
  columns('hourly', Array.from({ length: 24 }, (_, h) => ({ label: `${h}:00`, value: s.hourly?.find((x) => x.hour === h)?.visits || 0 })));

  bars('places', of(s, 'visit'));
  bars('food', of(s, 'eat'));
  bars('sources', of(s, 'open'));
  bars('clicks', of(s, 'click'));
  bars('games', ['deliver', 'kite', 'cut', 'challenge'].flatMap((g) => of(s, g).map((r) => ({ ...r, label: `${g}: ${r.label}` }))).sort((a, b) => b.value - a.value).slice(0, 10));
  bars('devices', (s.devices || []).map((d) => ({ label: d.device || 'unknown', value: d.people })));
  bars('errors', of(s, 'error'));

  const t = $('recent');
  t.textContent = '';
  const row = (cells, tag) => {
    const tr = t.insertRow();
    for (const c of cells) tr.appendChild(el(tag, '', c));
  };
  row(['Rider', 'Device', 'Arrived', 'Minutes', 'Actions', ''], 'th');
  for (const r of s.recent) {
    const on = Date.now() - new Date(r.last) < 120000;
    row([r.name || 'No name', r.device, when(r.first), Math.round((new Date(r.last) - new Date(r.first)) / 60000), r.actions, on ? '● playing now' : ''], 'td');
  }
  $('updated').textContent = `Updated ${new Date().toLocaleTimeString('en-IN')}`;
}

async function load() {
  if (!password) return;
  if (!latest) $('message').textContent = 'Loading…';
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
$('logout').onclick = () => {
  try { sessionStorage.removeItem('surat-admin'); } catch { /* private window */ }
  location.reload();
};
$('export').onclick = () => {
  if (!latest) return;
  // a leading quote stops a spreadsheet from treating a stranger's name as a formula
  const cell = (v) => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = [['action', 'what', 'times', 'people'], ...(latest.breakdown || latest.details).map((d) => [d.event, d.detail, d.total, d.people])];
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([`\ufeff${lines.map((l) => l.map(cell).join(',')).join('\n')}`], { type: 'text/csv' }));
  a.download = 'ride-around-surat.csv';
  a.click();
  URL.revokeObjectURL(a.href);
};
setInterval(() => !$('board').hidden && !document.hidden && load(), 30000);
load();
