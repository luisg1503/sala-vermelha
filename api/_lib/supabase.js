const SUPABASE_URL = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = () => (process.env.SUPABASE_ANON_KEY || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = () => (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

function serviceRoleHeaders(extra = {}) {
  const key = SUPABASE_SERVICE_ROLE_KEY();
  const headers = Object.assign({ apikey: key }, extra);
  // Chaves novas do Supabase (sb_secret_...) não são JWT e só devem ir no header apikey
  if (key && !key.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function isAuthConfigured() {
  return Boolean(SUPABASE_URL() && SUPABASE_ANON_KEY() && SUPABASE_SERVICE_ROLE_KEY());
}

async function getUserFromRequest(req) {
  const auth = req.headers.authorization || req.headers.Authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  if (!match || !isAuthConfigured()) return null;
  const token = match[1].trim();
  const r = await fetch(`${SUPABASE_URL()}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY(),
      Authorization: `Bearer ${token}`
    }
  });
  if (!r.ok) return null;
  return r.json();
}

async function getProfile(userId) {
  if (!userId || !isAuthConfigured()) return null;
  const url = `${SUPABASE_URL()}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=*`;
  const r = await fetch(url, {
    headers: serviceRoleHeaders()
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

async function updateProfileSubscription(userId, patch) {
  if (!userId || !isAuthConfigured()) return null;
  const url = `${SUPABASE_URL()}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`;
  const r = await fetch(url, {
    method: 'PATCH',
    headers: serviceRoleHeaders({
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    }),
    body: JSON.stringify(patch)
  });
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`Supabase PATCH failed (${r.status}): ${txt}`);
  }
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function isActivePro(profile) {
  if (!profile || profile.subscription_status !== 'active') return false;
  if (profile.current_period_end) {
    return new Date(profile.current_period_end).getTime() > Date.now();
  }
  return true;
}

module.exports = {
  isAuthConfigured,
  getUserFromRequest,
  getProfile,
  updateProfileSubscription,
  isActivePro
};
