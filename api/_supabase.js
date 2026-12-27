// Talks to Supabase over its REST API with the secret key, which never reaches the browser.
const URL_ = process.env.SUPABASE_URL?.replace(/\/$/, '');
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

export const configured = Boolean(URL_ && KEY);

export async function supabase(path, body) {
  const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`; // older service_role keys
  const res = await fetch(`${URL_}/rest/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
