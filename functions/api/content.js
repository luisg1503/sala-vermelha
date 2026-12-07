import { json, isAuthConfigured, getUserFromRequest, getProfile, isActivePro } from '../_lib/supabase.js';

// Lê os JSONs pelo binding de assets estáticos (não passa pelas Functions, então
// o bloqueio de /data/* em functions/data/[[path]].js não afeta esta leitura).
async function readData(context, filename) {
  const cache = (globalThis.__dataCache = globalThis.__dataCache || {});
  if (!cache[filename]) {
    const u = new URL(`/data/${filename}`, context.request.url);
    const r = await context.env.ASSETS.fetch(u.toString());
    if (!r.ok) throw new Error(`Falha ao ler ${filename} (${r.status})`);
    cache[filename] = await r.json();
  }
  return cache[filename];
}

export async function onRequest(context) {
  const { request, env } = context;
  const q = new URL(request.url).searchParams;

  if (q.get('blocked') === '1') {
    return json({ error: 'Acesso direto bloqueado. Use a interface autenticada.' }, 403, { 'Cache-Control': 'private, no-store' });
  }

  try {
    const paywallOn = isAuthConfigured(env) && env.ENABLE_PAYWALL !== 'false';
    let pro = !paywallOn;
    if (paywallOn) {
      const user = await getUserFromRequest(request, env);
      if (user) pro = isActivePro(await getProfile(env, user.id));
    }

    const type = String(q.get('type') || '');

    if (type === 'temas') {
      const temas = await readData(context, 'temas.json');
      return json({ isPro: pro, temas: pro ? temas : temas.filter(t => t.free) }, 200, { 'Cache-Control': 'private, no-store' });
    }

    if (type === 'aps') {
      const aps = await readData(context, 'aps.json');
      return json({
        isPro: pro,
        aps: pro ? aps : aps.map(a => (a.free ? a : {
          id: a.id, cat: a.cat, catLabel: a.catLabel, free: false, titulo: a.titulo, resumo: a.resumo
        }))
      }, 200, { 'Cache-Control': 'private, no-store' });
    }

    if (type === 'caso') {
      const id = String(q.get('id') || '');
      if (!id) return json({ error: 'Parâmetro id obrigatório.' }, 400);
      const idx = await readData(context, 'casos-index.json');
      const meta = idx.find(c => c.id === id);
      if (!meta) return json({ error: 'Caso não encontrado.' }, 404);
      if (!meta.free && !pro) return json({ error: 'Conteúdo exclusivo do plano Médico Blindado PRO.' }, 403);
      const groupCases = await readData(context, `casos-${meta.grupo}.json`);
      const full = groupCases.find(c => c.id === id);
      if (!full) return json({ error: 'Caso não encontrado.' }, 404);
      return json({ isPro: pro, caso: full }, 200, { 'Cache-Control': 'private, no-store' });
    }

    return json({ error: 'Tipo inválido.' }, 400);
  } catch (e) {
    console.error('content api error:', e);
    return json({ error: 'Erro interno ao carregar conteúdo.' }, 500);
  }
}
