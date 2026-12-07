import { json, getUserFromRequest, getProfile, isActivePro } from '../_lib/supabase.js';

export async function onRequest({ request, env }) {
  try {
    const user = await getUserFromRequest(request, env);
    if (!user) return json({ error: 'Não autenticado.' }, 401);
    const profile = await getProfile(env, user.id);
    return json({ user: { id: user.id, email: user.email }, profile, isPro: isActivePro(profile) });
  } catch (e) {
    return json({ error: 'Erro ao consultar conta.' }, 500);
  }
}
