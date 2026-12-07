// Port para Cloudflare Pages Functions de api/_lib/supabase.js (env vem do contexto, não de process.env)

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders }
  });
}

const url = env => (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const anon = env => (env.SUPABASE_ANON_KEY || '').trim();
const service = env => (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

function serviceRoleHeaders(env, extra = {}) {
  const key = service(env);
  const headers = { apikey: key, ...extra };
  // Chaves novas (sb_secret_...) não são JWT e só vão no header apikey
  if (key && !key.startsWith('sb_secret_')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

export function isAuthConfigured(env) {
  return Boolean(url(env) && anon(env) && service(env));
}

export async function getUserFromRequest(request, env) {
  const auth = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (!match || !isAuthConfigured(env)) return null;
  const r = await fetch(`${url(env)}/auth/v1/user`, {
    headers: { apikey: anon(env), Authorization: `Bearer ${match[1].trim()}` }
  });
  if (!r.ok) return null;
  return r.json();
}

export async function getProfile(env, userId) {
  if (!userId || !isAuthConfigured(env)) return null;
  const r = await fetch(`${url(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`, {
    headers: serviceRoleHeaders(env)
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

export async function updateProfileSubscription(env, userId, patch) {
  if (!userId || !isAuthConfigured(env)) return null;
  const r = await fetch(`${url(env)}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: serviceRoleHeaders(env, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify(patch)
  });
  if (!r.ok) throw new Error(`Supabase PATCH failed (${r.status}): ${await r.text()}`);
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

export function isActivePro(profile) {
  if (!profile || profile.subscription_status !== 'active') return false;
  if (profile.current_period_end) return new Date(profile.current_period_end).getTime() > Date.now();
  return true;
}
